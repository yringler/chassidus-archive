# Speaker review: who gets a mini-site

The owner's rule (2026-12-14, AGENTS.md "Speaker mini-sites"): every speaker with more than 300 counted hours (250 until 2026-12-21, below) is considered for a mini-site of their own, and the verdict is recorded here. Hours are `total.hours` in the data build's `speakers.json` (`dist/data/v1/speakers.json`: canonical, non-duplicate rows), read on 2026-12-14, updated after gap 10 and checked again after the d1-13 merge of the six data teams (unchanged but for Rabbi Boruch Wilhelm, 344.4 h; still 18 speakers over 250 h; duplicate pairing: [`unified/docs/pairing.md`](../../../unified/docs/pairing.md)); the Site column's counts are the sites' builds before it. "Recordings" is `total.recordings` there; a site's own selection can differ (it may add a teacher archive, zichronos.app or rows the speaker count leaves out), and the build's figure for the site is in the last column.

Verdicts: **own site** (built), **covered** (another site already is that speaker's site), **no** (not worth a site of its own; the column says where a listener finds the speaker today).

| Speaker (id) | Hours | Recordings | Verdict | Site | Why |
|---|---|---|---|---|---|
| Reb Yoel Kahn (8) | 3,382.2 | 4,678 | own site | [`reb-yoel`](reb-yoel.md) (4,787 / 3,443 h) | The deepest teacher in the archive; 289 series, organized by sefer, volume and year. The first speaker site. |
| The Rebbe (87) | 2,363.0 | 5,636 | covered | [`kol-rabbeinu`](kol-rabbeinu.md) (5,790 / 2,378 h) | His own voice by date and year: the farbrengen is the unit, so the date-based site is his site. |
| Reb Chaim Shalom Deitch (58) | 966.9 | 1,555 | own site | [`reb-chaim-shalom`](reb-chaim-shalom.md) (1,555 / 967 h; rebuilt 2026-12 on 8,318 / 4,475 h, below) | A curriculum: Tanya, the kuntresim, Siddur and maamarim, each sefer in order; no topic site shows it as one course of study. |
| Reb Zalman Gopin (40) | 728.4 | 924 | own site | [`gopin`](gopin.md) (927 / 732 h) | Long courses (Tanya, Samach-Vav, Sefer HaMaamarim) in two languages, scattered over tanya, hemshechim and maamarim. |
| Reb Yosef Yitzchok Ofen (36) | 679.2 | 709 | own site | [`ofen`](ofen.md) (711 / 681 h) | Each maamar is a multi-part course; by sefer, maamar and part, which the maamarim site only shows mixed with other teachers. |
| Reb Leibel Altein (9) | 562.7 | 764 | own site | [`reb-leibel`](reb-leibel.md) (825 / 596 h) | His kuntresim and Sefer HaMaamarim year volumes as courses; the archive page is a flat 825-row list and hemshechim holds about 20% of him. |
| Reb Moshe Eliyohu Gourarie (73) | 517.7 | 701 | own site | [`gurari`](gurari.md) (669 / 487 h from his students' archive in R2) | His students' archive, with its catalogue; the HM rows join it through the crosswalk. |
| Reb Elazar Nisan Rubin (99) | 501.2 | 1,018 | no | rambam: [`/rambam/teachers/99/`](rambam.md) | One body, the complete Yiddish Rambam, with exactly the Rambam's shape; the rambam site's Yiddish choice is him, and his teacher page has the 14 books. Nothing outside the Rambam. |
| Reb Mendel Wechter (82) | 444.2 | 820 | own site | [`wechter`](wechter.md) (820 / 444 h) | In-depth classes on Tanya, maamarim and Likkutei Sichos by sefer, chapter and part, in three languages. |
| Reb Shlomo Kaplan (59) | 417.6 | 420 | own site | [`reb-shlomo-kaplan`](reb-shlomo-kaplan.md) (420 / 418 h) | One maamar at a time over many sessions, in Yiddish and English: long, whole courses. |
| Reb Fishel Oster (60) | 364.9 | 541 | own site | [`reb-fishel`](reb-fishel.md) (587 / 396 h) | Two weekly courses (Torah Or and Likkutei Torah on the parsha) plus an English maamarim and sichos program; his second uploads are now paired (gap 10). |
| Reb Leima Wilhelm (13) | 365.8 | 378 | no | hemshechim: [`/hemshechim/ayin-beis/course/hm-13/`](hemshechim.md) | 63% of his hours are one course, Hemshech Ayin-Beis, and the hemshechim site already shows it whole and in order; the rest is too thin for a site. Not R' Baruch Wilhelm. |
| Reb Yossi Jacobson (23) | 345.2 | 437 | own site | [`jacobson`](jacobson.md) (437 / 345 h) | The English Tanya as a course reader (introduction, chapters 1–53, summations), plus a Yiddish door no other site gathers. |
| Rabbi Boruch Wilhelm (1587) | 344.4 | 716 | own site | [`baruch-wilhelm`](baruch-wilhelm.md) (715 / 344 h) | One course of study: Tanya start to finish, then Chassidus on the parsha. `speakers.json` had no English name or slug for him; now "Rabbi Boruch Wilhelm" from his files' ID3 tags (data-gaps gap 18). |
| Reb Shloime Schwartzberg (214) | 324.0 | 1,017 | no | rambam: [`/rambam/teachers/214/`](rambam.md) | The complete English Rambam, one chapter a class: the rambam site is built on that shape, and its English choice is him. Nothing outside the Rambam. |
| Reb Meilich Zwiebel (77) | 282.1 | 503 | own site | [`reb-meilich`](reb-meilich.md) (572 / 319 h) | Maamarim line by line in Yiddish. Gap 10 paired 69 of his otzer copies (37 h); 98 more are tier-B pairs (`title_part_edit`, about 59 h) that would bring him under 250 if confirmed. Built on the counted figure. |
| Reb Asher Farkash (85) | 309.4 | 531 | own site | [`farkash`](farkash.md) (531 / 309 h) | His courses: a whole year of the Rashab's maamarim, Tanya by chapter, Yiddish parsha talks. |
| Reb Zushe Alperovitz (27) | 284.5 | 275 | own site | [`reb-zushe`](reb-zushe.md) (275 / 285 h) | Thirteen whole maamar courses, line by line, and single-class maamarim; small, so a compact site. |
| *Under 250 hours, by the owner's request* | | | | | |
| Reb Michoel Seligson (98) | 198.0 | 904 | own site | [`seligson`](seligson.md) (1,314 rows / 265 h with zichronos.app) | The owner asked for it: his *Zichronos of the Rebbe* stories from zichronos.app (493 counted stories, 176 h) through the year, and his Hayom Yom classes. |

**Covered elsewhere, and what would make them easier to reach** (done 2026-12-14 by data-gaps team 1, for every speaker: the archive's speaker page links to each collection page in the registry's `speaker_pages`): the archive speaker pages of Rubin (`/speakers/99-reb-elazar-nisan-rubin`) and Schwartzberg (`/speakers/214-reb-shloime-schwartzberg`) should link straight to their `/rambam/teachers/<id>/` cycles, and Leima Wilhelm's (`/speakers/13-reb-leima-wilhelm`) to his Ayin-Beis course. If the owner overrules a "no", the proposed slugs are `reb-elazar-nisan`, `reb-shloime` and `reb-leima`.

**After the chasidut.net ingest (pipeline d1-15, 2026-12-17): pending owner review.** The 12,104 items of video.chasidut.net entered the data build (`chasidut/docs/archive-ingest.md`); hours below are `total.hours` of that build (chasidut items that are the same as an otzer or HM recording at tier A are not counted twice; stubs under 2 minutes and items titled נמחק are not counted). The verdicts in the table above are unchanged until the owner reviews these rows; the existing sites do not yet read chasidut rows (a site's own selection is in its build).

| Speaker (id) | Hours before → after | Recordings before → after | chasidut rows | Proposed verdict (pending owner review) | Why |
|---|---|---|---|---|---|
| Reb Chaim Shalom Deitch (58) | 966.9 → 4,475 | 1,555 → 8,318 | 7,607 | own site, rebuilt (built 2026-12) | His own site is the source of nearly all his recordings: Tanya, Likkutei Torah, Torah Or, the maamarim by year, halacha, Tehillim and farbrengens. The owner accepted the replan (2026-12-18); [`reb-chaim-shalom`](reb-chaim-shalom.md) is rebuilt around his programs (the Tanya cycle by year and part, sefarim, maamarim, Tehillim, halacha, farbrengens, Hayom Yom) and by year and month: 8,318 / 4,475 h, the counted total with stubs and deleted rows excluded. |
| Reb Sholom Ber Levin (74) | 2.6 → 452.0 | 5 → 829 | 829 | own site | [`reb-sholom-ber`](reb-sholom-ber.md) (833 / 454 h; built 2026-12-18) | A weekly halacha shiur on chasidut.net since 2011 (718 classes, 405 h, 30 subjects: Shabbos with the 39 melachos twice through, Yom Tov, tefila and mitzvos) plus 109 talks (47 h) as librarian of Agudas Chassidei Chabad, Genazim in English among them. No topic site covers halacha or the library; attribution is clean (813 rows name him in the description) and only 5 rows are HM copies. |
| Reb Mendel Wechter (82) | 444.2 → 825.1 | 820 → 1,609 | 836 | own site, extend (pending) | [`wechter`](wechter.md) is built on 820 rows; the chasidut rows nearly double him (Likkutei Sichos and Tanya). |
| Reb Zalman Gopin (40) | 728.4 → 1,018.3 | 924 → 1,186 | 271 | own site, extended (built 2026-12-18) | [`gopin`](gopin.md): rebuilt on 1,186 / 1,018.3 h (chasidut.net 262) to the accepted replan: a farbrengens page, the Samach-Vav gauge by course, rows with no language shown apart; his chasidut.net courses wait on passes (chasidut/TODO.md item 2). |
| Reb Yoel Kahn (8) | 3,382.2 → 3,779.4 | 4,678 → 5,171 | 539 | own site, extend (pending) | [`reb-yoel`](reb-yoel.md): 539 more rows, about 400 h. |
| Reb Shlomo Kaplan (59) | 417.6 → 542.3 | 420 → 534 | 254 | own site, extended (built 2026-12-18) | [`reb-shlomo-kaplan`](reb-shlomo-kaplan.md): 254 chasidut rows, most of them his HM recordings again (68 confirmed by audio); built on 467 / 472.9 h (HM 420, chasidut.net 47), with a farbrengens page. |
| Reb Shalom Charitonov (25) | about 219 → 256.7 | about 360 → 397 | 52 | no, for now (judged 2026-12-18) | The margin over 250 h is duplicates and a misattribution: 73 of his 99 otzer files are probably his HM items again (HM-credited, a unique candidate, 61 exactly 3 s shorter, still tier B: 35.3 h), and HM 48310–48319 (זאת חוקת, 6.4 h) are Reb Shlomo Kaplan's 5784 course (file names `reb_shlomo_kaplan_5784_mr494`). Corrected he is about 206–215 h. The archive page already shows his maamar courses, sichos, parsha thoughts and farbrengens. Revisit if the corrected data puts him back over 250 h. |
| Reb Manis Friedman (64) | about 237 → 254.2 | about 878 → 887 | 9 | covered (judged 2026-12-18) | 68% of his hours are two complete English Daily Tanya cycles (743 rows, 174 h), which [`yomi`](yomi.md) shows by day and [`tanya`](tanya.md) by chapter; his 54 parsha talks are the [`parsha`](parsha.md) site's English shelf and his Likkutei Amarim course is on `tanya` and `english`. Only about 10 farbrengens (about 19 h) are gathered nowhere, too thin for a site. |

"Before" is the d1-14 figure in the table above, or for the three speakers new to this list the same build's count without chasidut rows (about). Other speakers already over 250 h gained under 75 h each (Leima Wilhelm 365.8 → 428.5, Alperovitz 284.5 → 354.1, Ofen 679.2 → 732.9, Farkash 309.4 → 337.4, Altein, Gourarie, Zwiebel and the rest less) and keep their verdicts.

**2026-12-18, data fixes after the Charitonov review.** HM-credited otzer copies at otzer's −3 s offset are now paired at tier A (`hm_credit_offset`, 228 files) and HM 48310–48319 are Reb Shlomo Kaplan's ([../../../unified/docs/pairing.md](../../../unified/docs/pairing.md), [../../../unified/docs/speakers.md](../../../unified/docs/speakers.md)). Reb Shalom Charitonov is now **219.9 h** (319 recordings; was 256.7 h): under 250 h. Reb Shlomo Kaplan 548.7 h (+6.4), Reb Yoel Kahn 3,743.1 h (−36.3), Reb Leibel Altein 562.1 h (−17.4). No other speaker crosses 250 h in either direction.

**Revisit** when the counts change: a speaker who crosses 250 hours after a data update gets a row here. The data gaps the twelve new sites found are collected in [../integration-todo.md](../integration-todo.md#data-gaps-from-the-speaker-mini-sites).

**2026-12-17, mr494 reverted.** The owner reverted HM 48310–48319 to Reb Shalom Charitonov ([../../../unified/docs/speakers.md](../../../unified/docs/speakers.md)): about 226 h, still under 250, so the "no" verdict stands. Reb Shlomo Kaplan is about 542 h.

**After the @chassidus YouTube ingest (pipeline d1-16, 2026-12-21).** The channel's 12,792 videos entered the data build ([../../../ytchassidus/docs/archive-ingest.md](../../../ytchassidus/docs/archive-ingest.md)); 9,517 of them (7,517.8 h) are new recordings, the rest copies the audio pass found. The six speakers below now pass 250 h (`total.hours`, before → after the channel). Owner, 2026-12-21: the channel becomes a default mini-site source; Paltiel, Klyne and Noson Gurary get their own sites; the line rises to 300 h (next section).

| Speaker (id) | Hours before → after | ytchassidus rows | Proposed verdict |
|---|---|---:|---|
| Reb Yossi Paltiel (42) | 22.4 → 636.8 | 736 | own site (owner, 2026-12-21), `paltiel`, being built: almost all from the channel (sichos, farbrengens, maamarim courses) |
| Reb Yosef Klyne (66) | 56.0 → 355.9 | 186 | own site (owner, 2026-12-21), `klyne`, being built |
| Reb Shalom Charitonov (25) | 226.3 → 287.3 | 124 | under 300 h: not considered (his duplicate correction above still applies) |
| Reb Noson Gurary (47) | 207.2 → 262.8 | 125 | own site by the owner's request (2026-12-21), under 300 h, `reb-noson`, being built (not Reb Moshe Eliyohu Gourarie, `gurari`) |
| Reb Shabtai Slavaticki (45) | 71.9 → 255.9 | 328 | under 300 h: not considered |
| Reb Yechezkel Sofer (28) | 85.9 → 252.9 | 255 | under 300 h: not considered |

The largest gains among speakers already over 250 h: R' Chaim Shalom Deitsch +365 h, Jacobson +335, Farkash +328, Wechter +259, Reb Yoel Kahn +251, Gopin +213, Kaplan +165, Wilhelm +130 and Altein +108. Since 2026-12-21 the channel is a default mini-site source ([ytchassidus-default.md](ytchassidus-default.md)): reb-chaim-shalom and reb-yoel show these rows; the jacobson, farkash, wechter, gopin, reb-shlomo-kaplan and reb-leibel sites leave them out (pinned, each with a `sources_note`) until a replan or the missing language.

**2026-12-21: the line is 300 hours** (owner: "change it to 300, with the exceptions"). Counted hours on the d1-16 build (hm, otzer, chasidut, ytchassidus):

- Sites already built stay. Every speaker site's speaker is over 300 h except the owner's exceptions: Rabbi Baras (102.1 h), Reb Michoel Seligson (209.8 h) and Reb Noson Gurary (262.8 h). Reb Meilich Zwiebel is just over, at 305.5 h.
- Over 300 h with no site of their own, verdicts unchanged: the Rebbe (2,363 h, covered by `kol-rabbeinu`), Reb Leima Wilhelm (558.3 h, `hemshechim`), Reb Elazar Nisan Rubin (501.6 h, `rambam`), Reb Shloime Schwartzberg (324.3 h, `rambam`), Reb Manis Friedman (324.2 h, covered).
- Between 250 and 300 h, no longer considered: Charitonov 287.3, Slavaticki 255.9, Sofer 252.9.

**After the copied Google Drives (pipeline d1-20, 2026-12-25).** 3,452 files of six Drives entered the data build ([drives-default.md](drives-default.md)). Counted hours; the new verdicts are pending owner review.

| Speaker (id) | Hours before → after | Proposed verdict |
|---|---|---|
| Rabbi Naftali Erlanger (10005) | 61.2 → 318.7 | newly over 300 h. No site for now: 259 of his 311 recordings are Tanya, from Mayonei Yisroel, and the `tanya` site shows them by chapter beside the other teachers |
| Reb Meilich Zwiebel (77) | 299.7 → 300.4 | has a site (`reb-meilich`) |
| Rabbi Nochum Greenwald (10033) | 10.9 → 277.9 | under 300 h: not considered |
| Reb Yakov Moshe Wallberg (44) | 254.1 → 299.5 | under 300 h, by half an hour: he crosses with the next recording |

The largest gains among speakers with a site: Gopin +1,169 h, Alperovitz +804, Kaplan +183, Klyne +173 and R' Chaim Shalom Deitsch +110. Reb Leima Wilhelm (no site; `hemshechim`) gains 210 h, nearly all Hemshech Ayin-Beis.

**After the copied YouTube channels (2026-12-26).** The videos of Rabbi Dalfin's, Heichal Menachem Monsey's and Mayonei Yisroel's channels entered the data build. Counted hours on 2026-12-27.

| Speaker (id) | Hours | Verdict |
|---|---|---|
| Rabbi Chaim Dalfin (10052) | 678.6 (about 6 before his channel) | newly over 300 h. Own site, approved by the owner (2026-12-27), data first: [`dalfin`](dalfin.md). Built 2026-12-27, to be shown to the owner before it goes live. Why: 70% of his channel's hours are one daily class through whole texts, which no page showed, and 769 of his 1,503 recordings were on no mini-site |
| Rabbi Naftali Erlanger (10005) | 319.9 | as above: no site proposed, pending owner review |
| Reb Yakov Moshe Wallberg (44) | 299.8 | under 300 h: not considered |
