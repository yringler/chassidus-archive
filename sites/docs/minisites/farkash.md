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
| Parsha and yom tov (Yiddish talks) | `src` otzer, no `work` | **[V]** 67 rows, 32 h (66 Yiddish, 1 Hebrew): 57 with a `parsha`, 10 with a `cal` day only; the 66 Yiddish talks are series 1045602 (`otzer_subject`), the Hebrew Purim shiur (1005617) is in none; 54 carry `class_date.taught_year` (5783 10, 5784 44) |
| Weekly shiur | `series_id` 391490085 (unified `hm_shelf` series `שיעורים מיוחדים / ר' אשר פרקש`: HM category 29149 × speaker 85) | **[V]** 57 rows, 20 h; 13 carry `class_date.taught_year` (5785 5, 5786 8) |
| Farbrengens | `genre:farbrengen` | **[V]** 22 rows, 14 h: three events (`hm_event`): י' שבט תשע"ב (15), י"א ניסן תשע"ב (3), ח"י אלול תשע"ה (4) |

The five doors are disjoint and cover all 531 rows.

## Pages and navigation
| Route | Module | Content | Fields | Pages |
|---|---|---|---|---|
| `/farkash/` | `site:home` | hero with his archive total; **Start here**: (1) this week's parsha (`/farkash/today`), (2) Tanya from chapter 1 with progress over series 1007287, (3) the whole year 5679 with progress over its 75 rows; five doors with counts | `series_id`, the doors' `where` | 1 |
| `/farkash/maamarim/` | `site:years` | a מפתח of years by Rebbe (the rows' `rebbe`, one per row; see gap 10): year numeral, "N of M maamarim", "+ N other classes", classes and hours; Melukat by volume | `section`, `rebbe`, `year`, `piece_sid`; M = `pieces.json` maamarim whose subject's `parent` is the year section (unified pieces `section`) | 1 |
| `/farkash/maamarim/<year>/`, `/melukat/` | `site:book` | the year by chumash, then "Yom tov and special days" (from Tishrei on); maamarim on the same parsha or day in the order of the year's maamarim (the piece subject's `ord`); a one-part maamar is a playable row titled by its ד"ה, a longer one a line with its part count to its page; "+N" to the `maamarim` collection; rows with no `piece_sid` last under their own heading; Melukat by volume; local progress; prev / next year | `parsha` (chumash = parent subject, `ord`), `cal` (a named day's month from its parent subject), `piece_sid`, piece `ord` / `ord_method`, `pieces.json` `label_he`, `speakers` | 9 |
| `/farkash/maamarim/<year>/<piece>/` | `site:maamar` | a maamar in two or more classes: parts in class order with `part_no`, "read the maamar" (`ext_url`), "+N other teachers", prev / next | `units[].ord`, `part_no`, `ext_url` | 26 |
| `/farkash/tanya/` | `site:tanya` | reb-yoel's toc (only his chapters), then the Kuntres classes in a closed group | `section`, `work` | 1 |
| `/farkash/tanya/likkutei-amarim/<n>/`, `/igeres-hateshuva/<n>/` | `site:section` | a chapter's classes in order (ch. 42: 18 parts); link to the chapter in `tanya` | `section`, `units[].ord` | 22 |
| `/farkash/maamarim/rebbe/` | `site:rebbe` | the Rebbe's maamarim by the year said: 130 in 23 years, a heading per maamar | `year`, `piece_sid`, `series_id` | 1 |
| `/farkash/hayom-yom/` | `site:hayomyom` | 133 daily classes by month and day | `work`, `cal`, `class_date` | 1 |
| `/farkash/parsha/` | `site:talks` | the 267 talks and classes (67 before the channel) by chumash, then yamim tovim, on two pages; titles large; each row tagged with its parsha or day and, where the data states it, the year it was given (54 of 67, said on the page); a line per chumash linking each parsha's page; "this week" button | `parsha`, `cal`, `class_date.taught_year` | 1 |
| `/farkash/parsha/<parsha>/` | `today` (by parsha) | the parsha's maamarim and its talk; `/farkash/today` redirects to the coming Shabbos's parsha (next one with a page) | `parsha` | 49 |
| `/farkash/weekly/` | `site:weekly` | the 57 weekly classes of series 391490085 in the series' order, in ranges of 20, the year on the 13 rows that state it, with a note saying why they are not split by week | `series_id`, `Series.r`, `class_date.taught_year` | 1 |
| `/farkash/farbrengens/` | `site:farbrengens` | the three events, one group each, in the order they were held, parts in order | `hm_event` (else `occasion`), `class_date.recorded_date`, `units[].ord` | 1 |
| `/farkash/about/` | `prose` | **[G]** draft, for owner review | – | 1 |

