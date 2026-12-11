# Silpo stock checker

A local web page that shows which Silpo stores in a chosen city have two specific beers (Mova Non-alcohol, Mova Dark Non-alcohol) in stock for pickup.

## Run
No server, no Node, nothing to install: it is a single static page that calls Silpo's public API straight from the browser.

- macOS: double-click `start.command`. Windows: double-click `start.bat`. Any OS: open `public/index.html` in a browser.

## How it works
- `public/index.html` holds all the logic and calls Silpo's public API (see `API_NOTES.md`). Silpo answers with permissive CORS headers, so no proxy is needed.
- The two original beers live in "⭐ Улюблені" (not selected on first open, can't be removed). Everything you add goes to "Інші товари".
- Added products and your selection are kept in the browser (localStorage).
- Extra products: use "+ Додати товар" and paste a silpo.ua product link (max 6 products in total). They are remembered in the browser (localStorage).
- Silpo has no bulk stock endpoint, so a search makes one request per store per product. At most 5 requests run at once.
- Only stores with pickup enabled (`hasPickup`) are listed, because Silpo has duplicate records per address.
- Caches (memory only, reset on page reload): stores 24 h, products 24 h, availability 5 min. Failed stores show "—".
- Errors from Silpo are logged in the browser console.
