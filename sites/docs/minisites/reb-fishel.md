# reb-fishel — ר' פישל אסטער

Spec for the mini-site at `/reb-fishel/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Built in `minisites/sites/reb-fishel/` (its README lists the modules).

## Verdict (speaker review, 2026-12-14)
Reb Fishel Oster (speaker 60) has **396.3 counted hours** (`speakers.json` `total.hours`), over the 250-hour line of AGENTS.md "Speaker mini-sites". **Verdict: own site.** His recordings are four distinct courses in two languages (a weekly Yiddish shiur on Torah Or / Likkutei Torah, an English maamarim course, Project Likkutei Sichos, farbrengens), which the archive's speaker page shows as one list of 587 rows in 4 series. Note: about 28 h of the 396 are second uploads not yet marked as duplicates (data gap 2), so the true figure is nearer 368 h, still well over the line. (`speaker-review.md` does not exist on this branch; this section is the record until it does.)

## Audience
Two audiences who rarely overlap. Yiddish-speaking chassidim who follow his weekly shiur in Torah Or and Likkutei Torah and his farbrengens; English speakers learning the Rebbe's maamarim part by part and Project Likkutei Sichos.

## Purpose
His courses as courses, split by language at the door: the weekly shiur entered by parsha, the maamarim class by class in order, the sichos by volume, the farbrengens by year.

## Data selection
`speaker(60)`: **[V]** 587 recordings / 396 h (690 raw; all HM). Labels yi 297 / 228.4 h, en 290 / 167.9 h.

Every row falls in exactly one course (`modules/lib.ts` `courseOf`, fields only, first match wins). The two HM series ids and two HM category units are in `site.json` (home route `params.courses`).

| Course | Rule | Count |
|---|---|---|
| Tanya | `series_id` 614 | **[V]** 25 / 13.7 h (Likkutei Amarim ch. 1–10) |
| Derech Mitzvosecha | `series_id` 19341 | **[V]** 8 / 6.4 h (Minui Melech) |
| Farbrengens | `has(genre,"genre:farbrengen")` | **[V]** 40 / 32.7 h, 5780–5787 |
| Weekly shiur | `work` has `work:torah_or` or `work:likkutei_torah` | **[V]** 152 / 121.5 h; 49 parshiyos, 105 maamarim; 7 rows with no `parsha` (yom tov drushim, by `section`) |
| Second folder | `piece_sid` whose `Piece.owner` is TO or LT, or in HM unit 29149 ("שיעורים מיוחדים") | **[V]** 66 / 51.7 h; 54 with a TO/LT piece, 12 with none (incl. the Chai Elul farbrengen and a Sefer HaMaamarim shiur) |
| Likkutei Sichos | a `section` under `work:likkutei_sichos`, or in HM unit 56077 ("Trending") | **[V]** 119 / 90.9 h; 25 with one volume section, 1 with five, 93 with none |
| Maamarim (English) | `l` = en and in an HM class (`units`) | **[V]** 171 / 77.0 h in 26 classes |
| More | the rest | **[V]** 6 / 2.4 h (5 `genre:ideas`, 1 Sefer HaMaamarim Melukat maamar) |

The Yiddish side is exactly the yi rows (297) and the English side the en rows (290).

## Pages and navigation
| Route | Module | Content | Fields |
|---|---|---|---|
| `/reb-fishel/` | `site:home` | hero (archive total, this collection), two facing columns: אידיש (rtl) and English (ltr), each with its courses as ledger lines and "start here"; continue listening | `l` (by course), `units`, luach via `/today` |
| `/weekly/` | `site:weekly` (index) | chumash → parsha ledgers (a `[data-grid]` index), each count opening its parsha page; lines to the yom tov drushim and the second folder | `parsha` (+ chumash `ord`) |
| `/weekly/yom-tov/` | `site:weekly` (yomtov) | the 7 weekly rows with no `parsha`, under their first `section` | `section` |
| `/weekly/:parsha/` | `site:weekly` (parsha) | the parsha's maamarim, each a part of one course with its shiurim in class order; prev/next parsha; "also in the second folder" with counts opening that maamar's group | `piece_sid`, `units[].ord`, `part_no` |
| `/weekly/folder/` | `site:weekly` (folder) | the second folder in three closed groups by sefer (`Piece.owner`; maamar not identified), each maamar under its own anchored heading in the folder's order, linking to the parsha page holding the same maamar; says why it is apart | `piece_sid`, `Piece.owner`, `units` |
| `/maamarim/` | `site:maamarim` (index) | the 26 classes grouped by the maamar's year, 5716 first; a class split over two HM folders sits next to its other half | `units[].uid`, unit `title`, `Piece.year`, `year`, `piece_sid` |
| `/maamarim/:unit/` | `site:maamarim` (class) | one class, parts in order, play-through, progress; the same maamar in another class here; the maamar on the `maamarim` site | `units[].ord`, `piece_sid`, `Piece.speakers` |
| `/likkutei-sichos/` | `site:sichos` | by volume (5 volumes), "across several volumes", then the 93 unsorted rows in HM's order with a note | `section` `sec:likkutei_sichos:vNN`, `units[].ord` |
| `/farbrengens/`, `/:year/` | `timeline` | by year → event | `genre`, `year`, `cal`, `hm_event` |
| `/sefarim/tanya/`, `/sefarim/derech-mitzvosecha/` | `course` | the two series as courses | `series_id`, `section` |
| `/more/` | `site:more` | the rest under genre / work, with why | `genre`, `work` |
| `/about/` | `prose` | what is here; **[G]** biography from the owner | none |

92 pages **[V]**, 1.8 MB. No list passes 200 rows (the largest is the 93 unsorted sichos), so nothing pages.

Dropped from the plan until the data has the field: `/weekly/years/<year>/` (needs `shiur.year`, gap 3) and per-volume pages for Likkutei Sichos (only 5 volumes have rows; gap 4).

**Which class a row is in.** 20 English rows are in two HM classes. A row goes to the class that holds more rows of its maamar (`piece_sid`), then to the one whose rows are more nearly all that maamar, then to its first (`modules/maamarim.ts` `homeUnit`). So uLecachtem 5716 part 1 (row 47720, also filed in the B'Chof Hei folder 63199) stays with parts 2–6 in 63202, and the 8 Boruch SheAsah Nisim 5715 rows get their own class 63398 instead of sharing 63374 with Ashrei Sivchar. Units 63397 and 63398 have the HM title "Reb Fishel Oster", so `site.json` (`piece_title`) names them by their maamar's `label_he`.

## Start here
- **Yiddish:** this week's parsha (`/reb-fishel/today` → `/weekly/<parsha>/` through the Worker, `today` in `site.json`), or Tanya chapter 1.
- **English:** LeHovin Inyan Rosh HaShana 5716, part 1 (`/maamarim/63200/`), the first maamar of the 5716 run.

## Visual theme: the shiur room's ledger
Warm paper, one deep bottle-green ink, a thin ruled line under every row. Lists are ledgers: a small margin number in a rust "red-ink" colour with a rule beside it, the title in ink, the count and hours at the end of the line. The home page is two facing ledger pages split by a ruled gutter, Yiddish right-to-left and English left-to-right. Kept apart from reb-yoel's black-and-red notice board by its paper, serif type and thin rules.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-green wa-light`; `brand_key` `#1d5a4c`.
- **Fonts:** Frank Ruhl Libre (Hebrew and Yiddish, headings), Source Serif 4 (English body).

