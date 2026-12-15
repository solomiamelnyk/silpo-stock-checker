# Silpo API notes

Researched 2026-12-11. Base URL: `https://sf-ecom-api.silpo.ua/v1/uk` (JSON, `uk` = Ukrainian).
**No auth, cookies or special headers are needed.** Plain `curl` works, with or without a User-Agent (a browser-like UA is harmless).

## Products

| # | Barcode | id | slug | Name (uk) | Image id (`icon`) | externalProductId |
|---|---------|----|------|-----------|-------------------|-------------------|
| 1 | 4820251790170 | `1ee1b81e-7e5f-6e2e-9234-fb2cb7302fda` | `pyvo-mova-non-alcohol-svitle-nefiltrovane-bezalkogolne-912328` | Пиво Mova Non-alcohol світле нефільтроване безалкогольне | `5b68f906-b385-4bac-81fa-154cebd98c4a.png` | 912328 |
| 2 | 4820251790316 | `1f186e8e-d07f-68fa-ae22-c31dd7e54989` | `pyvo-mova-dark-non-alcohol-temne-nefiltrovane-bezalkogolne-1033998` | Пиво Mova Dark Non-alcohol темне нефільтроване безалкогольне | `3aee27b8-d250-4c35-a1c7-c6390e6bdb67.png` | 1033998 |

Image URL used by the app (works for both products, 200 `image/webp`):
`https://images.silpo.ua/products/300x300/webp/<icon>`
Note: `1600x1600` works for product 1 only, and `450x450` fails (503) for both. Silpo's resizer seems to have only some sizes pre-generated, so use 300x300.
e.g. https://images.silpo.ua/products/300x300/webp/5b68f906-b385-4bac-81fa-154cebd98c4a.png
(The older `content.silpo.ua/files/products/450/450/<icon>` pattern returns 404.)

Product pages: `https://silpo.ua/product/<slug>`.

## 1. Store list (all cities)

```
GET https://sf-ecom-api.silpo.ua/v1/uk/branches/
```
- No query params, no headers needed. Returns all stores at once (~705 KB, 467 stores, 84 cities).
- Do NOT use `/branches?hasNP=true`, which is what silpo.ua/stores calls. It returns only 1 branch (Nova Poshta points).
- Filter by `cityFull` (e.g. `Львів`: 32 stores). `addressFull` is the street address.
- `latitude`/`longitude` are strings. The page does not use them for the map link: the text query `Сільпо, <address>, <city>` found the right store for 22 of 23 Lviv stores (within 150 m of these coordinates; the last was 218 m off), so coordinates are only a fallback.
- 317 of 467 have `hasPickup: true`. Not yet verified whether that matters for stock.

Trimmed response (the `schedules` array is dropped):
```json
{"total":467,"items":[{
  "branchId":"1edb6b5b-e5a7-6d5e-b301-a302e997617d",
  "companyId":"1ec88c5d-a050-669c-8467-570a157f3e31",
  "externalId":"...","hasPickup":true,"open":true,
  "latitude":"49.8...","longitude":"24.0...",
  "cityFull":"Львів","addressFull":"вул. Наукова, 35А",
  "distance":null,"schedules":[{"dayOfTheWeek":5,"openingHour":5,"closingHour":0,"openingMinute":0,"closingMinute":0}]
}]}
```
Largest cities: Київ 160, Одеса 37, Львів 32, Дніпро 19, Запоріжжя 17.

## 2. Product search by barcode (works, with the EAN as the search term)

```
GET /branches/{branchId}/products?search=<barcode>&limit=5
```
- `branchId` `00000000-0000-0000-0000-000000000000` works as a "no store" placeholder. It gives name, slug, icon and base price, and `stock: 2` (not a real store stock).
- `total: 1` for each barcode. `items[0]` has: `id, title, icon, price, oldPrice, slug, stock, ratio, branchId, externalProductId, ...`.

## 3. Per-store stock (works, one request per store per product)

Same endpoint, with a real store id:
```
GET /branches/1edb6b5b-e5a7-6d5e-b301-a302e997617d/products?search=4820251790170&limit=1
```
Trimmed response (store "вул. Наукова, 35А", Львів):
```json
{"limit":1,"offset":0,"total":1,"items":[{
 "id":"1ee1b81e-7e5f-6e2e-9234-fb2cb7302fda",
 "title":"Пиво Mova Non-alcohol світле нефільтроване безалкогольне",
 "icon":"5b68f906-b385-4bac-81fa-154cebd98c4a.png",
 "price":64.49,"oldPrice":null,"ratio":"шт","stock":12,
 "slug":"pyvo-mova-non-alcohol-svitle-nefiltrovane-bezalkogolne-912328",
 "branchId":"1edb6b5b-e5a7-6d5e-b301-a302e997617d","externalProductId":912328}]}
```
Meaning of the result per store (observed across all 32 Lviv stores):
- `total: 0` / empty `items`: product not listed at this store.
- `items[0].stock > 0`: in stock (the quantity is in `stock`, the price in `price`).
- `items[0].stock == 0`: listed but out of stock.

