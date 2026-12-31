# chassidus/: chassidus.com (Heichal Menachem) knowledge base

Everything known about the chassidus.com audio library: how the site is built, its APIs, the shape and size of the catalog, and where the audio lives. Start here, then open the one file that answers your question.

- Audit date: 2026-12-09 (read-only reconnaissance, no login, no bulk downloads).
- Machine-readable index with key constants: [`index.json`](index.json).

## Facts at a glance

| Question | Answer | Details |
|---|---|---|
| What is chassidus.com? | A 301 redirect to **https://chassidus-content.com**, "Chassidus – Heichal Menachem", a library of Chabad Chassidus audio classes (Yiddish by default, English, a little Lashon Kodesh) | [docs/overview.md](docs/overview.md) |
| Where does catalog data come from? | Static JSON files on **https://json.heichalapp.com** (public Cloudflare R2 bucket). No auth, CORS `*` | [docs/api/json-cdn.md](docs/api/json-cdn.md) |
| Where is the audio? | **https://media.heichalapp.com/{filePath}{fileName}.mp3** (public R2, unsigned, permanent URLs, Range supported). 64 kbps mono MP3 | [docs/media/audio.md](docs/media/audio.md) |
| Is there a dynamic API? | Only for accounts and saved tracks: **https://api.chassidus-content.com** (NestJS) | [docs/api/accounts-api.md](docs/api/accounts-api.md) |
| How big is the catalog? | **27,021 item records** (+38 only on category pages), **26,178 audio files** (26,077 served), **14,567 categories**, **192 speakers**, 933 topics, **12,849.5 hours / 341.6 GB** (exact, full crawl 2026-12-09/10). With the updates since, 2026-12-31: 27,150 items, 26,231 with audio, 14,578 categories, 12,880.3 hours | [docs/catalog/size-estimates.md](docs/catalog/size-estimates.md) |
| Where is the full catalog as data? | Sharded JSONL: items, categories, authors, topics, and a HEAD manifest of every audio file (size, ETag/MD5, Last-Modified) | [data/README.md](data/README.md) |
| How is it organized? | Per-language root category (en=1, yi=96, he=378), then a deep category tree; items sit in leaf categories, 25 per page | [docs/catalog/structure.md](docs/catalog/structure.md) |
| What fields do items, categories and authors have? | Field-by-field reference | [docs/catalog/data-model.md](docs/catalog/data-model.md) |
| How do I list everything? | It is done: [data/](data/README.md). To bring in what is new: [docs/resync.md](docs/resync.md) (32 minutes). To capture it all again, `scripts/fetch_catalog.py` (item IDs 1–26,851, 44,954–45,309, 47,186+; tree from 1/96/378) | [docs/enumeration.md](docs/enumeration.md) |
| Is there search? | No. Only a client-side filter of the speaker list | [docs/search-auth-limits.md](docs/search-auth-limits.md) |
| Rate limits / bot protection? | Cloudflare in front, nothing triggered at about 2 requests/second | [docs/search-auth-limits.md](docs/search-auth-limits.md) |
| Can I republish the audio? | The download agreement says private use only, no republishing. Get permission from Heichel Menachem first | [docs/media/audio.md](docs/media/audio.md#legal) |
| What is still unknown? | Auth API shapes, mobile-only endpoints, meaning of `seriesId`/`metadata`, why some records disagree, and more | [docs/open-questions.md](docs/open-questions.md) |

## Layout

```
chassidus/
├── README.md                  ← you are here (human + agent entry point)
├── index.json                 ← machine-readable: key facts/constants + file map with keywords
├── docs/
│   ├── overview.md            ← executive summary
│   ├── stack-and-hosting.md   ← framework, hosting/CDN, analytics, build-time env vars
│   ├── api/
│   │   ├── json-cdn.md        ← json.heichalapp.com endpoints, pagination, caching
│   │   ├── accounts-api.md    ← api.chassidus-content.com (auth, saved tracks)
│   │   └── web-routes.md      ← chassidus-content.com SPA routes / deep links
│   ├── catalog/
│   │   ├── structure.md       ← hierarchy, roots, link items, author-scoped trees
│   │   ├── data-model.md      ← field reference for item / category / author / config
│   │   └── size-estimates.md  ← exact counts from the full crawl, and the site's own inconsistencies
│   ├── media/
│   │   ├── audio.md           ← MP3 hosting, URL building, format, download policy
│   │   └── images-and-other.md← images CDN, no video/RSS/transcripts
│   ├── search-auth-limits.md  ← search, accounts and gating, rate limiting
│   ├── enumeration.md         ← how to crawl the full catalog (algorithms + curl)
│   ├── resync.md              ← how to update the data with what is new, what an update misses
│   └── open-questions.md      ← unknowns worth verifying
├── data/                      ← the full catalog as JSONL shards (see data/README.md)
│   ├── catalog/{items,categories,authors,topics,item_history}/
│   ├── hosting/media_head/    ← HEAD of every audio file: status, size, ETag/MD5, Last-Modified
│   └── site/                  ← curated.json (C0 snapshot), summary.json (the totals)
├── raw/                       ← recapture rules only; captures are not committed (gitignored)
│   ├── README.md              ← how to recapture each former capture and the full crawl (C0–C5): URL, script, rate, expected counts, quirks
│   └── SHA256SUMS             ← hashes of the 2026-12-09 audit captures, to compare a recapture against
├── scripts/
│   ├── fetch_catalog.py       ← full crawl, phases C0–C5, resumable, rate-capped, stop guard (Python stdlib)
│   ├── build_catalog.py       ← captures → data/ (deterministic); --verify runs the cross-checks; `update` merges an update
│   ├── update.py              ← the incremental update: its fetch (`fetch_catalog.py update`) and its merge
│   ├── test_update.py         ← tests of the merge and of a run that stops half way, against a made-up site
│   ├── shards.py              ← JSONL shard writer/reader/verifier (copy of otzer/scripts/shards.py)
│   └── audit/                 ← the throwaway scripts used for the audit (see README there)
└── work/                      ← gitignored: crawl captures (work/raw/), logs (work/state/), updates (work/update/)
```

## Conventions

- Raw captures are not committed. [`raw/README.md`](raw/README.md) says how to recapture each one (URL, script, rate, expected counts), and `raw/SHA256SUMS` holds the hashes of the 2026-12-09 captures for comparison. Recaptured samples go in `raw/samples/json-cdn/X.json` for `GET https://json.heichalapp.com/X`.
- "Item", "soundtrack", "class" and "shiur" all mean one audio record (`/items/{id}`). The API calls them soundtracks.
- The catalog counts in `docs/` are exact as of 2026-12-09/10 (`cache-version` `2026-12-09T10:15:02.972Z`); see [size-estimates](docs/catalog/size-estimates.md). The site republishes daily; `data/site/summary.json` has the counts after the last update.
