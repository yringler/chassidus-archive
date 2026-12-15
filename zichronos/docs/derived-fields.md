# Fields derived from text

zichronos.app gives structure for ids, numbers, durations, audio, parts (`topics`, `parts`, `in`/`at`) and copies (`same`), and those are copied as they are. It does **not** give, as fields: the place in the year of most recordings, the calendar place or kind of a subject, or the years and part counts named in titles and index labels. Those exist only as text, so they are derived here, in one place: [`../scripts/rules.py`](../scripts/rules.py), tested by [`../scripts/test_rules.py`](../scripts/test_rules.py) (`python3 -I zichronos/scripts/test_rules.py`), and applied by `scripts/build.py`. Every derived column has a `*_method` column saying so. Counts below are from the capture of 2026-12-14 (`data/summary.json`).

## 1. A recording's month and day of the Hebrew year (`year_month_key`, `year_day`, `year_day_order`; `year_method`)

**Why derived.** Only 2 of 916 recordings carry the source fields `month`/`day`. The site's "Through the year" pages, home-page "Trending"/"Coming up" and month pages are built by app.js from the **titles**, with its functions `monthOf` and `dayOf`. Recording that arrangement as data lets other sites show the same months without parsing titles.

**Rule** (`rules.month_of`, `rules.day_of`, `rules.year_place`): a line-by-line port of app.js.

- Month: the source `month` if set (`year_method` = `source`); else, of twelve month patterns, the one that matches **earliest** in the title (`derived_title_site_rule`). The patterns include holidays: Tishrei ← `rosh hashana|yom kippur|sukk?os|succos|simchas torah|shmini atzeres|shemini`, Kislev ← `chanuka`, Adar ← `purim`, Nissan ← `pesach` (not `pesach sheni`/`pesach oritz`), `haggada`, `matz`, Iyar ← `lag b`, `pesach sheni`, Sivan ← `shvuos|shavuos`, Av ← `\bav\b|tisha|three weeks|chazon`, Elul ← `slichos`.
- Day: the source `day` if the source month is this month; else, if the month's name is in the title, a number right before it (`13 Nissan`, `The 28th of Sivan`, `12-13` → 12), or Hebrew-letter day words before it (`Yud Tes Kislev` 19, `Chof Ches Sivan` 28, `Tes-Yud` 9, `Chai` 18, `Tu` 15), or `Rosh Chodesh`/`RC` (1), `Chamisha Asar B'` (15), `Asara B'` (10); else a fixed day for a named feast (Rosh Hashana 1, Yom Kippur 10, Sukkos 15, Simchas Torah 23, Chanuka 25, Zos Chanuka 32, Purim 14, Shushan Purim 15, Erev Pesach 14, Pesach 15, Pesach Sheni 14 Iyar, Lag B'omer 18, Shavuos 6, Tisha B'Av 9, Chazon 8, Chai Elul 18, Slichos 25 …); else 0, "the month as a whole".
- `year_day_order` keeps the site's value (0 sorts first in the month, 32 = Zos Chanuka sorts after Kislev's days); `year_day` is that value only when it is a real day 1–30, else null.

**Counts.** 401 of 916 recordings get a month (2 source, 399 title rule); 515 none. Of the 492 recordings the site lists on their own (full, short, Hebrew), 233 get a month: Tishrei 36, Cheshvan 8, Kislev 29, Teves 14, Shvat 21, Adar 18, Nissan 39, Iyar 11, Sivan 23, Tammuz 11, Av 16, Elul 7; 259 none ("Any time of year" on the site).

