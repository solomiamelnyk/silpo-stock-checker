# Silpo Stock Checker — Specification

## Goal
A small web page that shows, for a chosen city in Ukraine, which Silpo stores have specific products in stock (quantity and price, for pickup).

## Products
Two favourite products, identified by barcode (EAN-13), plus up to four more that the user adds by link (6 in total).

| # | Barcode        |
|---|----------------|
| 1 | 4820251790170  |
| 2 | 4820251790316  |

Names and images are always loaded from Silpo (never hard-coded) and cached.

## Look
- Fonts IBM Plex Sans (text) and IBM Plex Mono (numbers, barcodes), loaded from Google Fonts. Accent `#FF6B00`, warm light background `#F6F4F1`.
- Colours, sizes, spacing and radii come from the design references `design/design-desktop.html` and `design/design-mobile.html`.
- All UI text is Ukrainian. The page name (tab title, home-screen name, brand) is **Silpo Checker**, with an orange "C + magnifier" icon (`public/favicon-32.png`, `icon-192.png`, `apple-touch-icon.png`).

## Layout
- **From 640 px wide (desktop / tablet):** a white filter panel on the left (300–360 px) and the results on the right. Between 640 and 940 px the panel sits above the results at full width.
- **Below 640 px (phone):** the brand, then the filters in a card, then the results. The results table is replaced by one card per store (see "Results").

## Filter panel
1. **Brand** — logo + "Silpo Checker".
2. **Місто (city)** — all Ukrainian cities that have Silpo pickup stores, sorted alphabetically, with the store count. **Львів is preselected.** Loaded from Silpo's store list, not hard-coded.
3. **⭐ Улюблені (favourites)** — the two original products. They cannot be removed. Each is a compact row: photo (44 px), name on one line cut with `…` (full name on hover), barcode in mono type, and a check box.
4. **Інші товари (other products)** — products added by link. Each is a card with a photo (64 px; 56 px on phone), the full name, and a ✕ to remove it. Without products a hint is shown: "Додайте товар за посиланням з silpo.ua або із застосунку Сільпо".
5. Each section has a link "Вибрати всі" / "Скинути" (the label toggles; hidden for an empty section).
6. **Додати товар за посиланням** (dashed button) opens a field with an "Додати" button — see "Add a product by link".
7. **Шукати** — orange search button. Always enabled; shows "Шукаю…" while working.

### Selection
- **First open:** nothing is selected (favourites included). An added product is selected when it is added.
- The added products and the current selection are remembered in the browser (`localStorage`). Changing the selection or the city never starts or clears a search by itself.
- Clicking Шукати with nothing selected clears the results and shows "Оберіть хоча б один товар, щоб побачити наявність."
- If a result is on screen, adding or removing a product re-runs the search so the results match the cards.

### Add a product by link
- Accepted: `https://silpo.ua/product/<slug>` (with or without `https://`, `www`, query string, hash or trailing slash), and share links from the Silpo app, `https://link.silpo.ua/<code>`. The host must be exactly `silpo.ua`, `www.silpo.ua` or `link.silpo.ua`.
- silpo.ua links: the page takes the slug from the URL and asks Silpo for the product. App links: the code is resolved through Silpo's deep-link API to a product id (see `API_NOTES.md`), which is then looked up the same way. The same product added through either kind of link is recognised as a duplicate.
- On success a new card appears in "Інші товари", selected, and the field closes.
- Errors (shown under the field): "Це не посилання на товар Сільпо", "Не вдалося знайти товар", "Не вдалося відкрити посилання. Спробуйте ще раз" (app-link service unreachable), "Цей товар вже додано", and "Можна додати не більше 6 товарів разом".

## Results
While searching, the results area shows a loader instead of progress text: an orange spinner (it turns more slowly for users with "reduce motion"). The Шукати button shows "Шукаю…".

**Header**
- Title: "N магазинів у місті X" (with correct Ukrainian plural). Subtitle: "Вибрано K товарів · кількість і ціна в кожному магазині · оновлено щойно" (the age of the oldest data used, e.g. "оновлено 3 хв тому"; on a phone the "Вибрано K товарів" part is dropped). If some requests failed, a note says how many ("позначено «—»").
- **Product stats** (information only, not buttons): one line of plain grey text (`#6B655E`), one item per selected product with a gap between them: "⭐ Назва — є у **N**" (⭐ only for favourites; the number in dark bold; long names cut with `…`, full name on hover). N is the total for the whole city. There is no filtering by product.

