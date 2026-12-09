# Catalog API: `https://json.heichalapp.com`

Pre-generated static JSON in a public Cloudflare R2 bucket. Every endpoint is `GET`, unauthenticated, with CORS `*`. The app appends `?timestamp=<cache-version>` only as a cache-buster; the server ignores it, and every endpoint works without it. Use `curl --compressed` (responses are zstd/gzip).

The Sample column links to the live endpoints. The responses captured on 2026-12-09 are not committed; [`raw/README.md`](../../raw/README.md#samplesjson-cdn-catalog-endpoint-samples) lists what each held and how to recapture it.

## Endpoints

| Endpoint | Purpose | Notes | Sample |
|---|---|---|---|
| `/cache-version` | Global content version (cache-buster) | `{"timestamp":"2026-12-08T10:15:03.666Z"}`, served as text/plain. Changes when content is republished, apparently a daily batch around 10:00–10:15 UTC | [cache-version.json](https://json.heichalapp.com/cache-version) |
| `/config/{lang}` | Sidebar root, colors, library roots | `{"sideBar":{"rootCategory":96,"colors":{…},"availableLibraries":{"en":1,"yi":96,"he":378}},"dynamicContent":{"weeklyCategoryId":"102","holidayCategoryId":"103"}}` | [config/yi.json](https://json.heichalapp.com/config/yi), [config/en.json](https://json.heichalapp.com/config/en) |
| `/home-content/{lang}` | Home page: daily studies + featured categories | `dailyStudies[]` (`entityName` `item` or `category`, `entityId`), `suggestions[]` (`redirectId`, `category`) | [home-content/yi.json](https://json.heichalapp.com/home-content/yi) |
| `/weekly-categories/{lang}` | Current parsha subtree | Array with one category node (e.g. `132` "מקץ") plus nested `subCategories` | [weekly-categories/yi.json](https://json.heichalapp.com/weekly-categories/yi) |
| `/holiday-categories/{lang}` | Current or upcoming holiday subtree | Array (e.g. `47689` "כסלו") | [holiday-categories/yi.json](https://json.heichalapp.com/holiday-categories/yi) |
| `/categories/{id}` | Category node with up to **2 levels** of children inlined | Key fields: `path[]` (breadcrumb), `totalSubCategories`, `totalSoundtracks`, `totalPages`, `subCategories[]` | [categories/96.json](https://json.heichalapp.com/categories/96), [19270.json](https://json.heichalapp.com/categories/19270) |
| `/categories/{id}/pages/{n}` | Items in a leaf category, **25 per page**, starting at 1 | Array of item summaries. A page past the end returns the R2 404 HTML page | [categories/19270/pages/1.json](https://json.heichalapp.com/categories/19270/pages/1) |
| `/categories/{authorId}-{categoryId}` | Speaker-scoped virtual category tree (e.g. `8-97`) | Same shape; `path` includes `{"id":"authors","type":"page"}` and `{"id":"8","type":"author"}`. `/pages/n` on a composite ID returned 404 in one test | [categories/8-97.json](https://json.heichalapp.com/categories/8-97) |
| `/items/{id}` | Full item (class) record | `filePath`, `fileName`, `duration` (seconds), `author` (+`totalClasses`), `topics[]`, `categories[]`, `upcomingSoundtracks`, `linkType`/`linkTarget`, `isAllowDownload`, `hasBookVersion`, `isDegraded` | [items/11013.json](https://json.heichalapp.com/items/11013); link items [48000](https://json.heichalapp.com/items/48000), [49208](https://json.heichalapp.com/items/49208) |
| `/authors/{lang}` | Speaker index grouped by Hebrew letter | `[{"latter":"א","authors":[{"id":152,"name":{en,he,yi},"totalClasses":2}]}]`. Note the misspelling `latter`. **Stale:** last modified 2026-03-16 | [authors/yi.json](https://json.heichalapp.com/authors/yi), [en](https://json.heichalapp.com/authors/en), [he](https://json.heichalapp.com/authors/he) |
| `/authors/{id}` | Speaker detail | `{"id":8,"name":{…},"categoriesByLanguage":{"en":[],"he":[],"yi":[{"id":"8-97",…}]},"itemsCount":{"en":0,"he":0,"yi":"3431"}}` (counts can be strings) | [authors/8.json](https://json.heichalapp.com/authors/8) |
| `/log-rocket-config/is_logs_enabled` | Feature flag | `{"isEnabled":false}` | — |
| `/topics/*`, `/search/*`, `/authors` (no suffix) | **Do not exist** (404) | Topics exist only embedded on items | — |

Field-by-field definitions: [../catalog/data-model.md](../catalog/data-model.md).

## Pagination

- `/categories/{id}/pages/{n}` returns 25 items per page. Example: `19270` has `totalSoundtracks:29`, `totalPages:2`; page 1 has 25 items, page 2 has 4, page 3 is a 404.
- Branch categories have `totalPages:0` and no item pages.
- `/categories/{id}` inlines children 2 levels deep. Grandchildren appear only as stubs (`id`, `title`, `totalPages:0`), so the tree has to be fetched recursively.

## Caching and freshness

- Files are regenerated in batches, and `Last-Modified` varies per file. Some files are stale: `authors/*` dates from 2026-03-16, while item files carry newer `author.totalClasses` (e.g. author 60 shows 122 in `authors/yi` but 800 inside `items/49198`).
- Most JSON responses show `cf-cache-status: DYNAMIC`, so every request reaches R2.

## Errors

Unknown objects return a **6.5 KB HTML** 404 page (R2's public-bucket page), not JSON. Check the status code before parsing.