112 pages **[V]**. The longest list is 75 rows (5679); nothing is paged.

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
Fix upstream (`unified/`, `otzer/`, `chassidus/`), with a `*_method` field and a doc; the site reads the fields once they exist. Switched to the new fields on 2026-12-14 (pipeline d1-13; `../integration-todo.md` "Data gaps from the speaker mini-sites"):

1. **Weekly shiur: series and some dates, still no parsha.** Switched: the door and `/weekly/` select series 391490085 (`series_method` `hm_shelf`) and play it in the series' order (`Series.r`, `order_method` `class_part`); the 13 rows with a stated year (`class_date.taught_year`, methods `filename_year` / `filename_date`: 5785 5, 5786 8) show it. **Open:** 56 of the 57 have no `parsha` and most titles name none, so `/weekly/` is still one list in ranges of 20. The other 44 have only a `ceiling` (HM file times 2024–2026), which is never shown as a date.
2. **Series for the Yiddish talks and the weekly shiur: done.** Weekly: series 391490085 (above). Talks: series 1045602 (`otzer_subject`, `פרשה ומועדים (אידיש)`) holds the 66 Yiddish talks; `/parsha/` keeps its rule (otzer, no `work`) because the 67th row, a Hebrew Purim shiur (1005617), is in no series and the five doors must cover every row.
3. **Order of maamarim within a year: done in part.** The year page's groups still come from `parsha` / `cal`; within a parsha or day, maamarim follow the piece subject's `ord` (unified pieces `ord`, `ord_method` `occasion`), not upload order (5679: three pairs changed places). Unified orders pieces it cannot place by label (`ord_method` `label`, e.g. 5670 אחת שאלתי on Shabbos Shuva), so `ord` is not used as the main order.
4. **"M" in "N of M maamarim": done.** M counts the `pieces.json` maamarim whose subject hangs under the year's section (unified pieces `section`, carried as the subject `parent`): 5643 3, 5670 10, 5671 5, 5679 56, 5680 5, 5714 2, 5718 3, 5720 2. For the Rebbe's years that is small, because most of his maamarim are filed under Melukat volumes or Toras Menachem; the legend says so.
5. **Pieces that merged two maamarim: done upstream.** 5679 החודש / זכור are four pieces (`החודש_פרשת_בא`, `החודש`, `זכור`, `זכור_ה_מה`); 5679 now lists 55 maamarim. No site change.
6. **Rows with no `piece_sid` in a year. Open** (upstream: maamar rows with no ד"ה and no piece). 5679: 6 ("המשך תשרי" parts 1–4, "רשימת דברים… י"ט כסלו", "ענין נשך ומרבית"); 5670: 3 ("ביאור ענין דעת מהמשך עת"ר"). Shown under "Also in this year".
7. **Part numbers: done upstream** (`part_no_method` `otzer_title_chelek`, the class order in `units[].ord`); the maamar pages already read both. `piece:rebbe:5720:באתי_לגני`'s השלמות row is `class_kind` `supplement`.
8. **Named days and their month: done.** A named day takes its month from its parent subject (`vocab/calendar.json` `month`: Shabbos Shuva, Aseres Yemei Teshuva in Tishrei; Shekalim, Zachor, Parah, HaChodesh in Adar; Pesach's first days in Nisan; Shabbos Chazon in Av). The data gives the month, not the day, so the day within it is the luach's where the luach names one, else after the month's dated days by `ord`. **Open:** `cal:bein_hametzarim` has no month (it spans two); it still takes the first luach day that names it.
9. **Recording dates and spoken language: done in part.** `class_date` states a year on 54 of 67 talks (shown), 13 of 57 weekly classes (shown) and the day of all 22 farbrengen rows (their order). The courses (Sefer HaMaamarim, Tanya; 385 rows) have only an upload `ceiling` (otzer 2014–2020), so there is still no "by year taught" view. `spoken_lang` is set on 452 rows (`otzer_lang` 442, `otzer_match` 10); the 79 other HM rows are null, and the row chip still shows `l`.
10. **A year's Rebbe: done.** The 5680 rows that named the Rashab and the Rayatz carry the Rayatz alone (`rebbe_method` `piece_owner`, 4 rows); the site takes the rows' `rebbe` and fails the build if a book's rows name two.
11. **Piece English labels. Open** (`label_en` on farkash's pieces: no English source); English chrome shows the Hebrew ד"ה.
12. **HM 20178's stray section: done upstream** (integration row 24). 20178 ("שיעור שבועי על הפרשה", series 391490085) is the same file as Reb Berel Korf's 20179 (`מאמרים לעיונא`), and the duplicate-cluster fill had copied 20179's `sec:sefer_hamaamarim:rayatz:5687` to it with no `work`. The fill no longer copies from another speaker's copy with another title, so 20178 carries no section; it stays in `/weekly/` with its series. The site had no workaround.

## Acceptance
- Selection 531 rows / 309.4 h **[V]**.
- `/maamarim/5679/` lists 53 maamarim (41 rows, 12 lines to parts pages) and 6 unpieced rows; the 75 on `/maamarim/` links to exactly those rows **[V]**.
- Tanya ch. 42 lists 18 parts in order **[V]**.
- `/parsha/` holds all 67 talks: 57 under a chumash, 10 under yom tov **[V]**.
- No list over 2 pages; `check:consumable`, `check:pages`, `check:links`, `check:mini` pass **[V]**.

## Open
- About text: **[G]** draft from the data only; a biography from the owner.
- `/farkash/today` follows the framework rule: in a week whose parsha has no page (no talk and no maamar on it), it goes to the next parsha that has one.

## The @chassidus channel (2026-12-21)

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22. The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built 2026-12-22)

**Built**, on data build `ecb833bca9a7d81a`. Owner's answer to Q1 (2026-12-22): his daily Hayom Yom classes are listed by date on his own site, behind their own door.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 554 / 341 | 1,182 / 669 |
| Pages / files | 113 / 154 | 138 / 199 |

The doors came out at the plan's counts, and add up to 1,182 (`modules/doors.ts`, first match wins):

| Door | Recordings |
|---|---:|
| Sefer HaMaamarim 200, and Melukat 102 | 302 |
| The Rebbe's maamarim by year (`/maamarim/rebbe/`) | 130 |
| Tanya and Kuntres Inyana | 188 |
| Parsha and yom tov | 267 |
| Weekly shiur | 57 |
| Hayom Yom | 133 |
| Farbrengens | 48 |
| More | 57 |

- **Nothing is dropped for want of a section**: the ten classes on the hemshech of 5659 are on `/maamarim/` under "Also here: the year is not given", the Melukat maamar with no volume (y-5wj) under "Volume not given", and Tanya's title page (y-7uo) under the chapters.
- **Farbrengens** in parts are groups (10), the nine in one recording one list, in the order of the year.
- **Parsha** runs to two pages (178 on the chumashim; 89 on the yamim tovim or with no parsha or day), and page 1 lists the groups of both.
- **When G1–G5 are filled, a rebuild is enough**: 5659 gets its line among the years, the 23 talks with no parsha or day move to their weeks (G3), and a maamar with a `piece_sid` gets its ד"ה and its link to the Maamarim site. `course` is not read here.
- **Data gaps found.** Zachor 5680 (six classes in two playlists, y-8xdec934 and chasidut.net's) has no `work`, so it is under More and not under 5680. (Not a gap: 25 of his Hayom Yom classes of 5783, a regular year, are on Adar I. He taught the Adar I pages of the book then.)

**The plan as written**, measured before the build:

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: medium extend.** Unpin, two new doors, one door widened. **Needs Q1** (only for his 133 Hayom Yom classes).

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 554 / 341 | 1,182 / 669 | 628 / 328 |
| Language | he 393, yi 161 | he 684, yi 492, en 3, none 3 | yi 331, he 291, en 3, none 3 |
| Pages / files | 113 / 154 | unpinned 132 / 192, planned about 155 / 215 | |

New rows by genre: maamar 231 (171 h), no genre 229 (111 h), daily 133 (8 h), farbrengen 17 (31 h), story 12, sicha 6. Class years mostly 5780–5787, the most in 5783 (250). By playlist: weekly parsha 181, Hayom Yom 133, maamarim for the parshiyos and the year 71, then about 50 small playlists, most of one maamar each.

**What happens if it is only unpinned.** The build fails: `/more/` is 898 KB (limit 450). It takes 511 of the new rows, among them 178 weekly parsha talks, the same kind of class as the site's own Yiddish talks. 12 rows reach no page, all with no `section`: ten classes on a maamar of 5659, one Melukat maamar (y-5wj) and Tanya's title page (y-7uo). `/farbrengens/` fails R5 (29 groups, nearly all of one row).

**What changes.** The site stays a catalogue of courses on the same axes. After the change (first match wins):

| Door | Rows / h | Change |
|---|---:|---|
| Sefer HaMaamarim (Rashab, Rayatz, the Rebbe, by year) | 200 / 154 | rows with no section are listed under "Also here" instead of dropped |
| Melukat | 102 / 76 | grows, by volume; a "Volume not given" group |
| **The Rebbe's maamarim by the year said** (new `/maamarim/rebbe/`) | 130 / 96 | a group per year (23 years), a sub-heading per maamar (`piece_sid`, else the playlist): the shape of paltiel's `/maamarim/` |
| Tanya and Kuntres Inyana | 188 / 90 | the title page is listed before chapter 1 |
| Parsha and yom tov | 267 / 125 | widened from "otzer, no work" to also take channel rows with no work and not a maamar, whose playlist is `recurring` or `occasion` (`Series.shape`) |
| Weekly shiur | 57 / 20 | none |
| Farbrengens | 48 / 66 | one list in calendar order when most are one recording (reb-chaim-shalom's rule) |
| **Hayom Yom** (new `/hayom-yom/`) | 133 / 8 | one page by month and day, or a link to yomi (Q1) |
| More | 57 / 34 | by playlist: the Hadran of 5749, a history course, maamarim with no year |

**Fields:** `work`, `section`, `year`, `rebbe`, `piece_sid`, `parsha`, `cal`, `event`, `Series.shape`, `series_id`, `class_date.taught_year`.

**Data gaps:** G1 (244 of his rows on a sefer or a maamar have no `course`), G2 (the maamar of 5659 has no section or year), G3 (weekly talks with no parsha: they sit under "Parsha not given"), G5 (72 of the 130 maamar rows by year have no `piece_sid`, so they group by playlist).

**Acceptance:** 1,182 rows, all on a page; the nine doors count as above and add up to 1,182; no page over 450 KB; `/more/` under 60 rows; no failure in `mini/farkash`.

**Effort:** medium, about 35 minutes of agent time.

## The channel's courses (2026-12-22)

Data build `e4fa01167fe5ab9f`: 244 of his 650 channel rows now have a `course`.

- **`/maamarim/rebbe/`**: in a playlist of many maamarim, classes that are one course are a maamar with its own heading, in the order of their parts. 12 maamarim came out of "Single classes" this way, most of them from 5711 to 5713 (29 headings, from 17). A playlist that is one maamar stays whole, even where the data splits it into two courses (באתי לגני 5722: three of its rows have no `piece_sid`).
- **`/more/`**: two courses in no playlist (שיעורים בדברי ימי ישראל, and parts of a farbrengen of 15 Elul, 3 each) have groups of their own.
- Tanya, Sefer HaMaamarim and Melukat already group by chapter and by maamar, so `course` adds nothing there.

1,204 recordings / 683 h, 139 pages, 201 files: the same rows, pages and files as before the change. **Data gap:** y-2ow and y-3x0 (and y-2ox, y-3x1) look like one maamar uploaded twice.