- **Sort switch** (a segmented control right above the results, aligned right; on a phone it spans the full width, under the stats line and above the store cards): label "Сортувати:" and two `<button aria-pressed>` segments, at least 44 px tall on a phone. The active segment is white with a thin border, the inactive one grey text.
  - **«За наявністю»** (default): the order described below.
  - **«⌖ Найближчі»**: asks the browser for the location (`navigator.geolocation`, only when this segment is chosen or restored, never otherwise), with a small spinner in the segment while waiting. Then stores are sorted by straight-line distance (haversine from Silpo's latitude/longitude; stores without coordinates last) and each address shows its distance under it ("0,3 км", "12 км").
  - If the location is refused, unavailable or takes longer than 10 s, the switch goes back to «За наявністю» and the message "Не вдалося визначити ваше місцезнаходження" is shown under it.
  - The chosen sort is remembered in `localStorage` (`silpo-sort`); a remembered «Найближчі» asks for the location again after each page load. The position itself is kept only in memory, never saved or sent anywhere.
  - Needs HTTPS or localhost (the live site is HTTPS; a local `file://` copy may not offer location). Distances are measured from the user wherever they are, even if the selected city is far away.

**Order of stores (table and cards):** stores where a favourite is in stock first, then stores where any selected product is in stock, then the rest; each group by address. With the «Найближчі до мене» toggle on: nearest first instead.

**Desktop — table** (scrolls horizontally inside its own area if there are many products)
- Column "Адреса": the store address followed by the map button (see "Open in Google Maps"). Then one column per selected product: favourites first (⭐ in the header), then other products in the order they were added. Product names in the header wrap to at most two lines (full name on hover).
- Cell: ✅ quantity ("12 шт") with the price under it in mono type ("54,49 ₴"); "— Немає" when not available; "—" when the lookup failed.

**Open in Google Maps** (every store, in the table and in the cards)
- A small button with the Tabler icon "map-pin-share" (a pin with an arrow; MIT licence, pasted inline as SVG, outline style, no icon library) right after the address. It is a real link (`<a>`) with `aria-label` and `title` "Відкрити в Google Maps", opens in a new tab (`target="_blank" rel="noopener noreferrer"`).
- Look: 22 px icon inside a 44×44 px tap area; grey `#6B655E`; on hover and keyboard focus the icon turns orange `#C2410C` and the area gets a light grey rounded background `#EFECE8`.
- Link: `https://www.google.com/maps/search/?api=1&query=<encodeURIComponent("Сільпо, <address>, <city>")>`. Text query chosen over the store's latitude/longitude: checked for all 23 Lviv stores, 22 open a single Google place within 150 m of Silpo's own coordinates and the last (вул. Стрийська, 45) is the right street 218 m off; the text query also shows the store name, hours and photos, which a bare coordinate pin does not. Silpo's coordinates stay in the store data and are the fallback to switch to if a city turns out to match badly.

**Phone — store cards**
- One card per store: address with the map button right after it, a badge "N з M" (products in stock out of selected; not shown when only one product is selected), and one row per selected product with quantity and price on the right, or "— Немає".
- Stores with **none** of the selected products in stock are hidden behind a "Показати ще N магазинів" button; stores with stock are shown first.
- After a search the page scrolls to the results.

## Architecture
A single static page with no backend: nothing to install, no Node.js. It can be opened as a local file or hosted on any static host.
- `public/index.html` — one file with HTML, CSS and vanilla JS (no build step, no dependencies). It does everything:
  - calls Silpo's public API directly from the browser (Silpo answers with permissive CORS headers, so no proxy is needed; see `API_NOTES.md`)
  - loads the store list (`/branches/`) and keeps only pickup stores (`hasPickup === true`); keeps each store's address, city, latitude and longitude
  - resolves the two favourites by barcode, and added products by slug or product id
  - checks availability with one request per store per product (`/branches/<store>/products?search=<slug>`), at most 5 requests in flight at a time, retrying a failed request once
  - caches in memory only, reset on page reload: store list 24 h, product info 24 h, availability 5 min
  - remembers the added products and the selection in `localStorage`
  - keeps an installed home-screen copy up to date: when the page opens and each time it returns to the foreground (at most once a minute) it fetches itself without the cache; if the server's ETag/Last-Modified changed since last time it reloads once (never during a search; not when opened as a local file). Needed because GitHub Pages lets browsers cache the page for 10 minutes and a home-screen app can stay alive for days.
- `API_NOTES.md` — the Silpo endpoints that were discovered and how they are called.
- `design/` — the design references (`design-desktop.html`, `design-mobile.html`) that the look is based on. Not used at run time.
- `start.bat` (Windows) and `start.command` (macOS) — double-click to open `public/index.html` in the default browser.
- `.github/workflows/pages.yml` — publishes the `public` folder to GitHub Pages on every push to `main`. Pages is enabled in "GitHub Actions" mode; the site is public at https://solomiamelnyk.github.io/silpo-stock-checker/ even though the repository is private. Browsers keep the page for up to 10 minutes after a deploy, so use a hard refresh (Cmd+Shift+R).

## Non-goals
- No login, no cart, no ordering.
- No backend and no stored data other than the in-memory cache and the browser's `localStorage` (added products and selection).

## Error handling
- If Silpo is unreachable or an endpoint changes, show a clear message in the page instead of an empty table.
- If one store (or one request) fails, mark it "—" and carry on; the subtitle says how many requests failed.
- Log the failing Silpo request in the browser console.
- Known dependencies: the page relies on Silpo continuing to send CORS headers for the page's origin (including `null` for a local file), on the store list still having `hasPickup`, and on the app-link service (`sf-mobile-api.silpo.ua`) keeping its current format.
