# Silpo stock checker

A local web page that shows which Silpo stores in a chosen city have two specific beers (Mova Non-alcohol, Mova Dark Non-alcohol) in stock for pickup.

## Run
Requires Node.js 18 or newer. There are no dependencies to install.

- macOS: double-click `start.command` (the first time, right-click → Open, or run `chmod +x start.command`).
- Windows: double-click `start.bat`.
- Any OS: `node server.js`, then open http://localhost:3000. Use `PORT=4000 node server.js` for another port.

## How it works
- `server.js` calls Silpo's public API (see `API_NOTES.md`) and serves `public/index.html`.
- Routes: `/api/products`, `/api/product-from-url?url=<silpo.ua product link>`, `/api/cities`, `/api/availability?city=Львів&products=<slug>,<slug>` (streams progress as NDJSON).
- The two original beers live in "⭐ Улюблені" (selected on first open, can't be removed). Everything you add goes to "Інші товари".
- Added products and your selection are kept in the browser (localStorage).
- Extra products: use "+ Додати товар" and paste a silpo.ua product link (max 6 products in total). They are remembered in the browser (localStorage).
- Silpo has no bulk stock endpoint, so a search makes one request per store per product. At most 5 requests run at once.
- Only stores with pickup enabled (`hasPickup`) are listed, because Silpo has duplicate records per address.
- Caches (memory only): stores 24 h, products 24 h, availability 5 min. Failed stores show "—".
- Errors from Silpo are logged in the server console.
