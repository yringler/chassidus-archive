# reb-yoel: acceptance (MS7, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site reb-yoel` → selection **4,787** recordings, 3,443 h; 553 pages (+ 404); CSS 22.0 KB gzip; 20.8 MB of pages (25 MB with data shards), 610 files.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| All, `speaker(8)` canonical | 4,787 / 3,443 h | 4,787 / 3,443 h (HM 3,682, otzer 1,105) |
| Tanya / Melukat / Sefer HaMaamarim / Derech Mitzvosecha / Samach-Vav | 1,165 / 1,147 / 748 / 257 / 243 | same |
| Farbrengens / concepts (`genre:ideas`) / sugyos / niggunim | 546 / 233 / 176 / 150 | same; the sugya index also takes 3 rows tagged with a named sugya but not `topic:sugyos` (179) |
| Series / 10 h or more | 289 / 30 | 289 / 30 (exact hours ≥ 10; rounding gives 32) |
| Maamarim (distinct `piece_sid`) | 272 | 272 in the data; **234 on the board**. 38 are not maamarim: 19 `piece:none:*` (HM niggun albums, a yahrzeit, "ענינא דיומא"), 17 farbrengen dates (מוצ"ש פרשת … תשנ"ז and others), and 2 mis-parsed labels ("ר' יואל כהן - Series #1", 204 Derech Mitzvosecha rows; "כמה פרקים"). Their rows stay on the sefarim, farbrengen and niggun pages |
| Unsorted (no work, no genre) | 359 | `/more/` holds 358: every row no other door reaches (the 359 less 2 in the sugya index, plus 1 story) |

## Spec acceptance

- Home total is 4,787 (canonical), not 5,887.
- The four Tanya phone-class series (717, 690, 664, 651) lead the courses board and home with a "Complete cycle" badge; their course pages carry it under the title. They play in chapter order: the source series order (`part_no`, then id) puts chapter 10 before 6 in 717, so the course route sorts chapter-by-chapter series by section (the framework's `order: "section"`); a script over the built pages finds no chapter out of order and no part inversion within a chapter in any of the four. "Play all" on `/courses/717/` played rows 1–4 in turn (test audio served locally).
- A maamar links to a `maamarim` page that exists: 135 maamarim with other teachers link to `/maamarim/m/<sha256-10>/`; all 135 exist in the current `maamarim` build.
- No class appears twice on any shelf: no page of the 553 has the same recording id twice.

## Common checks

1. Count above. 2. Every route of the spec exists; 28,566 hrefs, none broken inside `/reb-yoel/`; outbound links in `outbound.json`. 3. `wa-theme-default wa-palette-default wa-brand-red wa-light`, key `#c62828`, Secular One + Assistant, spec tokens in `theme.css`; shots in `shots/` (home, course 717, sugyos; en/he × light/dark). 4. Committed policy is `play` everywhere (owner decision 6): every row has a Source link; on course, chapter, niggunim, farbrengen-year and sugya pages the first row plays and becomes the red current row; progress counts heard rows (3 / 283 after three). 5. Doors, boards, cells and rows are plain links and buttons in reading order; the build's AA check passes. 6. 553 pages against ~400 [E] (×1.38); 20.8 MB. 7. `git status`: only `minisites/sites/reb-yoel/`.

## Not done

- Seek-and-resume after reload was not re-tested here (framework player behaviour, tested by MF1).
- The about page's biography is a draft for the owner.
- `/sefarim/` gives Torah Or, Likkutei Torah and Likkutei Sichos (75–79 rows each) a flat shelf: their tocs are three levels deep and would need a section route per book.

## Chazara section (2026-12-23, owner decision 20)

- `/chazara/` counts 386 recordings, 346 h, 282 farbrengens: the site's canonical `genre:chazara` rows, blank tapes out. Its twelve years and "Year not known" add up to 386; `/farbrengens/` is at 410 and holds none of them.
- Longest year page: 62 recordings (5745, 5746), closed under its months; no list is paged.
- Looked at in a browser at 1280x800 and 375x812, English and Hebrew: index, 5745, undated, and the home's six doors. No sideways scrolling.
- `/courses/` no longer shows the seven yearly chazara series.
