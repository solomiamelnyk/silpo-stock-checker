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
1. **Product area, two sections separated by a thin divider**
   - **"⭐ Улюблені" (Favourites)** at the top: the two original products (barcodes above). They always stay here and cannot be removed.
     Compact cards in one row: small image (48 px), name on one line cut with `…` (full name on hover), a checkbox.
     Visually calmer than the other section. On very narrow screens (≤ 480 px) the two cards stack one per row so the names stay readable.
   - **"Інші товари" (Other products)** below: products added by link, as normal-size cards, each with a small ✕ to remove it.
     If there are none, a hint is shown: "Додайте товар за посиланням з silpo.ua". The "+ Додати товар" button is under the cards.
   - Each section has a small link "Вибрати всі" / "Зняти всі" (select all / clear all; the label toggles). The link is hidden for an empty section.
   - **Defaults on first open:** nothing selected, favourites included (an added product is selected when it is added). After that the last selection is remembered.
   - **Remembered in the browser (localStorage):** the added products and which products are selected. Changing the selection never clears or starts a search by itself.
   - **Add product by link:** "+ Додати товар" opens a field ("Вставте посилання на товар з silpo.ua") with an "Додати" button.
     - The page looks the product up from the link (it takes the slug from the URL and asks Silpo for the product); a new card (image + name) appears in "Інші товари", selected, and the field closes.
     - Accepted links: with or without `https://`, `www`, query string or trailing slash. Errors are shown under the field:
       "Це не посилання на товар Сільпо", "Не вдалося знайти товар", "Цей товар вже додано", and a message when the limit of **6 products in total** is hit.
     - Added cards behave like favourites (select/unselect, own column pair in the results).
     - If a search result is on screen, adding or removing a product re-runs the search so the table matches the cards.
2. **City dropdown** — all Ukrainian cities that have Silpo stores, sorted alphabetically.
   **Lviv (Львів) is preselected.** The list is loaded from Silpo's store list, not hard-coded.
3. **Search button** ("Шукати"). Always enabled. Shows a loading state and progress while working. If no product is selected, clicking it clears the results and shows a hint ("Оберіть хоча б один товар…"). Changing products or city never clears or starts anything by itself.
4. **Results table** (one table; scrolls horizontally inside its own area on narrow screens)
   - Column 1: store address
   - Then, per selected product, two columns under a header with the product name: **Кількість** and **Ціна**.
     Favourite columns come first and are marked with ⭐ in the header, then the other products (in the order they were added).
     Long names in the header are cut with `…`; the full name shows on hover.
   - Quantity cell: ✅ with number of bottles / ❌ not available (price cell empty) / "—" unknown (both cells "—")
   - Sorting: stores where a favourite is in stock first, then stores where any selected product is in stock, then the rest (each group by address)
   - A short summary line above the table, e.g. "12 stores in Lviv, product 1 available in 7"

5. **Christmas mood:** a gentle falling-snow animation drawn on a canvas on top of the whole page. It is purely decorative: clicks pass through it, it pauses while the tab is hidden, and it is switched off for users who have "reduce motion" enabled in their system settings.

6. **Name and icon:** the browser tab / home-screen name is "Silpo Checker", with an orange "C + magnifier" icon (`public/favicon-32.png`, `icon-192.png`, `apple-touch-icon.png`).

7. **Links from the Silpo app:** the add-product field also accepts share links from the Silpo app (`https://link.silpo.ua/<code>`, with or without `https://`). The page resolves the code through Silpo's deep-link API (see `API_NOTES.md`), gets the product id, and from there it is the same as a silpo.ua link (same checks, same messages, and the same product added from either link is recognised as a duplicate).

8. **Look (redesign):** fonts IBM Plex Sans / IBM Plex Mono (Google Fonts), accent `#FF6B00`, warm light background, colours, sizes and radii taken from `design/design-desktop.html` and `design/design-mobile.html`.
   - **From 640px wide:** filters in a white panel on the left (brand, city, ⭐ favourites with barcode and check box, other products with photo and ✕, "Додати товар за посиланням", Шукати) and the results on the right: title "N магазинів у місті X", subtitle, one chip per product ("… є у N"), and the table.
   - **Below 640px:** filters on top in a card; the table is replaced by one card per store (address, badge "N з M", one row per selected product with quantity and price). Stores with none of the selected products in stock are hidden behind a "Показати ще N магазинів" button. After a search the page scrolls to the results.
   - Same features as before: favourites, add by link, ✕, saved selection, progress while searching, snow.

9. **Filter chips:** the chip under the results title ("Пиво … є у 10") is a toggle button. Click one or more chips to narrow the results to stores where **all** the chosen products are in stock; the title then reads "5 з 23 магазинів…", and "Скинути фільтри" clears it. The numbers on the chips always show the totals for the whole city. A new search resets the filters.

## Architecture
A single static page with no backend: nothing to install, no Node.js. It can be opened as a local file or hosted on any static host.
- `public/index.html` — one file with HTML, CSS and vanilla JS (no build step, no dependencies). It does everything:
  - calls Silpo's public API directly from the browser (Silpo answers with permissive CORS headers, so no proxy is needed; see `API_NOTES.md`)
  - loads the store list (`/branches/`) and keeps only pickup stores (`hasPickup === true`)
  - resolves the two favourite products by barcode, and added products from their link's slug (`/branches/<id>/products/<slug>`)
  - checks availability with one request per store per product (`/branches/<store>/products?search=<slug>`), at most 5 requests in flight at a time
    (the 6-product limit keeps this to at most 6 requests per store), streaming progress to the UI
  - caches in memory only, reset on page reload: store list 24 h, product info 24 h, availability 5 min
  - remembers the added products and the selection in `localStorage`
- `API_NOTES.md` — the Silpo endpoints that were discovered and how they are called.
- `start.bat` (Windows) and `start.command` (macOS) — double-click to open `public/index.html` in the default browser.
- `.github/workflows/pages.yml` — optional GitHub Pages deployment of the `public` folder (Pages is not enabled yet, so the workflow currently fails; it is left in place on purpose).

## Non-goals
- No login, no cart, no ordering.
- No backend and no stored data other than the in-memory cache and the browser's `localStorage` (added products and selection).

## Error handling
- If Silpo is unreachable or an endpoint changes, show a clear message in the page instead of an empty table.
- If one store (or one request) fails, mark it "—" and carry on; the summary says how many requests failed.
- Log the failing Silpo request in the browser console.
- Known dependency: the page relies on Silpo continuing to send CORS headers for the page's origin (including `null` for a local file).
