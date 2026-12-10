# series: acceptance (MS11, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site series` → selection **6,916** recordings, 4,864 h; **255 pages**; CSS 24.2 KB gzip; 17.5 MB. Largest page 143 KB.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| Series with canonical recordings | 527 | 527 |
| 20 h or more | 74 series; 6,916 rec / 4,864 h; 21 teachers | 74; 6,916 / 4,864 h; 21 |
| 10 h or more | 122 | 122 (48 listed as shorter courses) |
| Likkutei Amarim (20 h+) | 23 | 23 |
| Part numbers set | 6,536 of 6,916 | 6,536 |

## Spec acceptance

- Home lists 74 courses; `/series/sefer/tanya-likkutei-amarim/` compares 23 (and 11 shorter ones below).
- Each of the 122 courses: listed rows and the sum of their durations equal the table's classes and hours (check.mjs, 0 differences).
- Progress: three classes marked heard survive a reload; the counter says 3, next-up says class 4, pace counts what is left, home shows the course under "continue"; the exported file holds the three ids; importing it in a fresh browser profile restores them (check.mjs `--progress`, all pass).
- Libraries: 16 otzer groups of more than 40 classes render as sub-courses, e.g. `/series/c/1001575/` (R' Yoel Kahn, Sefer HaMaamarim, 154 classes) on 8 pages.

## Common checks

1. Count above (exact). 2. 256 HTML files, 3,022 internal hrefs, 0 broken (anchors included); outbound links in `outbound.json`. 3. `wa-theme-shoelace wa-palette-shoelace wa-brand-purple`, key `#5b3fd1`, IBM Plex Sans Hebrew; shots in `shots/` (home, a course, a library, a sefer page; en/he × light/dark; phone width too). 4. Policy `play` everywhere: every row has a Source link; playback itself not exercised here (no network audio in this environment). 5. Sort buttons, filter and pace radios, "mark heard", the import button and every row's play button are reachable by Tab; the build's AA check passes. 6. 255 pages against ~170 [E] (×1.5): 122 course pages plus 74 later pages of long courses (the 150 KB page cap), 55 sefer and teacher pages, their two indexes, home and /how/. 7. `git status`: only `sites/series/` and one appended line in `REQUESTS.md`.

## Not done

- No true part-number gaps exist in the 74 on this data (every missing canonical part is a copy filed elsewhere, shown as a hollow station), so the empty-station display is built but not exercised on real data.
- IBM Plex Mono is not in `shared/fonts` (kol-rabbeinu's request); numerals use Plex Sans Hebrew with tabular figures.
- The catalogue's sefer and teacher filters are links to their comparison pages, not in-table filters; language and length filter in place with no script.
- Export/import, next-up and pace-from-progress use a site script (see README and REQUESTS.md).
