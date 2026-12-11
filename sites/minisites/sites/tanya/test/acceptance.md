# tanya: acceptance (MF1, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site tanya` → selection **4,041** recordings, 2,875 h; 274 pages; CSS 20.5 KB gzip; 16.9 MB.

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| Tanya without daily, hm + otzer | 3,755 / 2,705 h | 3,755 / 2,706 h |
| + gurari, + baras (canonical rows) | 278 + 139 | 147 + 139 |
| Site total | (3,755 + 417 − tier-A copies) | 4,041 |
| Likkutei Amarim (hm + otzer) | 2,624 | 2,624 (2,885 with gurari/baras) |
| Shaar HaYichud / Igeres HaTeshuva / Igeres HaKodesh / Kuntres Acharon | 534 / 249 / 297 / 34 | 534 / 249 / 297 / 34 |
| English | 411 | 411 |

Gurari has 277 Tanya files (spec 278); 130 of them are tier-A copies of HM items, so they appear once, as the HM row, playing the R2 copy (85 HM rows play from `chassidus.torahlearningtools.com/gurari/`). 3,755 + 147 + 139 = 4,041.

## Spec acceptance

- `/tanya/likkutei-amarim/` shows 53 chapters, none empty (2–119 recordings each). Front matter sits in one labelled row above the grid; the `v1` cell is dropped (see REQUESTS).
- Chapter 1: 119 recordings, 22 teachers, on one page (the section module pages at 200 rows since 2026-12-10). Every one of the 53 chapter pages has an English chip with at least one English class on its first page.
- HM 4958 (Igeres HaKodesh 26) is one row; its gurari twin `g-acykqp3q` is not listed; Play requests `chassidus.torahlearningtools.com/gurari/…`.
- Playing a class on chapter 3 and clicking "next" to chapter 4: same recording, still `playing`, page swapped.

## Common checks

1. Count above. 2. 22,734 internal hrefs, none broken; outbound links in `outbound.json`. 3. `wa-theme-default wa-palette-default wa-brand-blue`, key #1f3a5f, gilt accent #b08d2f, Frank Ruhl Libre + Heebo; shots in `shots/` (home and chapter 1, en/he × light/dark). 4. Policy is `play` everywhere (owner decision 6): every row has a Source link or is a link-out row; on home, chapter, teacher and English pages the first row plays, seeks to 0:30 and resumes there after a reload (test audio served locally). 5. Tab reaches chips, groups, every row's play button, and all player controls; the build's AA check passes; the gilt play button with ink icon is 5.1:1. 6. 274 pages against ~230 [E]; 16.9 MB. 7. `git status`: only `sites/tanya/`, `sites/yomi/` and appended lines in `REQUESTS.md`.

## Not done

"My teacher" mode, the header progress line, and the complete-cycle flag on R' Yoel Kahn's phone series need framework work (filed). Chapter pages over 200 rows are split into two pages, and their language chips filter one page at a time.

## REQUESTS.md items raised by MF1 (both sites), and how each stands

| # | Request | Resolution so far |
|---|---|---|
| 1 | framework.css: reset Web Awesome's `li` margin in framework lists (coverage ticks were 0 px wide) | open; worked around in both theme.css files |
| 2 | context.href picks a var-less route over the one using the vars (all yomi calendar/prev-next links went to `/yomi/`) | open; worked around by route order in yomi |
| 3 | today: prev/next to skipped keys (`/yomi/d/06-30/` missing) | open; the one broken link in yomi |
| 4 | today: card option to keep only the page's Tanya cycle | open; matching cycle sorts first and is labelled |
| 5 | hebYear(5785) → `78״5` | open; yomi shows digits for Sicha years |
| 6 | calendar dots too heavy for the 150 KB page budget | open; yomi calendar ships without dots |
| 7 | section: chips on a paged section filter one page | open |
| 8 | course: flag complete-cycle series | open |
| 9 | "my teacher" mode | open |
| 10 | header progress line over a work | open |
| 11 | yomi streak row and remembered yi/en choice | open |
| 12 | data: `likkutei_amarim:v1` is a mis-parse of הקדמת המלקט חלק א | data-side; tanya drops the cell in a site-local toc |

Site-local modules: `modules/toc.ts` (front-matter label, `drop`), `modules/home.ts` (link to today's portion in yomi).

**Headline totals (data d1-3).** The selection now also takes rows tagged only with a Tanya section (15) and leaves out the 3 gurari duplicates: **4,053** recordings, 2,884 h. The hero gives Tanya's archive-wide `Subject.total` (5,540 recordings, 3,281 h, 31 teachers) and, labelled "In this collection", 4,053, with the reason: the 1,487 daily Tanya classes are on `yomi`. Every section's count equals its `total`.

## Pagination (2026-12-10, owner's rule: 200 a page, no list past 2 pages)

No list is past 2 pages. The framework outline does the long ones with its default levels, as the plan asks (part of the sefer, then the teacher's series): `/tanya/teachers/8/` (1,165) → Likkutei Amarim 717, Shaar HaYichud 216, Igeres HaTeshuvah 119, Igeres HaKodesh 113; Likkutei Amarim → 13 series pages, listed in the order of their numbers since 2026-12-10 (Series # 1 283, # 2 107, # 3 23 … # 16 29; HM's Hebrew Likkutei Amarim series, 58, sorts first), 5 smaller series inline with series subheadings, also by number (`util.seriesOrder`). `/tanya/teachers/58/` (494) → five parts. `/tanya/english/` (524) → parts, Likkutei Amarim (461) by teacher. Every outline count equals its page's count. The home doors now count what their pages list (`where` takes the part's work or any of its sections, like the toc): Igeres HaTeshuvah 268 (was 259), Igeres HaKodesh 306 (was 297). `page_size` params removed (ignored). Largest page `/tanya/teachers/73/` 441 KB (limit 450 KB; P5's english work on teacher 73 decides it).

## Daily Tanya portions on chapter pages (data d1-10, 2026-12-11)

The five `/<work>/:n/` routes are `site:section` (`modules/section.ts`: the framework `section` plus one block; `modules/toc.ts` maps the toc's `section` links to it). Build on real data: 235 pages, 20.1 MB; largest page unchanged (`/tanya/teachers/73/likkutei-amarim/`, 407 KB); chapter 1 is 211 KB with the block.

- 121 chapter pages carry "Daily Tanya portions in this chapter" (every chapter `tanya-yomi.json` `by_sid` names; the 18 Kuntres Acharon cells with hash keys are other sections with no portion): two closed groups, Regular year then Leap year, each with its count of classes; each portion `id="ty-<tyid>"`, headed by its day(s) (linked to `/yomi/d/<MM-DD>/`, both days for a 29+30 portion), the part of this chapter ("Start of Likkutei Amarim, Chapter 1") and the other chapter it spans (linked), then its classes (`portion.r`). E.g. `/tanya/likkutei-amarim/4/`: regular 8, leap 11. A line under the page head links to the block.
- Hero and chapter counts unchanged (the daily rows stay out of the selection; the note says they are parts of the chapter, filed under the daily learning, not counted).
- Test: `test/section.test.ts` (synthetic portions over the fixture: grouping and order, anchors, part labels, day links, the spanned chapter, no block without `tanya-yomi.json`).
- Consumable: no `site:section` failures; `check:links` 0 broken.
