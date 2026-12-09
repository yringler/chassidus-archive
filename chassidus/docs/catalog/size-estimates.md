# Catalog size estimates

No endpoint publishes totals. These numbers come from random sampling of sequential IDs (2026-12-09). A full enumeration ([../enumeration.md](../enumeration.md)) would replace them with exact counts; if you do one, update this file.

| Entity | Estimate | Method | Confidence |
|---|---|---|---|
| **Item records** (`/items/{id}`) | **≈ 26,000** | IDs are sequential integers. A coarse scan every 500 IDs (plus finer probes) found populated ranges of **1 to ~26,880** and **~47,100 to ~49,220**, with nothing in between (e.g. 30,987–31,066 all 404). Random sampling: 182 of 199 IDs (91.5%) exist in the low range → ≈24.6k; about 75% in the high range → ≈1.6k. Highest ID seen: 49,216 | Medium (±1.5k) |
| **Distinct audio files** | **≈ 25,000** | Of sampled items, about 99% (low range) and about 86% (high range) have `filePath`; the rest are `linkType` pointers | Medium |
| **Categories** | **≈ 16,500** (roughly 11k–22k) | 31 of 120 random IDs in 1–64,000 returned 200 (max ID seen ≈ 63,616). 26 of the 31 were leaves (mostly 1–19 items). By root: 26 under `96` (yi), 5 under `1` (en). Excludes virtual `{author}-{cat}` IDs | Low to medium |
| **Speakers** | **184 unique** (175 with Yiddish content, 18 English, 0 Lashon Kodesh) | Counted from `/authors/yi`, `/authors/en`, `/authors/he` (overlapping). `author.id = 0` = no author | High (as of the 2026-03 snapshot of those files) |
| Classes per speaker (sum) | 9,995 (yi) + 4,453 (en) = 14,448 attributed | `totalClasses` in `/authors/{lang}`. An undercount: the files are stale and authorless items are excluded. Top: Reb Yoel Kahn (id 8) 3,431; ids 99 and 214 1,017 each; id 64 877; id 96 666; Reb Leibel Altein (id 9) 579 | Medium |
| Total audio duration | ≈ 11,000 hours | 37 random items averaged 27.0 min (median 25.6, range 47 s–68 min) × 25k | Low |
| Total storage | ≈ 300 GB | 64 kbps ≈ 28.8 MB/hour | Low |

Sampling data: 150 random item IDs in 1–50,500 with status, link type, author and duration; 82 returned 200 (80 with a file, 2 links) and 68 were 404. The file is not committed; [`raw/README.md`](../../raw/README.md#probesitem-id-random-samplejson-random-item-id-sample) says how to rerun it. The scripts are in [`scripts/audit/`](../../scripts/audit/) (`probe.js`, `probe2.js` for items, `probec.js` for categories).
