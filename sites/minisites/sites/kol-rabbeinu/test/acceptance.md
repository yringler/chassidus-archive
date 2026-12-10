# kol-rabbeinu: acceptance (MS2, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site kol-rabbeinu` → selection **5,790** recordings, 2,378 h; 1,431 pages; CSS 22.4 KB gzip; 26.8 MB.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| `speaker(87)` | 5,629 / 2,363 h | 5,629 / 2,363 h |
| + stories told by the Rebbe (speaker-less, `rebbe_voice` + `story`) | 161 | 161 (the spec lists them as a slice; selected by genre, since the DSL has no HM-path test) |
| Farbrengen parts / events | 4,017 / 1,008 | 4,017 / 1,006 (two rows carry no delivered day) |
| Sichos / maamarim / yechidus | 1,047 / 262 / 303 | 1,047 (+4 stories also tagged sicha) / 262 / 303 |
| Calendar days | 277 delivered | 294 day pages: every day sid on any row, occasion-only days and dated stories included |

## Spec acceptance

- Grid: a cell for every (year, month) with rows; rows before 5711 share an "earlier" column, rows without a year a "no year" column, rows without a month a "no month" row. Cells sum to 5,790 = the site total (checked on the built home page).
- `/day/03-19/` lists 38 years of the Rebbe's recordings (37 farbrengens + one year with sichos only) plus a story dated 5559 (the year of the event).
- `/f/5739-03-19/`: Play (reached by keyboard) plays part 1, then parts 2 and 3 with no interaction (Playwright, HM audio served locally).
- Default scheme dark; light passes the build's AA check; heat-cell numbers ≥ 4.5:1 in both schemes.

## Common checks

1. Count above. 2. 53,165 internal hrefs and anchors, none broken; outbound links in `outbound.json`. 3. `wa-theme-default wa-palette-default wa-brand-yellow wa-dark`, key #d9902f, Noto Serif Hebrew + IBM Plex Sans Hebrew + Space Mono; shots in `shots/` (home, event, day, year; en/he × dark/light; home on a phone). 4. Policy is `play` everywhere; every row has a Source link. 5. Tab reaches the play button and the lists. 6. 1,431 pages against ~1,400 [E]; 26.8 MB (largest page 131 KB).

## Not done / differences

- Day pages list farbrengens as links to their event pages and keep the playable rows for sichos, maamarim, yechidus and stories: repeating every farbrengen part on day pages took the site to 33.6 MB, over the 30 MB budget.
- Dates are in Space Mono, not IBM Plex Mono (not among the self-hosted fonts; filed in REQUESTS.md).
- Day pages, year pages, event pages, home and calendar are site-local modules (`site:*`), not the framework's `today` / `timeline` / `course` / `calendar`: the spec's newest-first order, `/f/<yyyy>-<MM-DD>/` keys and farbrengen-only events need them. Sichos and the other shelves use the framework `shelf`.
- The maamarim bridge links to `/maamarim/m/<sha256(piece_sid)[:10]>/`, MS5's key; all 51 targets existed in its build of 2026-12-10.
