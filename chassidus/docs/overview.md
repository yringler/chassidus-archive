# Overview

Audit date 2026-12-09. Read-only: about 650 requests at no more than about 2.5 per second, no login, no full audio downloads (HEAD and 4 KB Range requests only).

## What the site is

- `chassidus.com` and `www.chassidus.com` (http and https) are served by Apache/2.4.57 (CentOS Stream), which answers every path with a `301` to `https://chassidus-content.com/<same path>`.
- The real product is **"Chassidus – Heichal Menachem"** (Heichel Menachem), a library of Chabad Chassidus audio classes in Yiddish (default), English and a small Lashon Kodesh section. It is the home of the Reb Yoel Kahn shiurim.
- The same codebase ships as the iOS app `id6480479409` and the Android app `com.chassidus.app`.

## Architecture in one picture

```
browser / mobile app (Expo, React Native Web)
   │
   ├── static app shell ─────────── chassidus-content.com        (DigitalOcean App Platform + Cloudflare)
   ├── catalog JSON (read-only) ─── json.heichalapp.com          (Cloudflare R2, public, pre-generated daily)
   ├── audio MP3 ────────────────── media.heichalapp.com         (Cloudflare R2, public)
   ├── images ───────────────────── images.heichalapp.com        (Cloudflare R2, public)
   └── accounts / saved tracks ──── api.chassidus-content.com    (NestJS on Express, DigitalOcean + Cloudflare)
```

The catalog is "baked": a backend job regenerates JSON files into R2 (it appears to run daily around 10:00 UTC, see `/cache-version`). There is no query engine, so no search, no filtering and no sorting beyond what the files contain.

## Key findings

- **Stack:** Expo SDK 51 web export, one 4.2 MB JS bundle, no SSR, sitemap or robots.txt. See [stack-and-hosting.md](stack-and-hosting.md).
- **Catalog API:** static JSON, unauthenticated. See [api/json-cdn.md](api/json-cdn.md).
- **Audio:** progressive MP3, 64 kbps / 44.1 kHz / mono, public unsigned URLs `https://media.heichalapp.com/{filePath}{fileName}.mp3`. See [media/audio.md](media/audio.md).
- **Size (exact, full crawl 2026-12-09/10):** 27,021 item records, 26,178 audio files (26,077 served by the CDN), 14,567 categories, 192 speakers, 933 topics, 12,849.5 hours, 341.6 GB. See [catalog/size-estimates.md](catalog/size-estimates.md); the data is in [../data/](../data/README.md).
- **Search:** none server-side. See [search-auth-limits.md](search-auth-limits.md).
- **Auth:** not needed to listen. Login is needed for "Listen Later" and for the in-app Download button (plus a download agreement). The MP3 files are public regardless.
- **Bot protection:** Cloudflare, nothing triggered at a gentle rate.
- **Enumeration:** walk the tree from categories `1`, `96`, `378`, or scan item IDs. See [enumeration.md](enumeration.md).
