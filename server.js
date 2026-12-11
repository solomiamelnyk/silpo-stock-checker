'use strict';
// Silpo stock checker: small dependency-free Node.js server (Node 18+).
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API = process.env.SILPO_API || 'https://sf-ecom-api.silpo.ua/v1/uk';
const NO_BRANCH = '00000000-0000-0000-0000-000000000000';
const BARCODES = ['4820251790170', '4820251790316'];
const MAX_PARALLEL = 5;
const TTL = { stores: 24 * 3600e3, products: 24 * 3600e3, stock: 5 * 60e3 };

// ---------- cache ----------
const cache = new Map();
function cached(key, ttl, loader) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.promise;
  const promise = loader();
  cache.set(key, { exp: Date.now() + ttl, promise });
  // do not keep failures
  promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key); });
  return promise;
}

// ---------- Silpo calls (global limit of 5 in flight) ----------
let active = 0;
const waiting = [];
function slot() {
  return new Promise((resolve) => {
    const go = () => { active++; resolve(() => { active--; waiting.length && waiting.shift()(); }); };
    active < MAX_PARALLEL ? go() : waiting.push(go);
  });
}

async function silpo(pathAndQuery) {
  const release = await slot();
  try {
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(API + pathAndQuery, {
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
      } catch (e) { lastErr = e; }
    }
    console.error(`[silpo] FAILED ${API}${pathAndQuery}: ${lastErr.message}`);
    throw lastErr;
  } finally { release(); }
}

const imageUrl = (icon) => icon && `https://images.silpo.ua/products/300x300/webp/${icon}`;

function getStores() {
  return cached('stores', TTL.stores, async () => {
    const d = await silpo('/branches/');
    return d.items
      // pickup stores only: Silpo lists extra records per address (delivery-only/legacy) that duplicate rows
      .filter((b) => b.hasPickup === true && b.cityFull && b.cityFull.trim())
      .map((b) => ({ id: b.branchId, city: b.cityFull.trim(), address: b.addressFull }));
  });
}

function getProduct(barcode) {
  return cached('product:' + barcode, TTL.products, async () => {
    const d = await silpo(`/branches/${NO_BRANCH}/products?search=${barcode}&limit=5`);
    const p = d.items && d.items[0];
    if (!p) throw new Error('Product not found: ' + barcode);
    return { barcode, id: p.id, slug: p.slug, name: p.title, image: imageUrl(p.icon), price: p.price };
  });
}

// returns {stock, price} | {stock:0, listed:false} ; throws on failure
function getStock(storeId, product) {
  return cached(`stock:${storeId}:${product.barcode}`, TTL.stock, async () => {
    const d = await silpo(`/branches/${storeId}/products?search=${product.barcode}&limit=5`);
    const item = (d.items || []).find((i) => i.id === product.id);
    if (!item) return { stock: 0, price: null };
    return { stock: item.stock || 0, price: item.price };
  });
}

// ---------- routes ----------
const json = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
};

async function handleAvailability(req, res, url) {
  const city = url.searchParams.get('city');
  const asked = (url.searchParams.get('products') || '').split(',');
  const wanted = BARCODES.filter((b) => asked.includes(b)); // keep canonical order
  if (!city || !wanted.length) return json(res, 400, { error: 'Потрібні параметри city та products' });

  let stores, products;
  try {
    [stores, products] = await Promise.all([getStores(), Promise.all(wanted.map(getProduct))]);
  } catch (e) {
    return json(res, 502, { error: 'Сільпо недоступне: ' + e.message });
  }
  stores = stores.filter((s) => s.city === city);
  if (!stores.length) return json(res, 404, { error: 'У цьому місті немає магазинів' });

  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
  const send = (o) => res.write(JSON.stringify(o) + '\n');
  let aborted = false;
  res.on('close', () => { aborted = true; });

  const total = stores.length * products.length;
  let done = 0, failed = 0;
  send({ type: 'start', total, stores: stores.length });
  const rows = stores.map((s) => ({ id: s.id, address: s.address, items: {} }));

  const tasks = [];
  rows.forEach((row, i) => products.forEach((p) => {
    tasks.push(async () => {
      if (aborted) return;
      try { row.items[p.barcode] = await getStock(stores[i].id, p); }
      catch { row.items[p.barcode] = null; failed++; }
      done++;
      send({ type: 'progress', done, total });
    });
  }));
  await Promise.all(tasks.map((t) => t()));   // concurrency is bounded inside silpo()
  if (!aborted) {
    send({ type: 'done', city, failed, products: products.map((p) => p.barcode), rows });
    res.end();
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/products') {
      return json(res, 200, await Promise.all(BARCODES.map(getProduct)));
    }
    if (url.pathname === '/api/cities') {
      const stores = await getStores();
      const counts = {};
      stores.forEach((s) => { counts[s.city] = (counts[s.city] || 0) + 1; });
      const cities = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'uk')).map((name) => ({ name, stores: counts[name] }));
      return json(res, 200, cities);
    }
    if (url.pathname === '/api/availability') return await handleAvailability(req, res, url);
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    console.error('[server]', req.url, e.message);
    if (!res.headersSent) json(res, 502, { error: 'Сільпо недоступне: ' + e.message });
    else res.end();
  }
});

server.listen(PORT, () => console.log(`Silpo stock checker: http://localhost:${PORT}`));
