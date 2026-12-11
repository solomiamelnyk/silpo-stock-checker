# Silpo Stock Checker — Specification

## Goal
A small local web app that shows, for a chosen city in Ukraine, which Silpo stores have one or two specific products in stock.

## Products (identified by barcode / EAN-13)
| # | Barcode        |
|---|----------------|
| 1 | 4820251790170  |
| 2 | 4820251790316  |

Product name and image must be loaded from Silpo (not hard-coded), then cached locally.

## UI (single page, Ukrainian labels, clean and mobile-friendly)
1. **Product cards** — two cards side by side. Each shows the product image and name.
   Each card is a toggle (checkbox style). The user can select product 1, product 2 or both.
   None are selected by default.
   **Add product by link:** below the cards a "+ Додати товар" button opens a field ("Вставте посилання на товар з silpo.ua") with an "Додати" button.
   - The server looks the product up from the link (`GET /api/product-from-url?url=...`); a new card (image + name) appears, selected, and the field closes.
   - Accepted links: with or without `https://`, `www`, query string or trailing slash. Errors are shown under the field:
     "Це не посилання на товар Сільпо", "Не вдалося знайти товар", "Цей товар вже додано", and a message when the limit of **6 products in total** is hit.
   - Added cards behave like the two fixed ones (select/unselect, own column pair in the results). They have a small ✕ to remove them; the two fixed products cannot be removed.
   - Added products are kept in the browser's localStorage (selected state is not). If a search result is on screen, adding or removing a product re-runs the search so the table matches the cards.
2. **City dropdown** — all Ukrainian cities that have Silpo stores, sorted alphabetically.
   **Lviv (Львів) is preselected.** The list is loaded from Silpo's store list, not hard-coded.
3. **Search button** ("Шукати"). Always enabled. Shows a loading state and progress while working. If no product is selected, clicking it clears the results and shows a hint ("Оберіть хоча б один товар…"). Changing products or city never clears or starts anything by itself.
4. **Results table**
   - Column 1: store address
   - Then, per selected product (1 or 2), two columns under a header with the product name: **Кількість** and **Ціна**
   - Quantity cell: ✅ with number of bottles / ❌ not available (price cell empty) / "—" unknown (both cells "—")
   - Stores where any selected product is available are sorted to the top
   - A short summary line above the table, e.g. "12 stores in Lviv, product 1 available in 7"

## Architecture
- `server.js` — small Node.js server (no framework, or Express only if needed). It:
  - serves `public/index.html`
  - exposes `GET /api/products`, `GET /api/product-from-url?url=...`, `GET /api/cities`, `GET /api/availability?city=...&products=<slug>,<slug>,...` (up to 6 product slugs)
  - calls Silpo's endpoints server-side (avoids browser CORS limits), with sensible caching
    (store list: 24 h, product info: 24 h, availability: 5 min)
- `public/index.html` — one file with HTML, CSS and vanilla JS (no build step).
- `API_NOTES.md` — the Silpo endpoints that were discovered and how they are called.
- `start.bat` (Windows) and `start.command` (macOS) — double-click to start the server and open the browser.

## Non-goals
- No login, no cart, no ordering.
- No data stored beyond the in-memory cache.

## Error handling
- If Silpo is unreachable or an endpoint changes, show a clear message in the page instead of an empty table.
- Log the failing Silpo request in the server console.
