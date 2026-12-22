# reb-fishel — ר' פישל אסטער

Spec for the mini-site at `/reb-fishel/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Built in `minisites/sites/reb-fishel/` (its README lists the modules).

## Verdict (speaker review, 2026-12-14)
Reb Fishel Oster (speaker 60) has **396.3 counted hours** (`speakers.json` `total.hours`), over the 250-hour line of AGENTS.md "Speaker mini-sites". **Verdict: own site.** His recordings are four distinct courses in two languages (a weekly Yiddish shiur on Torah Or / Likkutei Torah, an English maamarim course, Project Likkutei Sichos, farbrengens), which the archive's speaker page shows as one list of 587 rows in 4 series. Since pipeline d1-13 the second uploads are paired upstream and his counted total is 364.9 h, still well over the line. (`speaker-review.md` does not exist on this branch; this section is the record until it does.)

## Audience
Two audiences who rarely overlap. Yiddish-speaking chassidim who follow his weekly shiur in Torah Or and Likkutei Torah and his farbrengens; English speakers learning the Rebbe's maamarim part by part and Project Likkutei Sichos.

## Purpose
His courses as courses, split by language at the door: the weekly shiur entered by parsha, the maamarim class by class in order, the sichos by volume, the farbrengens by year.

## Data selection
`speaker(60)`: 541 canonical recordings / 365 h (pipeline d1-13; 690 raw; all HM; 587 / 396 h before the second uploads were paired). Yiddish side 262, English side 279.

Every row falls in exactly one course (`modules/lib.ts` `courseOf`, fields only, first match wins). The two HM series ids and two HM category units are in `site.json` (home route `params.courses`).

| Course | Rule | Count |
|---|---|---|
| Tanya | `series_id` 614 | **[V]** 25 / 13.7 h (Likkutei Amarim ch. 1–10) |
| Derech Mitzvosecha | `series_id` 19341 | **[V]** 8 / 6.4 h (Minui Melech) |
| Farbrengens | `has(genre,"genre:farbrengen")` | **[V]** 40 / 32.7 h, 5780–5787 |
| Weekly shiur | `work` has `work:torah_or` or `work:likkutei_torah` | **[V]** 152 / 121.5 h; 49 parshiyos, 105 maamarim; 7 rows with no `parsha` (yom tov drushim, by `section`) |
| Second folder | `piece_sid` whose `Piece.owner` is TO or LT, or in HM unit 29149 ("שיעורים מיוחדים") | **[V]** 66 / 51.7 h; 54 with a TO/LT piece, 12 with none (incl. the Chai Elul farbrengen and a Sefer HaMaamarim shiur) |
| Likkutei Sichos | a `section` under `work:likkutei_sichos`, or in HM unit 56077 ("Trending") | 119 / 90.9 h; 112 with one volume section (100 with a sicha), 7 with none |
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
| `/likkutei-sichos/` | `site:sichos` | by volume (15 volumes), each by sicha in the volume's order; then the 7 folder rows with no volume | `section` (`Subject.level`, `short`, `ord`), `piece_sid` (`ls_sicha`), `units[].ord` |
| `/farbrengens/`, `/:year/` | `timeline` | by year → event | `genre`, `year`, `cal`, `hm_event` |
| `/sefarim/tanya/`, `/sefarim/derech-mitzvosecha/` | `course` | the two series as courses | `series_id`, `section` |
| `/more/` | `site:more` | the rest under genre / work, with why | `genre`, `work` |
| `/about/` | `prose` | what is here; **[G]** biography from the owner | none |

92 pages **[V]**, 1.8 MB. No list passes 200 rows, so nothing pages.

Dropped from the plan until the data has the field: `/weekly/years/<year>/` (needs `shiur.year`, gap 3) and per-volume pages for Likkutei Sichos (only 5 volumes have rows; gap 4).

**Which class a row is in.** 20 English rows are in two HM classes. A row goes to its primary class (`UnitRef.primary`, unified `placements.class_uid`; `modules/maamarim.ts` `homeUnit`). So uLecachtem 5716 part 1 (row 47720, also filed in the B'Chof Hei folder 63199) stays with parts 2–6 in 63202, and the 8 Boruch SheAsah Nisim 5715 rows have their own class 63398. Units 63397 and 63398 are titled by their parent category (`Unit.title_method` `speaker_parent`).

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

## Data gaps
Switched to the data (pipeline d1-13, 2026-12-14; rows of `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Weekly rows: `work`, `section`, `parsha` from the piece** (row 9, Done). The rows' `work` is filled from their piece (`fills`, `piece_work`), and some get a section or parsha from the piece's other rows. `courseOf` now puts a TO/LT row on the weekly pages only when it has a `parsha` or a `section`; the 6 that still have neither stay on `/weekly/folder/` (10 rows there now, 66 before).
2. **Second uploads** (row 10, Done). 45 are paired upstream (`hm_same_name` clusters, tier A) and drop out of the canonical selection: the home total is 541 / 365 h (587 / 396 h before). The folder page's "the data does not mark them yet" notes are gone.
3. **`shiur` field** (row 1, Done in part). `class_date.taught_year` dates 155 of 173 weekly rows (HM file names, 5782–5787); each parsha page says the years its shiurim were given (lib.ts `taughtTag`), and so does a maamar class page where any row is dated. No shiur number (TO93, LT2 …) is in the data, so there is still no course order or by-year page.
4. **Likkutei Sichos** (rows 7, 8, Done). All 112 volume rows carry `work:likkutei_sichos`; volumes have `level`, `n`, `short`; 100 rows carry a sicha (`piece_method` `ls_sicha`). `/likkutei-sichos/` lists volumes in `Subject.ord` order and each volume's sichos in the volume's order (`Piece.ord`, carried since 2026-12-14: integration-todo row 22); the sid regex (`v(\d+)`), the "not yet sorted by volume" group and the HM-order fallback are gone. Left: 11 volume rows with no sicha (listed under their volume as "Sicha not identified"); 7 rows of the folder with no volume (6 Basi LeGani 5726 parts and a 5716 maamar), in their own group.
5. **English maamarim** (row 11, Open in part). A row in two HM classes is listed under its primary class (`UnitRef.primary`); the local "class that holds most of its maamar" rule is gone (it gave the same answer, and Boruch SheAsah Nisim 5715 now has its class 63398 to itself). Still open: pieces for B'Chof Hei B'Kislev 5716, Bosi LeGani 5744 / 5745, the Rayatz 5710 classes and Basi L'gani 5726 (49 maamar rows of his have no piece); the `year:5716` on Bosi LeGani 5724 and 5744 (the site still takes the piece's year, else the latest).
6. **Small.** The Chai Elul farbrengen in unit 29149 still has no `genre` (it is on the folder page); one weekly LT shiur is still `genre:niggun`.
7. **Pieces split by shiur number** (row 11, Done): `כי תשמע` is one piece.
8. **Units titled with the speaker's name** (row 12, Done). Units 63397 and 63398 now carry their parent category's title (`title_method` `speaker_parent`: "Posach Eliyahu (5715)", "Boruch SheAsah Nisim (5715)"); the `piece_title` list in `site.json` is gone.

Farbrengens: every one carries an `occasion` (method `cal`), the same as its `cal` day, which the framework `timeline` already shows; nothing to switch.

## Acceptance
- Home total reads 541 (second uploads paired upstream); the two sides add up to it (262 + 279).
- No class appears twice on `/weekly/` or a parsha page (the folder rows stay on their own page).
- Every count opens exactly its rows.
- `find dist/mini/reb-fishel -type d -name page` is empty; `npm run check:consumable` passes.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 543 → 598 recordings, 369 → 417 h. The [V] counts above are from before. Of the 55 new rows, 22 are Likkutei Sichos and 6 farbrengens.
