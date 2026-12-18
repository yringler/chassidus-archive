# hemshechim: acceptance (MS6, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site hemshechim` → selection **1,344** recordings, 1,144 h; 134 pages; CSS 21.9 KB gzip; 5.8 MB. Largest page: the Samach-Vav route, 125 KB.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| Samach-Vav (hm + otzer) | 876 / 725 h | 876 |
| gurari Samach-Vav (playable) | 75 | 75 (all canonical rows) |
| Ayin-Beis | 393 / 354 h | 393 / 354 h |
| Site total | 1,269 without gurari | 1,344 = 876 + 75 + 393 |

Placed on a maamar: 1,343; one gurari summary class is under "Other classes".

## Spec acceptance

- Both hemshech pages list their maamarim in order (Samach-Vav 44 since 2026-12-17, Ayin-Beis 43). The order is a **draft for owner review**: see `../README.md` and `unified/data/vocab/hemshechim.json`. Entries to check carry a "to check" flag.
- Course hours: every otzer series that touches the hemshechim has all of its rows in the site, so a series course's hours are the series' hours (R' Zalman Gopin's series 1007594: 7 rows, 8.8 h). R' Gopin's 117 h in the spec is his HM classes, which have no series; they form the course `hm-40` (117 h).
- Resume: the home page opens with the framework's continue block (`data-ms-continue`).

## Common checks

1. Count above. 2. 7,878 hrefs in 135 HTML files, no broken internal link; outbound links in `outbound.json`. 3. `wa-theme-default wa-palette-default wa-brand-cyan`, key #0f5c6e (7.56:1 on-loud), gold route colour #e3a53a; Noto Serif Hebrew, Alef, Source Sans 3; shots in `shots/` (home, Ayin-Beis route, a maamar, a course; en/he × light/dark), no console errors. 4. Policy `play`: on the maamar page all 49 rows have a play button and a Source link. 5. Tab goes skip link → nav → language/scheme → crumb → Play all → course group → each row's play, Source, Details; the build's AA check passes. 6. 134 pages against ~110 [E] (×1.22); 5.8 MB. 7. `git status`: only `sites/hemshechim/`, `sites/likkutei-torah/` and one appended line in `REQUESTS.md` (hours-based progress).

## Not done

The course progress bar is in hours (the framework's `data-ms-hours` over an `{ids, d}` shard: "12 / 117 hours heard").

## Pagination (2026-12-10)

No list is past 2 pages (the longest, `/ayin-beis/course/hm-13/`, is two); `page_size` params removed (every list pages at 200).
