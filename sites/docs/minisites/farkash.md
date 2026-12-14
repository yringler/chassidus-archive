# farkash — Reb Asher Farkash

Spec for the mini-site at `/farkash/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Source: the archive's speaker 85 (`speakers.json`: `Reb Asher Farkash`, `ר' אשר פרקש`), from Otzer HaChassidus and Heichal Menachem. Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours).

## Audience
People who learn a maamar or a chapter of Tanya with a teacher, from the beginning, in Hebrew; and Yiddish speakers who want a short talk on the week's parsha. Most come for one course and stay with it for weeks.

## Purpose
His own site, in the family of `reb-yoel`, `gurari`, `baras` and `seligson`. The archive's speaker page shows four otzer series and 156 loose rows; the topic sites (`maamarim`, `tanya`, `parsha`) cut his work into single maamarim, chapters and weeks. Neither shows that he taught **courses**: a whole year of the Rashab's maamarim (5679, תרע"ט: all 53 maamarim the archive catalogues for that year), 5671 complete (5 of 5), half of 5670, a Hebrew Tanya course, and a Yiddish talk for each parsha. The site is the course catalogue: course → year → maamar → part; Tanya → chapter → part; Yiddish → parsha or yom tov.

## Data selection
`select: {"speaker": 85}` (canonical rows). Every field read is listed under "Pages"; nothing is parsed from titles.

| Slice | Field | Count |
|---|---|---|
| Selection | `speaker_id` | **[V]** 531 recordings, 309.4 h; otzer 442 (he 376, yi 66), HM 89 (yi) |
| Sefer HaMaamarim | `work` `work:sefer_hamaamarim*` | **[V]** 209 rows, 160 h; of them Melukat 34 |
| — by book | `section` | **[V]** Rashab 5643 10, 5670 38, 5671 40, 5679 75; Rayatz 5680 5; the Rebbe 5714 1, 5718 1, 5720 6; Melukat v1 11, v2 12, v5 11 (one row is in both 5720 and Melukat v1) |
| — maamarim | `piece_sid` | **[V]** 5679: 53 pieces (41 in one class, 10 in two, 2 in four) + 6 rows with none; 5670: 5 pieces + 3 rows with none |
| Tanya | `work` `work:tanya*`, `work:kuntresim*` | **[V]** 176 rows, 83 h: Likkutei Amarim 164 (21 sections: title page, הקדמת המלקט, 1, 3–6, 28–43), Igeres HaTeshuva ch. 7: 9, Kuntres Inyana shel Toras HaChassidus 3 (no section) |
| Parsha and yom tov (Yiddish talks) | `src` otzer, no `work` | **[V]** 67 rows, 32 h (66 Yiddish, 1 Hebrew): 57 with a `parsha`, 10 with a `cal` day only |
| Weekly shiur | `src` hm, no `work`, not farbrengen | **[V]** 57 rows, 20 h, all in HM category 29149 ("שיעורים מיוחדים", shared with other speakers) |
| Farbrengens | `genre:farbrengen` | **[V]** 22 rows, 14 h: three events (`hm_event`): י' שבט תשע"ב (15), י"א ניסן תשע"ב (3), ח"י אלול תשע"ה (4) |

The five doors are disjoint and cover all 531 rows.

## Pages and navigation
| Route | Module | Content | Fields | Pages |
|---|---|---|---|---|
| `/farkash/` | `site:home` | hero with his archive total; **Start here**: (1) this week's parsha (`/farkash/today`), (2) Tanya from chapter 1 with progress over series 1007287, (3) the whole year 5679 with progress over its 75 rows; five doors with counts | `series_id`, the doors' `where` | 1 |
| `/farkash/maamarim/` | `site:years` | a מפתח of years by Rebbe (the `rebbe` every row of the year carries; see gap 10): year numeral, "N of M maamarim", "+ N other classes", classes and hours; Melukat by volume | `section`, `rebbe`, `year`, `piece_sid`; M from `pieces.json` (`kind` maamar, same `year`, `owner` Sefer HaMaamarim or the Rebbe) | 1 |
| `/farkash/maamarim/<year>/`, `/melukat/` | `site:book` | the year by chumash, then "Yom tov and special days" (from Tishrei on); a one-part maamar is a playable row titled by its ד"ה, a longer one a line with its part count to its page; "+N" to the `maamarim` collection; rows with no `piece_sid` last under their own heading; Melukat by volume; local progress; prev / next year | `parsha` (chumash = parent subject, `ord`), `cal` (named days placed by the luach), `piece_sid`, `pieces.json` `label_he`, `speakers` | 9 |
| `/farkash/maamarim/<year>/<piece>/` | `site:maamar` | a maamar in two or more classes: parts in class order with `part_no`, "read the maamar" (`ext_url`), "+N other teachers", prev / next | `units[].ord`, `part_no`, `ext_url` | 26 |
| `/farkash/tanya/` | `site:tanya` | reb-yoel's toc (only his chapters), then the Kuntres classes in a closed group | `section`, `work` | 1 |
| `/farkash/tanya/likkutei-amarim/<n>/`, `/igeres-hateshuva/<n>/` | `site:section` | a chapter's classes in order (ch. 42: 18 parts); link to the chapter in `tanya` | `section`, `units[].ord` | 22 |
| `/farkash/parsha/` | `site:talks` | the 67 talks by chumash, then yamim tovim; titles large; a line per chumash linking each parsha's page; "this week" button | `parsha`, `cal` | 1 |
| `/farkash/parsha/<parsha>/` | `today` (by parsha) | the parsha's maamarim and its talk; `/farkash/today` redirects to the coming Shabbos's parsha (next one with a page) | `parsha` | 49 |
| `/farkash/weekly/` | `site:weekly` | the 57 weekly classes in HM's order, in ranges of 20, with a note saying why they are not split by week | `units[].ord` | 1 |
| `/farkash/farbrengens/` | `site:farbrengens` | the three events, one group each, parts in order | `hm_event`, `year`, `cal`, `units[].ord` | 1 |
| `/farkash/about/` | `prose` | **[G]** draft, for owner review | – | 1 |

114 pages **[V]**. The longest list is 75 rows (5679); nothing is paged.

## Distinctive features
- **Start here.** Three ways in, each one click: a single class this week, a course from the top, a whole year; the last two show "N / M heard" from local progress.
- **A year as a course.** 5679 reads in the order of the year; a maamar of one class plays where it is listed.
- **Each parsha in one place.** `/parsha/<parsha>/` puts his Yiddish talk next to the Rashab's maamar on the same parsha; `/farkash/today` lands on this week's.
- **Out to the sister sites.** "+N" on a maamar opens every teacher's classes on it in `maamarim`; a Tanya chapter links to the same chapter in `tanya`.

## Visual theme: a sefer's table of contents
Hebrew-first. The home and year pages read like the מפתח of a Sefer HaMaamarim: the year as a large serif numeral on the right, the ד"ה in a heavy serif, a dotted leader, classes and hours on the left. Parchment ground, a plum-ink header band with a thin double rule (a leather binding), one gold accent for the playing row. Distinct from reb-yoel (black and red notice board), gurari (green chalkboard), baras (orange dictaphone) and seligson (ink-blue evening notebook).

- **Web Awesome:** `default / default / purple / light`; `brand_key` `#4a2545`; `dir_default` rtl; `ui_langs` en, he; group `voices`.
- **Fonts:** Frank Ruhl Libre (headings, numerals), Assistant (body).
- **Tokens:** `--fk-ink #4a2545` (header, buttons, numerals; `#e0b9d8` dark), `--fk-wax #8a5d00` gold for the playing row (`#e2b04c` dark), `--fk-leader #b3a481` (dotted leaders, double rules); paper `#f5efe1`, raised `#fbf7ee`, lowered `#ece3cf`, border `#cdbf9f`, text `#2a1a28`, quiet `#67566a`, link `#5a2d55`; dark surfaces `#1a1419 / #241b23 / #120d11`. Full CSS: `minisites/sites/farkash/theme.css`.

## Data gaps
Fix upstream (`unified/`, `otzer/`, `chassidus/`), with a `*_method` field and a doc; the site will read the fields when they exist.

1. **Weekly shiur: no parsha, no date, no series.** The 57 HM rows (category 29149) have `parsha` empty on all 57, `cal` on 6, `year`, `part_no` and `series_id` null on all. Most titles are only "שיעור שבועי על הפרשה" or "…בענינא דיומא", so even a title rule would not place them. Needed: a `parsha` (or a date) per row from a source that has it (HM upload order or file metadata, later transcripts). Until then `/weekly/` is one list in HM's order.
2. **No series for the Yiddish talks or the weekly shiur.** All 156 non-work rows have `series_id` null. Mint two series: otzer term 760 (`ids.otzer_term_ids`, 66 of the 67 talks carry it), and HM category 29149 × author 85 (57 rows).
3. **Order of maamarim within a year.** `pieces.json` has no position in the sefer and no `section`; the year page sorts by `parsha` / `cal`, which is close. Needed: a piece `ord` (or page) and its `section` sid in unified `pieces/`. Every pieced row of 5670, 5671 and 5679 has a `parsha` or a `cal`; the 10 rows of 5643 (one maamar, האומנם ישב) and the 3 unpieced rows of 5670 (ביאור ענין דעת) have neither (5643's maamar is listed under "Not tied to a date", the 5670 rows under "Also in this year").
4. **"M" in "N of M maamarim" is approximate.** It counts maamar pieces with the same `year` whose `owner` is `work:sefer_hamaamarim` or the year's Rebbe, because a piece has no `section` field (gap 3).
5. **Pieces that merge two maamarim.** `piece:rashab:5679:החודש` holds two different maamarim (פרשת בא, ordinal 33871, and פרשת החודש, 33907), and `piece:rashab:5679:זכור` likewise (Purim / פרשת זכור, 33904, and דברים "זכור ה' מה היה לנו", 33953); both rows of each are `part_no` 1. The year page shows them as one maamar in two parts. Needed: distinct piece sids (the label plus parsha or cal).
6. **Rows with no `piece_sid` in a year.** 5679: 6 ("המשך תשרי" parts 1–4, "רשימת דברים… י"ט כסלו", "ענין נשך ומרבית"); 5670: 3 ("ביאור ענין דעת מהמשך עת"ר"). They need pieces, or a piece kind for a hemshech, reshima or biur. Shown under "Also in this year".
7. **Part numbers.** 5671 ולקחתם לכם: `part_no` runs …9, 11–15, 10 in class order (ordinal 30601 is part 10 but last). `piece:rebbe:5720:באתי_לגני` has two rows with `part_no` 1; one of them (34343, "תש"כ ותש"מ – השלמות") is also filed in Melukat v1.
8. **Named days have no month.** `cal:shabbos_shuva`, `cal:parshas_shekalim`, `cal:bein_hametzarim` and the other named days have no parent month in the subjects; the site places them by the first luach day that names them (`DayCopy.named`).
9. **No recording dates** on the otzer courses (only the upload date in `otzer/data`, which the data build does not carry), so there is no "by year taught" view. `spoken_lang` is null on all 531 rows; the rows' language is the source label `l`.

10. **A year's Rebbe.** 4 of the 5 rows of 5680 (`sec:sefer_hamaamarim:rayatz:5680`) carry `rebbe` `[rashab, rayatz]` with the Rashab first, so `rebbe[0]` would file the Rayatz's year under the Rashab. The site takes the Rebbe every row of a book shares. Needed: a `rebbe` on the section subject (its parent `sec:sefer_hamaamarim:rayatz` names it, but only by sid), or the rows' `rebbe` without the Rashab where the maamar is the Rayatz's.

## Acceptance
- Selection 531 rows / 309.4 h **[V]**.
- `/maamarim/5679/` lists 53 maamarim (41 rows, 12 lines to parts pages) and 6 unpieced rows; the 75 on `/maamarim/` links to exactly those rows **[V]**.
- Tanya ch. 42 lists 18 parts in order **[V]**.
- `/parsha/` holds all 67 talks: 57 under a chumash, 10 under yom tov **[V]**.
- No list over 2 pages; `check:consumable`, `check:pages`, `check:links`, `check:mini` pass **[V]**.

## Open
- About text: **[G]** draft from the data only; a biography from the owner.
- `/farkash/today` follows the framework rule: in a week whose parsha has no page (no talk and no maamar on it), it goes to the next parsha that has one.