| Lviv (32 stores) | listed absent | stock 0 | stock > 0 |
|---|---|---|---|
| 4820251790170 | 6 | 12 | 14 |
| 4820251790316 | 18 | 7 | 7 |

Cost: N stores x M products requests (Lviv: 32 x 2 = 64). Not tested: rate limits, batching several barcodes in one request, or a store-less "stock by store" endpoint.

## What was NOT found
- The product page on silpo.ua has no "наявність у магазинах" control. The page makes no stock call, only `search/popular-suggestions` and `promos/sampling/rewards`.
- `GET /v1/uk/products/<slug>` returns 404. The `/branches/{id}/products?search=` endpoint is the way to get product data.
- `silpo.ua/shops` is a 404. The stores page is `silpo.ua/stores`.

## silpo MCP
`search_products` failed with "No delivery branch selected yet. Call set_delivery_address first", and the MCP has no store list or per-store stock. I did not call `set_delivery_address` because it changes session state. It is not needed, since the REST API above works directly.

## Decisions (confirmed by user 2026-12-11)
- Stock meaning: no result or `stock == 0` -> ❌ not available; `stock > 0` -> ✅ with quantity and price.
- Treat `stock` as pickup availability per store.
- Rate limits were not tested. Keep the 5-minute availability cache and limit parallel requests.
- Store list is filtered to `hasPickup === true`. Silpo lists extra records per address (`hasPickup` null/false, different `externalId`, sometimes no schedule) that produced duplicate rows. Across Ukraine this leaves 81 cities (Lviv 23 stores, Kyiv 96). Not verified on silpo.ua whether the dropped records are legacy/delivery-only duplicates.

## 4. Product by link (add-product feature)

A silpo.ua product link is `https://silpo.ua/product/<slug>` (the slug ends with `externalProductId`).
When you open a product page the site calls (captured in the browser):

```
GET https://sf-ecom-api.silpo.ua/v1/uk/branches/00000000-0000-0000-0000-000000000000/products/<slug>
```
(it also adds `?deliveryType=DeliveryHome`; not needed). No auth. 404 `{"message":...}` for an unknown slug.
The response is the full product: `id`, `title`, `slug`, `icon`, `media[]`, `price`, `externalProductId`,
`barcodes[]` (e.g. `["0250015283244","14820251790177","4820251790170"]`), `sectionSlug`, `brandTitle`, ...

Used by the app when adding a product by link (link -> slug -> `{id, slug, name, image}`).

**Do not use this detail endpoint for per-store stock.** With a real store id it silently falls back to another branch when the
product is not listed there (`branchId` in the response differs from the one requested), and in 4 of 46 Lviv checks it reported stock
where the search call reported none. Use the search call instead.

**Per-store stock for any product:** `GET /branches/{storeId}/products?search=<slug>&limit=5`, then pick the item whose `id` equals the
product id (a search term can match several products). Searching by slug returns exactly the same stock as searching by barcode
(0 mismatches across all Lviv pickup stores x 2 products), so the app now identifies every product by slug.

Link forms accepted by the page: with or without `https://`/`http://`, `www.`, a query string, `#hash` or a trailing slash, and the
host must be exactly `silpo.ua` or `www.silpo.ua` (so `silpo.ua.evil.com` is rejected).

Not found in Silpo's search: barcodes 4820224140216 and 4820224140421 (also not on silpo.ua search).
Some products have a broken image on Silpo's side (503 at every size, e.g. `moiva-kholodnogo-kopchennia-34835`), so that card has no picture.

## Links from the Silpo app (link.silpo.ua)
The app's "share" button gives `https://link.silpo.ua/<code>`, e.g. `https://link.silpo.ua/90fb86dc0681`. The page behind it has no redirect and no CORS headers; its script resolves the code with:

- `GET https://sf-mobile-api.silpo.ua/v1/deep-links/<code>` → `{"target": "https://link.silpo.ua?apn=…&fallback=https%3A%2F%2Fsilpo.ua%2Fproduct%2F<uuid>&productId=<uuid>&scheme=silpoua"}`
- Unknown code → HTTP 404 `{"code":404,…}`. No auth. CORS reflects the request `Origin` (checked for `https://solomiamelnyk.github.io`, `null`, `http://localhost:8080`).
- `productId` is the product UUID. `GET /branches/<id>/products/<uuid>` (product detail) accepts the UUID in place of a slug and returns the real `slug`, so the rest of the flow is unchanged.
- Non-product links (category, promo…) have no `productId`; they are rejected with the "not a product link" message.

