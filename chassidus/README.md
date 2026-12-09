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
| How big is the catalog? | About 26k item records (about 25k real audio files), about 16.5k categories, 184 speakers, about 11k hours / 300 GB (estimates) | [docs/catalog/size-estimates.md](docs/catalog/size-estimates.md) |
| How is it organized? | Per-language root category (en=1, yi=96, he=378), then a deep category tree; items sit in leaf categories, 25 per page | [docs/catalog/structure.md](docs/catalog/structure.md) |
| What fields do items, categories and authors have? | Field-by-field reference | [docs/catalog/data-model.md](docs/catalog/data-model.md) |
| How do I list everything? | Walk the category tree from 1/96/378, or scan `/items/{id}` for IDs 1–27,000 and 47,000+ | [docs/enumeration.md](docs/enumeration.md) |
| Is there search? | No. Only a client-side filter of the speaker list | [docs/search-auth-limits.md](docs/search-auth-limits.md) |
| Rate limits / bot protection? | Cloudflare in front, nothing triggered at about 2 requests/second | [docs/search-auth-limits.md](docs/search-auth-limits.md) |
| Can I republish the audio? | The download agreement says private use only, no republishing. Get permission from Heichel Menachem first | [docs/media/audio.md](docs/media/audio.md#legal) |
| What is still unknown? | Exact counts, auth API shapes, mobile-only endpoints, and more | [docs/open-questions.md](docs/open-questions.md) |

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
│   │   └── size-estimates.md  ← counts and how they were estimated
│   ├── media/
│   │   ├── audio.md           ← MP3 hosting, URL building, format, download policy
│   │   └── images-and-other.md← images CDN, no video/RSS/transcripts
│   ├── search-auth-limits.md  ← search, accounts and gating, rate limiting
│   ├── enumeration.md         ← how to crawl the full catalog (algorithms + curl)
│   └── open-questions.md      ← unknowns worth verifying
├── raw/                       ← recapture rules only; captures are not committed (gitignored)
│   ├── README.md              ← how to recapture each former capture: URL, script, rate, expected counts, quirks
│   └── SHA256SUMS             ← hashes of the 2026-12-09 captures, to compare a recapture against
└── scripts/
    └── audit/                 ← the throwaway scripts used for the audit (see README there)
```

## Conventions

- Raw captures are not committed. [`raw/README.md`](raw/README.md) says how to recapture each one (URL, script, rate, expected counts), and `raw/SHA256SUMS` holds the hashes of the 2026-12-09 captures for comparison. Recaptured samples go in `raw/samples/json-cdn/X.json` for `GET https://json.heichalapp.com/X`.
- "Item", "soundtrack", "class" and "shiur" all mean one audio record (`/items/{id}`). The API calls them soundtracks.
- Numbers marked as estimates come from random sampling; see [size-estimates](docs/catalog/size-estimates.md) before relying on them.
