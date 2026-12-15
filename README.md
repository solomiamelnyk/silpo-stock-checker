# Silpo Checker

A web page that shows which Silpo stores in a chosen city have your products in stock for pickup (quantity and price). It starts with two favourites (Mova Non-alcohol, Mova Dark Non-alcohol) and you can add more by link.

Live: https://solomiamelnyk.github.io/silpo-stock-checker/

## Run
No server, no Node, nothing to install: it is a single static page that calls Silpo's public API straight from the browser.

- macOS: double-click `start.command`. Windows: double-click `start.bat`. Any OS: open `public/index.html` in a browser.
- Or serve it locally (closest to the live site): `cd public && python3 -m http.server 8080`, then open http://localhost:8080.

## Use
1. Pick a city (Львів is preselected) and tick the products you want. Nothing is ticked on the first visit.
2. Click **Шукати**. A spinner is shown while the stores are being checked.
3. Read the result: a table on a computer, or one card per store on a phone (stores without any of your products are behind "Показати ще N магазинів").
4. Click the pin icon after a store address to open that store in Google Maps (new tab).
5. Above the results, **Сортувати** switches between **За наявністю** (default) and **Найближчі**. «Найближчі» asks for your location and sorts stores nearest first, with the distance under each address; if it fails the switch goes back to «За наявністю». The choice is remembered, and the location is used only in your browser.
6. The line under the title shows how many stores in the city have each product ("… — є у 10"). It is information only.
7. Add more products with **Додати товар за посиланням**: paste a silpo.ua product link or a share link from the Silpo app (`https://link.silpo.ua/…`). Up to 6 products in total; ✕ removes an added product.

Your added products and your selection are remembered in the browser (localStorage).

## How it works
- `public/index.html` holds all the logic and styles and calls Silpo's public API (see `API_NOTES.md`). Silpo answers with permissive CORS headers, so no proxy is needed.
- The two favourites live in "⭐ Улюблені" and can't be removed. Everything you add goes to "Інші товари".
- Silpo has no bulk stock endpoint, so a search makes one request per store per product. At most 5 requests run at once; a failed request is retried once and shown as "—" if it still fails.
- Only stores with pickup enabled (`hasPickup`) are listed, because Silpo has duplicate records per address.
- Caches (memory only, reset on page reload): stores 24 h, products 24 h, availability 5 min.
- The map button links to `https://www.google.com/maps/search/?api=1&query=Сільпо, <address>, <city>` (URL-encoded). The icon is Tabler "map-pin-share" (MIT), inlined as SVG.
- Errors from Silpo are logged in the browser console.
- The look follows the references in `design/` (IBM Plex fonts from Google Fonts, accent `#FF6B00`).

## Publishing
Every push to `main` publishes the `public` folder to GitHub Pages (`.github/workflows/pages.yml`). The site is public even though the repository is private. After a deploy, browsers may keep the old page for up to 10 minutes: use a hard refresh (Cmd+Shift+R).

## Files
- `SPEC.md` — what the page does and how it should look.
- `API_NOTES.md` — the Silpo endpoints used (store list, product search, per-store stock, product by link, app links).
- `design/` — design references for the look.
