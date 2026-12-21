# likkutei-torah: acceptance (MS6, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site likkutei-torah` → selection **1,674** recordings, 1,109 h; 484 pages; CSS 22.8 KB gzip; 9.4 MB. Largest page 128 KB (`/teachers/36/page/2/`).

## Selection against the spec

| Slice | Spec [V] | Build |
|---|---|---|
| Both | 1,674 / 1,109 h | 1,674 / 1,109 h |
| gurari (14 Torah Or, 9 LT) | 23 | 0 extra: all 23 are tier-A copies of HM rows, shown once as the HM row |

## Spec acceptance

- Tables of contents: two columns, parts and sections in Chumash order, counts at the line ends. Section order and the place of each maamar are a **draft for owner review**; the order of maamarim inside a section is alphabetical until the owner gives the printed order (see `../README.md`).
- 304 maamar pages (Torah Or 144, LT 160); a maamar with several teachers groups its rows by teacher.
- A maamar with no recordings is not a link; one-teacher maamarim are greyed; a section with no recordings is greyed.
- `/likkutei-torah/today` (Worker) goes to `/week/<parsha>/`; week pages exist for all 53 parshiyos with a section.

## Common checks

1. Count above. 2. 16,168 hrefs in 485 HTML files, no broken internal link; every `/parsha/<key>/` target exists in the parsha site build; outbound links in `outbound.json`. 3. `wa-theme-shoelace wa-palette-shoelace wa-brand-yellow`, key #5a3a1e (10.2:1); Tinos, Heebo; shots in `shots/` (home, Torah Or contents, a section, a teacher, a week; en/he × light/dark), no console errors. 4. Policy `play`; rows on maamar and teacher pages have play, Source and Details. 5. Tab reaches nav, every maamar and teacher link on a section, then play buttons on row pages; the build's AA check passes. 6. 484 pages against ~400 [E] (×1.21); 9.4 MB. 7. `git status`: only `sites/hemshechim/`, `sites/likkutei-torah/` and one appended line in `REQUESTS.md` (hours-based progress).

## Not done

The printed order of maamarim within each section.

## Pagination (2026-12-10, owner's rule: 200 a page, no list past 2 pages)

`/teachers/1587/` (R' Boruch Wilhelm, 417 classes) was 3 pages; it is now an outline by sefer: Torah Or 292 → `/teachers/1587/torah-or/` (2 pages), Likkutei Torah 125 → `/teachers/1587/lt/`; each is one series. Any teacher over 400 gets the same split; inside a section, classes from two or more of his series get series subheadings. On a section page the per-teacher counts under each maamar now open that teacher's group on the maamar page (`#t<id>`), not his whole run (661 such links checked: each anchor's group count equals the link's). 468 pages; largest `/teachers/58/` 385 KB.

Home page (follow-up to PR #9): each part's count on a title page now opens that part in the sefer's table of contents (`/torah-or/#part-1` … `/lt/#part-6`), and the count is the part heading's own (unique recordings): Torah Or 440, 310, 123; Likkutei Torah 20, 313, 182, 137, 108, 42, each equal to the heading it opens. The sefer's name and "Table of contents" link the whole contents.

## Replan 2026-12, built 2026-12-18

Selection **2,464** / 1,553 h with chasidut.net (pin dropped); 481 pages. Every row is on a maamar, section or `more/` page (checked by `data-id` on the built HTML). Details, sizes, deviations and checks: `sites/docs/minisites/likkutei-torah.md`, "Built 2026-12".
