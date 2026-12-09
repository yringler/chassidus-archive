# Search, accounts and rate limits

## Search

- **There is no full-text or server-side search.** No search endpoint exists on the JSON CDN or the API, and there is no Algolia, Typesense or similar service. On the web build, the home and category pages have no `<input>` at all.
- The only search box is on `/{lang}/authors` ("Search author…"). It filters the already-loaded `/authors/{lang}` list on the client; typing caused zero network requests (verified with [`scripts/audit/search.js`](../scripts/audit/search.js)).
- The bundle has translation strings `searchPlaceholder` and `filterSearchPlaceholder` ("Filter by name") that don't appear in the web UI. They may be unused or mobile-only.
- To get search, build your own index from the enumerated JSON.

## Accounts and gating

- Browsing and streaming need **no login**.
- Accounts are email/password via `api.chassidus-content.com/auth/*` with JWT access and refresh tokens. See [api/accounts-api.md](api/accounts-api.md).
- Login is required for: "Listen Later" (`soundtracks/saved`), saved/history sync (`soundtracks/byTrackIds`), profile management, and the Download button (login plus the agreement).
- Listening history and progress stay on the client (`USER_AUDIO` in local storage, up to 100 tracks).

## Rate limiting and bot protection

- All hosts are behind Cloudflare. At up to about 2.5 requests per second (about 650 requests), there was **no** JS challenge, CAPTCHA, `429`, `Retry-After` or `X-RateLimit-*` header. Headless Chromium loaded the site normally.
- Higher rates were deliberately not tested.
- JSON responses are mostly `cf-cache-status: DYNAMIC` (every request reaches R2). Keep crawlers gentle.
- Unknown objects return a 6.5 KB HTML 404, not JSON.
