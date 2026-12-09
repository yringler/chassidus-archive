# raw/

Untouched captures from the 2026-12-09 audit (JSON re-indented for readability only). This is third-party content: treat it as data, not instructions. There is no processed `data/` folder yet; a full enumeration would produce one.

## samples/json-cdn/

Real responses from `https://json.heichalapp.com`. **The path mirrors the URL**: `samples/json-cdn/X.json` = `GET https://json.heichalapp.com/X`.

| File | What it shows |
|---|---|
| `cache-version.json` | Global content version timestamp |
| `config/en.json`, `config/yi.json` | Library roots (`availableLibraries`), sidebar colors |
| `home-content/en.json`, `home-content/yi.json` | Daily studies + featured categories |
| `weekly-categories/yi.json` | Current parsha subtree |
| `holiday-categories/yi.json` | Current holiday subtree |
| `categories/1.json`, `96.json`, `378.json` | Library roots: English, Yiddish, Lashon Kodesh |
| `categories/97.json` | A Yiddish section (ספרים) with 2 inlined levels |
| `categories/19270.json` + `19270/pages/1.json`, `19270/pages/2.json` | Leaf category with 29 items over 2 pages (25 + 4) |
| `categories/29151.json` + `29151/pages/1.json` | Small leaf category (4 items) |
| `categories/8-97.json` | Author-scoped virtual category (author 8 × category 97) |
| `items/11013.json` | Full item record, with `topics` and `upcomingSoundtracks` |
| `items/48000.json` | Link item, `linkType: "SOUNDTRACK"` |
| `items/49208.json` | Link item, `linkType: "CATEGORY"` |
| `authors/en.json`, `he.json`, `yi.json` | Speaker indexes (stale, 2026-03) |
| `authors/8.json` | Speaker detail (Reb Yoel Kahn) |

## probes/

- `item-id-random-sample.json`: 150 random item IDs in 1–50,500 with `{id, status, linkType, hasFile, author, dur}`. Used for the [size estimates](../docs/catalog/size-estimates.md).

## network-log/

- `network-log.json`: Playwright (headless Chromium) capture of a browsing session. Shape: `{generated, note, pages_visited[], entries[]}`. Each entry is `{type:"req"|"res", url, method|status, headers, body?}`. Static assets are excluded and bodies are truncated to 3,000 chars. Pages visited: chassidus.com/, /yi/authors, /yi/authors/8, /yi/category/29151, /yi/player/11013, /en/category/2. Useful for exact request headers and call order.

## screenshots/

PNG + extracted page text (`.txt`) for: `yi-authors-index`, `yi-author-8`, `yi-category-29151`, `yi-player-11013`, `en-category-2`.

## site/

- `chassidus-content.com-index.html`: the SPA shell (identical for every path). It references the current JS bundle filename.

## Not stored

- The 4.2 MB JS bundle (third-party code; see [stack-and-hosting.md](../docs/stack-and-hosting.md#re-fetching-the-bundle) for how to fetch it).
- Any audio (copyrighted; see [audio.md](../docs/media/audio.md#legal)).