```css
:where(:root), .wa-light {
  --wa-color-surface-default: #f8f3e6; --wa-color-surface-raised: #fbf8ef;
  --wa-color-surface-lowered: #efe7d2; --wa-color-surface-border: #cdbf9d;
  --wa-color-text-normal: #1f2420; --wa-color-text-quiet: #5c5848; --wa-color-text-link: #1d5a4c;
  --rf-ink: #1d5a4c; --rf-line: #d8cba9; --rf-margin: #b4513a;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #17201d; --wa-color-text-normal: #ece6d6; --wa-color-text-link: #8fd2bf;
  --rf-ink: #8fd2bf; --rf-line: #34413b; --rf-margin: #e59a85;
}
```

## Data gaps (fix upstream in `unified/scripts`, each with a `*_method`, a doc and tests)
1. **Weekly rows: `work`, `section`, `parsha` from the piece.** 54 rows have a TO/LT `piece_sid` (`piece_method: title`) and empty `work`/`section`/`parsha`; copy the piece's owner as `work`, and the section/parsha that the same piece's tagged rows carry. Until then they are on `/weekly/folder/`, not on the parsha pages.
2. **Second uploads.** About 37 of the 66 folder rows are a second upload of a shiur on a parsha page (same shiur number in the HM `file_name`, duration within 5 s, different HM item). Mark them as duplicates (cluster or `dup`) so they drop out of the counts.
3. **`shiur` field** `{sefer, n, year, page, method: "file_name"}` from `file_name` (TO93–TO216, LT2–LT285, 5782–5787) for the course order and a by-year view. The weekly rows carry no `year` at all today.
4. **Likkutei Sichos.** `work:likkutei_sichos` on all 112 sichos rows (none have it); volume, parsha/occasion and sicha number for the 93 without a section; the volume sections' `label_he` name one sicha (`חלק כ - שיחה ב`) instead of the volume.
5. **English maamarim.** Pieces missing for B'Chof Hei B'Kislev 5716, Bosi LeGani 5744 and 5745, the Rayatz 5710 classes and Basi L'gani 5726; Bosi LeGani 5724 and 5744 carry `year:5716` from a mis-nested HM folder (the site takes the piece's year, else the latest year); maamarim split across two HM folders need one unit or piece to join them.
6. **Small.** The Chai Elul farbrengen in unit 29149 (113 min) has no `genre`; one weekly LT shiur is `genre:niggun` from its folder.
7. **Pieces split by shiur number.** `piece:likkutei_torah:0:כי_תשמע_1` and `…_2` (rows 48048, 48063, both labelled "כי תשמע") look like one maamar whose two shiurim ("#1", "#2") became two pieces, so /weekly/reeh/ shows "כי תשמע" twice. Check the `piece_method: title` rule for a trailing shiur number across his weekly rows.
8. **Units titled with the speaker's name.** HM units 63397 and 63398 have the title "Reb Fishel Oster" (`Unit.title`, `title_method: source`); the site names them by their piece through `site.json` `piece_title`. A unit title rule upstream (fall back to the members' piece) would retire that list.

## Acceptance
- Home total reads 587 (until gap 2 lands, then drops by the marked duplicates); the two sides add up to it.
- No class appears twice on `/weekly/` or a parsha page (the folder rows stay on their own page).
- Every count opens exactly its rows.
- `find dist/mini/reb-fishel -type d -name page` is empty; `npm run check:consumable` passes.
