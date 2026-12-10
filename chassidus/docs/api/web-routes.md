# Web routes (SPA deep links)

Site: `https://chassidus-content.com`. All routing happens in the client (expo-router). The server returns the same `index.html` for every path, and the page title is always "Chassidus", so there is no per-page HTML or meta to scrape.

| Route | Meaning |
|---|---|
| `/{lang}` | Home (`yi` default; `en`, `he`) |
| `/{lang}/category/{categoryId}` | Category view. Leaf categories redirect to `/{lang}/category/{id}/{page}` |
| `/{lang}/player/{itemId}?categoryId={cid}` | Player for one class (`categoryId` sets the playlist context) |
| `/{lang}/authors` | Speaker index (A–Z) |
| `/{lang}/authors/{authorId}` | Speaker page |
| `/{lang}/saved`, `/history`, `/edit`, `/landing`, `/contact`, about/privacy/terms | User and static pages |

A public deep link to a class: `https://chassidus-content.com/{lang}/player/{itemId}`.

Screenshots of several of these pages can be retaken with `scripts/audit/cap.js`; see [`raw/README.md`](../../raw/README.md#screenshots-page-screenshots-and-text).
