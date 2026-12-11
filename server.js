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
const MAX_PRODUCTS = 6;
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
        if (res.status === 404) { const nf = new Error('HTTP 404'); nf.status = 404; throw nf; }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
      } catch (e) { if (e.status === 404) throw e; lastErr = e; }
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

// Product by slug (what silpo.ua itself calls for a product page). Cached 24 h.
function getProductBySlug(slug) {
  return cached('product:' + slug, TTL.products, async () => {
    const d = await silpo(`/branches/${NO_BRANCH}/products/${encodeURIComponent(slug)}`);
    if (!d || !d.id || !d.slug) throw new Error('Unexpected product response');
    return { id: d.id, slug: d.slug, name: d.title, image: imageUrl(d.icon), price: d.price };
  });
}

// The two fixed products are identified by barcode (search), then resolved like any other product.
function getFixedProduct(barcode) {
  return cached('barcode:' + barcode, TTL.products, async () => {
    const d = await silpo(`/branches/${NO_BRANCH}/products?search=${barcode}&limit=5`);
    const p = d.items && d.items[0];
    if (!p) throw new Error('Product not found: ' + barcode);
    return { ...(await getProductBySlug(p.slug)), barcode, fixed: true };
  });
}

// Accepts "silpo.ua/product/<slug>" with/without scheme, www, query, hash or trailing slash.
function slugFromUrl(raw) {
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ? raw.trim() : 'https://' + raw.trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(u.protocol) || !/^(www\.)?silpo\.ua$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^(?:\/(?:uk|en|ru))?\/product\/([^/]+)\/?$/i);
  if (!m) return null;
  let slug; try { slug = decodeURIComponent(m[1]); } catch { return null; }
  return /^[a-z0-9][a-z0-9_-]{2,200}$/i.test(slug) ? slug : null;
}

// returns {stock, price} (stock 0 = not listed or out of stock); throws on failure
function getStock(storeId, product) {
  return cached(`stock:${storeId}:${product.id}`, TTL.stock, async () => {
    // search by slug returns the same stock as search by barcode (verified on all Lviv stores)
    const d = await silpo(`/branches/${storeId}/products?search=${encodeURIComponent(product.slug)}&limit=5`);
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
  const wanted = [...new Set((url.searchParams.get('products') || '').split(',').map((x) => x.trim()).filter(Boolean))];
  if (!city || !wanted.length) return json(res, 400, { error: 'Потрібні параметри city та products' });
  if (wanted.length > MAX_PRODUCTS) return json(res, 400, { error: `Не більше ${MAX_PRODUCTS} товарів` });
  if (!wanted.every((w) => /^[a-z0-9][a-z0-9_-]{2,200}$/i.test(w))) return json(res, 400, { error: 'Некоректний товар' });

  let stores, products;
  try {
    [stores, products] = await Promise.all([getStores(), Promise.all(wanted.map(getProductBySlug))]);
  } catch (e) {
    return e.status === 404
      ? json(res, 404, { error: 'Не вдалося знайти товар' })
      : json(res, 502, { error: 'Сільпо недоступне: ' + e.message });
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
      try { row.items[p.slug] = await getStock(stores[i].id, p); }
      catch { row.items[p.slug] = null; failed++; }
      done++;
      send({ type: 'progress', done, total });
    });
  }));
  await Promise.all(tasks.map((t) => t()));   // concurrency is bounded inside silpo()
  if (!aborted) {
    send({ type: 'done', city, failed, products: products.map((p) => p.slug), rows });
    res.end();
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/products') {
      return json(res, 200, await Promise.all(BARCODES.map(getFixedProduct)));
    }
    if (url.pathname === '/api/product-from-url') {
      const slug = slugFromUrl(url.searchParams.get('url') || '');
      if (!slug) return json(res, 400, { code: 'not_silpo_link', error: 'Це не посилання на товар Сільпо' });
      try {
        return json(res, 200, await getProductBySlug(slug));
      } catch (e) {
        if (e.status !== 404) console.error('[server] product-from-url', slug, e.message);
        return json(res, e.status === 404 ? 404 : 502, { code: 'not_found', error: 'Не вдалося знайти товар' });
      }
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