**Checks.**
- Read by hand, all 233 month assignments of listed recordings: the month is right in every case read; the **day** is wrong in at least one (`5748 HYY vol. 3- 15 Tamuz` → 3, because `3-` comes before `15`). Holiday-based days are the feast's first day even when the recording is about another day of it (`Sukos-Simchas Torah` → 15).
- Against the index: of the listed recordings that have a title month **and** a calendar subject (below), 92 agree with one of their subjects' months and 4 differ: `Iyar 5741` (index: a Sivan subject), `5738 - Asara B'Teves` (a Shevat subject), `The "Three Weeks"` (title rule: Av; index: Three Weeks, from 17 Tammuz), `Zos Chanuka 5738` (title rule: Kislev with order 32; index: 2 Teves). These are differences of filing, not errors of either rule.
- Known misses (the site's rule gives no month, though a reader would): `Shana Tova`, `Tashlich` (3 recordings; `tashlich` is only in the day table, not the month patterns), `Simchas Bais Hashoeva`, `Kinus Torah On Isru Chag`, `Tahalucha` (2), `Shabbos Breishis`, `Bein Hamitzorim 5735`, `ST pushing`, `5734 Motzoei ST`, `Erev RC MA 5735 (2)`, `Igeres - Cheshan 5734` (misspelt month), `Tu BShvat`-style titles get the month but day 0 (`Tu B` is not followed by a day word). Weekly-portion titles (`Shabbos Vayigash 5736`, `Shabbos Emor 5738`) get no month by design. 7 listed recordings without a title month are under a calendar subject of the index (`ST pushing` and `5734 Motzoei ST` under Simchas Torah, `Tashlich` under Tashlich, `Yuman 5713` under Tishrei, …); a site can use `subject_keys` → subjects' `month_key` for those.
- The port was checked against the JavaScript by tests of its cases (`SiteMonthRule` in test_rules.py), not by running app.js.

**Rule of thumb for sites.** Use `year_month_key`/`year_day_order` to reproduce zichronos.app's arrangement; use the subjects' calendar fields for Rabbi Seligson's own filing. Do not re-parse titles.

## 2. A subject's kind and place in the year (subjects/: `kind`, `month_key`, `day`, `end_month_key`, `end_day`, `heb_year`, `heb_year_end`; `calendar_method`)

**Why derived.** subjects.json gives only the name. The index mixes calendar days ("14 Kislev", "Yud Shevat"), festivals ("Chanukah", "Lag B’Omer"), months ("Cheshvan"), years ("Year 5712 (1951–52)") and topics ("770", "Chess", people).

**Rule** (`rules.parse_subject`), first match wins:

| Step | Pattern on the name | kind | `calendar_method` | Rows |
|---|---|---|---|---|
| 1 | `Year(s) 5xxx[–5xxx]…` (and a month name after it) or `<Month>, 5xxx` | `year` | `derived_year_number` | 17 |
| 2 | `<d>[–<d>] <Month>[ 5xxx]` at the start, or `<d>th of <Month>` anywhere | `date` | `derived_numeric_day` | 19 |
| 3 | `Rosh Chodesh <Month>` | `date` (day 1) | `derived_rosh_chodesh` | 2 |
| 4 | Hebrew-letter day + month at the start: `Yud`, `Bais`, `Gimel`, `Yud-Alef`, `Chof`, `Chai`, `Tes Vov` … | `date` | `derived_letter_day` | 5 |
| 5 | A hand list of named days (`OCCASIONS` in rules.py): Erev Pesach 14 Nissan; Pesach Sheni 14 Iyar; Pesach 15–22 Nissan; Lag B’Omer 18 Iyar; Tisha B’Av 9 Av; Three Weeks 17 Tammuz–9 Av; Zos Chanukah 2 Teves; Chanukah 25 Kislev–2 Teves; Purim Katan and Purim 14 Adar; Shavuos 6 Sivan; Sukkos 15–23 Tishrei; Shmini Atzeres and Simchas Torah 22–23 Tishrei; Simchas Torah 23 Tishrei; Tashlich 1 Tishrei; Yomim Noro’im 1–10 Tishrei | `occasion` | `derived_named_occasion` | 21 |
| 6 | A month subject: `Cheshvan`, `Kislev, the month of`, `Nissan, Month of`, `Sivan, Month of…`, `Tishrei (…)`, `Elul…`, `Shabbos Chazon` (Av, no fixed day) | `month` | `derived_month_name` | 8 |
| 7 | Anything else | `topic` | `derived_year_number` if a year 5xxx is named (4: `Hemshech 5666 (1906)`, `Hemshech 5672 (1912)`, `Rebbe Rashab, Maamarim of Hemshech 5666`, `Yom Kippur War, (5734/1977)`), else `""` (161) | 165 |

A year in a date or occasion name is kept too (`28 Sivan 5701` → 5701; `Zos Chanukah 5738` → 5738).

**Checks.** All 237 results were read by hand: every `date`, `occasion`, `month` and `year` is right. Choices to know about:
- Zos Chanukah is 2 Teves when Kislev has 30 days and 3 Teves when it has 29; the rule says 2. The site's title rule files Zos Chanuka under Kislev (order 32) instead.
- `Chanukah Pamphlet` and `Shavuos Pamphlet` are placed on their festival (they are about it).
- Left as `topic` on purpose, though tied to the calendar: `Nittel Nacht` (a Gregorian date), `Fasts of Bhab` (movable), `Hakhel Year`, `Leap Year`, `Six Day War` and `Yom Kippur War` (events), `Haggadah`, `Rebbe’s Haggadah`, `Mivtza Matzah`, `Rebbe’s lulav`, `Parshas Vayeitzei` (a weekly portion), `Shabbos Farbrengens`. A site wanting them on a calendar should add them to `OCCASIONS` with a test, not guess in a page.
- `Purim Katan` is 14 Adar I; the data has one `adar` key for Adar, Adar I and Adar II, as app.js does.

## 3. Years and part counts in titles and labels

| Column | Table | Rule (`rules.py`) | Method |
|---|---|---|---|
| `title_heb_years` | recordings | every 4-digit number 5400–5799 standing alone in the title, in order, no repeats | `title_years_method` = `derived_title_regex` |
| `title_greg_years` | recordings | every 4-digit number 1800–2099 standing alone; `1951–52` gives only 1951 | same |
| `label_parts` | subject_refs | every `N part(s)` in the label | `label_method` = `derived_label_regex` |
| `label_minutes` | subject_refs | the first `N minute(s)` | same |
| `label_heb_years` | subject_refs | as `title_heb_years`, on the label | same |

**Counts.** 231 recordings name a Hebrew year in the title (153 of the 492 listed), years 5559–5786; 36 listed ones name a Gregorian year. Hand check of all with an unusual year: `Rebbetzin Shterna Soro (5620-5702/1820-1942)` gives birth and death years (both kept), `21 Kislev [5559]` a historical year. A year in a title is the year a story is **about** (or a farbrengen was held), sometimes the year it was retold (`Chanuka (5786. EY HS)`, `Pesach Sheni (5784)`), never reliably the recording year; the columns record what is named, not which kind of year it is. A label's `N parts` is the index's statement and is not reconciled with `parts`/installments of the recording (see docs/site.md, "Parts"); `Tishrei, parts` gives `[]`.

## 4. Piece → installment (`in_installment`, `piece_ids`; `in_installment_method`, `piece_method`)

Not text, but a match between two source fields, so it has a method: a piece (source `in`, `at`) is installment *i* of its full recording when installment *i* starts at exactly `at` (`derived_exact_at`, 392 pieces), else the installment whose start is nearest, if within 20 s (`derived_nearest_at`, 10; differences 1–19 s, e.g. `Shvuos 5738 (1978) - Part 4` at 1553 s vs installment start 1538 s). 3 pieces match nothing (docs/site.md). The 20 s tolerance is `AT_TOLERANCE` in build.py.

## 5. The archive's ids (archive_ids/: `unified_speaker_id`, `year_cal_sid`, `subject_cal_sids`, `subject_year_sids`; subjects/: `cal_sids`, `year_sids`)

**Why.** The shared data layer of the sites (`../../sites/`) files every recording under the archive's own subjects: a day of the year is `cal:09-28`, a year `year:5741`, a speaker a unified `speaker_id`. A site that shows "stories for today" reads the day's `cal:` sid from the luach and lists the recordings tagged with it; it must never match "28 Sivan" in a title. So the places found by rules 1 and 2 are written here once more as those ids, in `scripts/rules.py` section 4 (tested by `ArchiveIds` and `CommittedData.test_archive_ids_resolve` in test_rules.py). No text is read by this step: it is key tables on the columns of sections 1 and 2, plus two hand tables.

**Rules.**
- Months: the site's key → unified's month number (`CAL_MONTH`; `unified/data/vocab/calendar.json` `months`, checked month by month in the test). The site has one `adar`, so a recording's Adar is `06` (Adar, and Adar II in a leap year); only the hand table knows an Adar I day.
- A recording (`year_cal_sid`): day 1–30 → `cal:<MM>-<DD>`; day order 32 (the site's Zos Chanuka, after Kislev's days) → `cal:04-02`, the archive's named day Zos Chanuka (2 Teves; the site keeps it in Kislev); order 0 → `cal:<MM>`; a day the calendar lacks (a 30th of a 29-day month; none today) → the month.
- A subject (`cal_sids`): `date` → each day of its span (`12-13 Tammuz` → two sids); `occasion` → the hand sids in `OCCASIONS` (one per row of the table in section 2: Erev Pesach `cal:07-14`, Pesach Sheni `cal:08-14`, Pesach `cal:07-15`, Lag B'Omer `cal:08-18`, Tisha B'Av `cal:11-09`, Three Weeks `cal:bein_hametzarim`, Zos Chanukah `cal:04-02`, Chanukah `cal:03-25`, Purim Katan `cal:13-14`, Purim `cal:06-14`, Shavuos `cal:09-06`, Sukkos `cal:01-15`, Shmini Atzeres and Simchas Torah `cal:01-22` + `cal:01-23`, Simchas Torah `cal:01-23`, Tashlich `cal:01-01`, Yomim Noro'im `cal:aseres_yemei_teshuva`); `month` → `cal:<MM>`, except `Shabbos Chazon` → `cal:shabbos_chazon`; a `year` subject that names a month → that month; else none.
- `year_sids`: a `year` subject's years (`Years 5739–5741` → three); the year a date, occasion or month subject names; none for topics.
- `unified_speaker_id`: `UNIFIED_SPEAKERS`, by hand: Rabbi Seligson is unified speaker 98, the Rebbe's voice 87.
- `genre_sids`: section 7 (every recording `genre:story`, the 7 clips of the source's `voice` `rebbe` also `genre:rebbe_voice`).
- The build fails if any sid or speaker id is not in the committed `unified/data/`.

**Counts.** 57 subjects have calendar sids (35 `derived_calendar_key`, 22 `hand_occasion_table`); the 15 `year` subjects without a month and the 165 topics have none; 22 subjects have year sids. 401 recordings have a `year_cal_sid`, 104 have subject calendar sids, **408 have at least one** (240 of the 492 listed); 41 have subject year sids. Speaker: 909 → 98, 7 → 87.

**What to know.** Spans of occasions are filed on the archive's named day, not on every day: Pesach is `cal:07-15` (the archive's Pesach), Sukkos `cal:01-15`, Chanukah `cal:03-25`. Yomim Noro'im is the archive's `aseres_yemei_teshuva` (1–10 Tishrei, the same span). The two places of a recording can differ (section 1, "Against the index": 4 listed recordings), and a site that wants one should prefer the index's (`subject_cal_sids`); the data layer files a recording under both.


## 6. A topic subject's archive subjects (subjects/: `topic_sids`, `topic_speaker_ids`, `topic_sids_method`; archive_ids/: `subject_topic_sids`, `subject_speaker_ids`)

**Why.** 165 of the index's 237 subjects are `topic`s (people, places, books, themes), and section 5 gives them no archive id, so a site could reach "stories about Rashi" only by matching the name `Rashi` against its own subjects. The archive already has the concepts: unified's `person:`, `work:`, `topic:`, `tag:` and `parsha:` subjects (`../../unified/data/subjects/`, curated in `../../unified/data/vocab/`), and unified speakers. This step writes, once, which of them a topic subject is about.

**Rule** (`rules.topic_ids`, tested by `TopicIds` and `CommittedData` in test_rules.py), first match wins:

1. **Hand table** (`TOPIC_TABLE` in rules.py): every topic subject the exact rule does not settle, each read with its references (the index's labels and the referenced recordings' titles). A row with sids or speakers gives method `hand_topic_table`; a row with none, `hand_no_match` ("read: nothing in the archive is the same thing").
2. **Exact name** (`derived_exact_name`): the subject's name after `norm_en` (lower case, curly quotes straightened, everything but `a-z0-9` a space, a leading `the ` and a trailing `, The` dropped) equals the normalized English label, or a Latin-letter alias, of **exactly one** unified subject of facet `topic`, `person`, `work` or `parsha`. Two matches, or a match in another facet, are not taken.

`topic_sids_method` is `''` for non-topics (and would be for a topic added by a later capture that nobody has read; `CommittedData` fails then, so the table is kept complete). The build fails if a sid or speaker id is not in the committed `unified/data/`.

Only the **same concept** is accepted. A broader or narrower archive subject is not: `Camp Gan Yisrael` is not `tag:מחנה_קיץ` (summer camp), `Sefer Torah` (stories of Torah scrolls sent to Israel and Tunis) is not `topic:kesivas_sefer_torah` (writing one), `Ohel, the` is not `topic:kivrei_tzadikim`, the niggun subjects are not `genre:niggun` (that genre is a recording *of* a niggun; these are talks about niggunim), `Yechidus` is `tag:יחידות` (the topic), not `genre:yechidus` (a recording of a yechidus), and `Story` is not `genre:story` (every recording is a story, section 7).

**Counts.** 165 topic subjects: **13** `derived_exact_name`, **57** `hand_topic_table` (56 with sids, 1 with only a speaker), **95** `hand_no_match`; 70 have an archive id. The 76 sids: 34 `tag`, 19 `person`, 11 `topic`, 11 `work`, 1 `parsha`. Speakers: 1 (`Kahan, R. Yoel` → unified speaker **8**, Reb Yoel Kahn; the stories are about him, he is not the speaker). Recordings: **106** have `subject_topic_sids` (105 of the 492 listed), 125 sids in all (44 rows with a tag, 42 a person, 18 a work, 13 a topic, 1 a parsha); 1 has `subject_speaker_ids`. Most frequent: `person:rebbe` 13, `tag:התוועדות` 10, `person:rashab` 6, `work:hemshech_samach_vav` 6, `work:hayom_yom` 4.

**Examples.**
- Exact (all 13): `Birthday` → `topic:yom_huledes`, `Exile` → `topic:galus`, `Hayom Yom` → `work:hayom_yom`, `Hiskashrus` → `topic:hiskashrus`, `Likutei Sichos` → `work:likkutei_sichos` (alias `likutei sichos`), `Mitteler Rebbe, The` → `person:admur_haemtzai`, `Modesty` → `topic:tznius`, `Rashi` → `person:rashi`, `Rebbe Maharash` → `person:maharash`, `Rebbe Rayatz` → `person:rayatz`, `Shlichus` → `topic:shlichus`, `Simcha` → `topic:simcha`, `Yaakov Avinu` → `person:yaakov_avinu`. All 13 were read: each is the same concept.
- Left to the hand table by the exact rule: `Rebbe, The` (two exact matches, `person:rebbe` and `topic:rebbe`; by hand `person:rebbe`), `Story` (`genre:story`, another facet; by hand none), `Yechidus` (`genre:yechidus`; by hand `tag:יחידות`).
- By hand, people: `Arizal (Rabbi Isaac Luria)` and `Luria, R. Yitzchak (the Arizal)` → `person:arizal`; `Dov Ber, the Maggid of Mezritch` → `person:maggid`; `Rozin, Rabbi Yosef, the Rogatchover` → `person:rogatchover`; `Schneerson, R. Levi Yitzchak, His Teachings` → `person:r_levi_yitzchak_father_of_the_rebbe` + `work:likkutei_levi_yitzchak`. Works: `Hemshech 5666 (1906)` → `work:hemshech_samach_vav`, `Maamar “Heichaltzu”` → `work:kuntres_heichaltzu`, `Torah Ohr and Likkutei Torah` → `work:torah_or` + `work:likkutei_torah`. Places and themes (Hebrew tags): `Lubavitch (the town)` → `tag:עיריית_ליובאוויטש`, `USA` → `tag:ארצות_הברית` + `tag:אמעריקה`, `Who is a Jew?` → `tag:מיהו_יהודי`, `Leap Year` → `tag:שנה_מעוברת` + `tag:שנת_העיבור`, `Parshas Vayeitzei` → `parsha:vayetzei`.
- No match (95), e.g. `770`, `Chess`, `Entebbe`, `Tzivos Hashem`, `Camp Gan Yisrael`, the people the archive has no subject for (`Hecht, R. Yaakov Yehuda`, `Gorlin, Baruch`, `Schneerson, Rebbetzin Chaya Mushka`, `Chasam Sofer`, `Ramak`, `Yehoshua Bin Nun`), and the niggun subjects.

**What to know.**
- Judgement calls (each a hand row): `Fast` → both `tag:תענית` and `tag:צום` (the archive has two tags for the one concept); `Farbrengen, by year` and `Shabbos Farbrengens` → `tag:התוועדות` (stories of farbrengens; not `genre:farbrengen`, which is a recording of one); `Rebbe, Our Rebbes and Leaders` → `tag:רבותינו_נשיאינו` + `topic:rebbe`; `Rebbe Rashab, Maamarim of Hemshech 5666` → `person:rashab` + `work:hemshech_samach_vav`; `Moon, Lunar` (the moon landing) → `tag:לבנה`; `Radio` → `tag:רדיו_ומייקרפון`; `Chassid, Mode of Living` → `tag:הנהגת_חסידים`. Speakers: of the people subjects only Rabbi Yoel Kahan is a unified speaker; `Friedman, the holy Rabbi Yisrael` (the Ruzhiner) is not speaker 10 (Reb Yisroel Friedman), `Katz, R. Yaakov` is not speaker 137 (Reb Zev Katz), `Majeski, R. Yaakov Yehuda` is not speaker 15 (Reb Shlomo Majeski).
- A `work:` sid here means the stories are **about** the work (an overview, its history), not a class on its text. The data layer files it in the `work` facet like any other source (so `work:hayom_yom` lists the 4 zichronos talks about Hayom Yom); a site that wants only study recordings of a work can leave out `src` `zichronos` rows.
- `topic_sids` come from the subject's **name** and the hand table; a recording inherits them through the index (`subject_keys`), never from its own title.

## 7. Genre (archive_ids/: `genre_sids`, `genre_method`)

Every recording is `genre:story`: a **collection-level fact from the archive's owner** ("It's 100% stories", 2026-12-14), the same for all 916 recordings. It is not derived from titles, descriptions or any field (the site says "mostly stories" and has no genre field). The 7 clips whose source `voice` is `rebbe` are also `genre:rebbe_voice` (a source field). `genre_method`: `source_owner_statement` (909) or `source_owner_statement+source_voice` (7). `genre:story` is the archive's existing genre "Story" (`../../unified/data/vocab/genres.json`); the build fails if it is missing.

## 8. Same audio on chassidus.com? (no field: checked, none found)

Rabbi Seligson is unified speaker 98, with 417 recordings outside zichronos (`../../unified/data/recordings/`, `speaker_id` 98): 416 HM items and 1 otzer class. Whether any zichronos recording is the same audio was checked from the committed data, without downloading audio:

- **What the HM items are.** 413 are the daily *Luach Yemei Chabad* in **Yiddish** (`genre:daily`, one per day of the year, titled with the Hebrew date only, `כה שבט`; all 413 file names contain `luach_yemei_chabad` and `yiddish` in `../../chassidus/data/catalog/items`), 1–8 minutes each; 3 are a farbrengen of 2 Iyar 5758 (`ב׳ אייר ה׳תשנ״ח - #1…#3`, 63–68 min, Yiddish); the otzer one is a maamar class (`לקוטי תורה פרשת ראה ד"ה אני לדודי`, 73 min). zichronos is English (863) and Hebrew (53).
- **Duration.** 1,173 (zichronos, HM) pairs are within 3 s of each other, as expected by chance for 916 × 417 short recordings. Requiring the same day of the year as well (the zichronos row's `year_cal_sid`/`subject_cal_sids` among the HM item's `cal`) leaves 23 pairs within 10 s, 2 of them equal to the second (`ar-38` *Shtreimel - Shvat 5739*, 95 s, and HM 14577 `כה שבט`, 95 s; `ar-61` *5739 Sivan Yechidus*, 126 s, and HM 16658 `ל סיון`, 126 s). In each the zichronos file is an English talk (`audio.zichronos.app/en/…`, its `desc` an English summary) and the HM file a Yiddish calendar reading, with different byte sizes (3,023,110 vs 1,015,042 for the second pair). The long HM/otzer items have no zichronos recording within 30 s that shares a subject.
- **Result: no pair is reliable**, so no table and no cluster. Same speaker, often the same day of the year, different recordings in different languages. To re-check after a recapture: the query is the two bullets above (speaker 98, `duration_s` vs `dur_sec`, shared `cal`); an audio fingerprint would be the only stronger test.
