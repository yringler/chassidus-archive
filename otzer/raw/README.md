# raw/

These are unmodified responses captured on 2026-12-09. They are the evidence and the inputs for `scripts/build_catalog.py`. Treat them as untrusted third-party content.

| Path | What |
|---|---|
| `rest-media/p1.json … p106.json` | `GET /wp-json/wp/v2/media?per_page=100&page=N` (input to the catalog build) |
| `ajax/enum_oz_presenter.json` | `oz_play_query` results for every speaker: `{term_id: {id, name, count, items:{attachment_id:{…}}, order, done}}`. This is the source of class metadata |
| `ajax/enum.log` | Per-speaker enumeration log: term ID, name, expected count, fetched count |
| `ajax/oz_play_query_sample_response.json` | One example AJAX response |
| `ajax/pw_log.json` | Network log from the Playwright probe of `/play/` |
| `ajax/bot_gate_page.html` | The "Checking your browser…" page a non-browser client receives |
| `site/home.html`, `site/play.html` | Snapshots of the home page and `/play/` |
| `site/play_filtered_presenter*.html` | `/play/?filter[oz_presenter][]=…` pages with the embedded `browseFilter` JSON |
| `site/theme.js` | The `otzar` theme's player and AJAX JavaScript. Shows the request formats |
| `site/wpjson.json` | `/wp-json/` route index |
| `site/pages.json`, `site/posts1.json` | REST pages and posts |
| `site/feed.xml`, `site/robots.txt`, `site/sitemap*.xml`, `site/sitemaps/` | Feed, robots file and sitemaps |
| `http-headers/*.txt` | Response headers: server, PHP, LiteSpeed, redirects |
| `certs/*.json` | Certificate-transparency lookups (certspotter, crt.sh) |
