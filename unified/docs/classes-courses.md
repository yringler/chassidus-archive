# Classes, series order and courses (pipeline d1-12, team 4)

The speaker mini-sites (`../../sites/docs/integration-todo.md`, data gaps 2, 4, 5, 12 and the series names of 17) each worked around the same missing structure: which recordings are the parts of one class, in what order a series plays, which series a mirrored course's canonical rows belong to, what a "course" is, and which of a recording's several classes is its own. These are now fields, built by `scripts/units.py`, `scripts/series.py` (team 4 block), `scripts/series_order.py` (team 4 block) and `scripts/courses.py`, tested by `python3 -I scripts/test_units.py`. Counts below are from the build of 2026-12-14 (`data/summary.json`), on top of team 3's `rec_facts.py` (`recording-facts.md`), which runs first: it corrects otzer `part_no` from the titles inside a shiur and fills work, parsha and genre.

## Why the data could not give these directly

- **Otzer uploads many classes one part at a time.** Each `– חלק א'`, `– חלק ב'` is its own shiur with a parts list of one, so `part_no` is 1 and the class has no unit. The only thing that ties the parts together is the title. Reb Mendel Wechter's 610 otzer rows with `part_no` 1 are the main case.
- **Neither source gives an order of classes inside a series.** The sites build sorted a series by section, then `part_no`, so two classes on one section interleaved (reb-chaim-shalom 1004111: 118 breaks); a series with no sections was sorted by `part_no` alone, so all part 1s came first (Ofen 1004287, 1010822; Wilhelm 1013182 and 1013151 looked alphabetical).
- **A mirrored course's canonical row is the other site's copy**, which is not in the series (Gopin's Yiddish Samach-Vav 1007594: 101 of 108 canonical rows have `series_id` null).
- **Many HM courses are one category with no `Series #n` and no teacher node** (Kuntres uMaayan 30612, Leima Wilhelm's Ayin-Beis 30677), so the series rule never saw them.
- **HM files one item under several categories** (an album and a class, a farbrengen under its year and under its date) and says which is primary nowhere.

## Classes (`classes/`, `units.py`)

A class is two or more recordings that are the parts of one class. `class_method`:

| Method | Rule | Classes | Recordings |
|---|---|---|---|
| `otzer_parts` | an otzer shiur whose parts list holds two or more recordings (uid 1,000,000 + shiur_id); parts by `part_no` as team 3 corrected it, then the list (the same order as `recording_facts.class_ord`, **[V]** equal on all 7,058) | 1,372 | 7,058 |
| `chelek_run` | single-recording otzer shiurim of one speaker and `lang` whose titles end in `- חלק <n>` with the same stem (`units.title_part_chelek`, compared after `norm.norm`) and at least two distinct numbers; uid 1,000,000 + the smallest shiur_id; parts by the number | 97 | 478 |
| `hm_category` | an HM category holding two or more recordings (uid = category id); a recording may be in several | 4,577 | 21,604 primary |

**The chelek parse** (`units.title_part_chelek`, recordings `title_part_method` `chelek`): team 3's parser, `rec_facts.OZ_CHELEK` and `heb_num` (one parser for both uses): the last `- חלק <n>` of an otzer title, at its end or before a short tag (`– חלק כ״ב – סיכום`), the numeral written the canonical way: `תניא פרק ז' – חלק א'` → (`תניא פרק ז'`, 1). Team 3 uses it for the parts inside one shiur; this uses it to join shiurim of one part each. Team 4's first parser also read a bare `… אלקים חלק ה׳` with no dash; with team 3's it is not read (22 titles fewer, 2 runs fewer). It is read only on otzer rows that have no other part marker; HM titles ending in `חלק כ` are Likkutei Sichos volumes, and an otzer stem ending in `שיחות` (`… ליקוטי שיחות חלק ל`) is skipped for the same reason. **[V]** 7,513 otzer titles; of 97 runs, none has two recordings with the same part number, 6 have a hole (a part not uploaded), 3 do not start at part 1 (`אחת שאלתי – חלק ב'`, `ג'`, `ה'`: part 1 sits in another shiur).

Right: Wechter's `מאמר הרבי הריי״צ תש״ט ד״ה ונחה עליו רוח ה׳ – חלק א׳` … `ז׳` (seven shiurim) are one class; his otzer rows with `part_no` 1 in a class went from 30 to 491 of 609 (462 by `chelek_run`). Wilhelm's 1013300–1013302 (Miketz, `מי כה' אלקינו`, uploaded ג, א, ב) are one class in the order א, ב, ג. Wrong or missed: titles spelled differently between parts (`מהות הבינוני – … חלק א'` against `מהות בינוני … חלק ב`) stay apart; titles with no part word have nothing to join on; most of Wechter's 118 rows left over are of these two kinds.

**Primary class** (`placements.class_uid`, `class_ord`, `class_method`). An otzer recording is in at most one class. Of an HM item's categories that are classes, the primary is, in turn: a class under the series category of more than half its members; then the one with the fewest recordings; then the one its members list earliest (the sum, over its members, of its place among each member's classes in `category_ids`); then the lowest uid (`hm_only` when there is one, `hm_primary` when the rule chose: **[V]** 13,722 and 7,882). Every step is a fact of the class, not of the item (`units.class_under`, `units.class_rank`), so the parts of one class, and of the categories that mirror it, get one primary (data gap 19). Ofen's 97 farbrengen rows filed under both their year and their date get one primary each (the rule picks the smaller event folder, e.g. 38058 `סוכות ה׳תשע״ג`); a `Trending` shelf of 308 recordings never wins over a class.

Before gap 19 the first and third steps were the item's own: its series (HM files some parts of a class under one copy's series and the rest under the other's) and the order in which it lists its categories, which HM varies from part to part. So mirrored classes were split between their copies: VeAta Tetzaveh 5741 (Reb Meilich Zwiebel), 5241 → 35234 while 5238–40 → 32259 (5241's series is the other copy's); 20 of ofen's 29 date/year pairs, e.g. 12539 → 38045 and its three siblings → 48233. **[V]** Of 1,331 mirror groups (two or more classes holding the same recordings) 1,065 were split; now 1 (19260 / 47788, where three members sit in a smaller class, 56341, of their own: the fewest-recordings step, not a split). VeAta Tetzaveh is now 32259 for all four (3 of 4 members are under its series), 12539 is 48233 with its siblings. 2,514 recordings changed primary. What it cannot do: an item whose own series is the other copy (5241, series 35234) keeps that `series_id`; the class and the series disagree for it. And `series.py` `class_series` (the HM classes that become series, `hm_class`) still calls `primary_hm` without `rank` / `under`, so it uses the per-item rule: a class split across its copies can become one short series per copy (Pirkei Avos chapter 2 of speaker 88: 51178 with 8 recordings, 51185 with 7, of 18). Switching it too gives 28 more `hm_class` series (189 → 217, e.g. 51185 with all 18), which moves series ids and grows archive speaker pages; left open for a series-membership change of its own.

**Class columns.** `speaker_id` (most common), `lang` / `lang_method` and `work` / `work_method` (`members_all`: every member carries it, **[V]** all 6,046 for `lang`, 3,543 for `work`; `members_most`: more than half; else null), `piece_sid` (more than half carry it), `primary_parts`.

**Title of a class named after its teacher** (`title_method` `speaker_parent`, **[V]** 86): an HM category typed `speaker` is named by its parent category: Gopin's 19166 and 19145 (`ר' זלמן גופין`) become `סדר השתלשלות` and `השגת החיוב-השגת השלילה`; Oster's 63397 / 63398 (`Reb Fishel Oster`) become `Posach Eliyahu (5715)` and `Boruch SheAsah Nisim (5715)`. `source_title` keeps the name. A chelek run's title is its stem (`chelek_stem`, 99).

**Runs of a maamar** (`run_no`, `runs`, `run_method`; **[V]** 247 classes). A speaker's classes in one source and language on one `piece_sid`, counting only classes that are the primary class of more than half their members (an HM category that mirrors another is not a second run), are numbered when there are two or more: by the `series_no` of their series (`series_no`, 98: HM `Series #1` / `#2`), else otzer classes whose title says `מסלול אחרת` after those that do not (`title_marker`, 10, `text_fields.run_marker`), else by uid (`uid_order`, 139). A class whose title says it is an introduction (`הקדמה`, `הקדמת …`, `Introduction`: `text_fields.intro_marker`, read on the class's source title) is no run: `run_method` `introduction`, `run_no` and `runs` null, and the others are numbered without it (data gap 23; **[V]** 1: otzer 1005819 `כל השונה תרס"ז (הקדמה)`, so 1005823, the maamar, is now his only otzer run of it and has no run). The title is the only source that says a class is an introduction: both classes carry the same piece and section. The other titles the marker matches (`תניא הקדמת המלקט`, `אמרי בינה הקדמה`, HM `Introduction`) are in no group of two, so the rule does not touch them. Reb Meilich Zwiebel (77): Kimei Tzeis'cha 5712, Bayom Ashtei Asar 5731 and VeAta Tetzaveh 5741 are run 1 / 2 on both sites, Vayoleich and Yom Tov shel Rosh Hashana are two HM runs (`uid_order`). Otzer 1012939 / 1012944, באתי לגני of 5711 and 5731, were numbered as two runs while a piece error (data gap 11) put them on one piece; they are on two pieces now. `uid_order` is the weakest method; read it as "a second class on the same maamar".

## Series membership (`series/`, `series.py`)

`series_method` says how a series' members were gathered: `hm_series_label` (339), `hm_speaker_work` (95), `otzer_group` (194), and three new kinds:

- **`hm_class`** (189): an HM class that is the primary class of at least 5 recordings of one person speaker that are in no series, with a work on its category path, becomes that speaker's series (`data/vocab/class_series.json`; ser_id = the category id). Kuntres uMaayan 30612 (46 rows) and Kuntres HaAvoda 30613 (30) of Reb Chaim Shalom Deitsch, ten of Reb Leibel Altein's eleven curriculum classes (30673, 30667, 30666, 30672, 30671, 30669, 30668, 30676, 30674, 30670; the eleventh, 600, is already in series 56059), Leima Wilhelm's Ayin-Beis 30677 (231). Each gets `name`, `start_section` and `series_ord` like any series (`קונטרס ומעין / מאמר א - מאמר כח`, `sec:kuntres_umaayan:1`). The Rambam is left out by hand (`exclude_works`): every teacher's hilchos is its own HM category, and 234 one-hilchos series would add nothing the rambam site does not lay out.
- **`hm_shelf`** (4): a shelf listed by hand in the same file (`29149` שיעורים מיוחדים, the weekly shiur of several teachers) gives each speaker with 5 or more recordings there a series, ser_id 100,000,000 + category × 10,000 + speaker (`שיעורים מיוחדים / ר' אשר פרקש`, 391490085, 58 rows; name method `hm_shelf_speaker`).
- **`otzer_subject`** (21): otzer classes with a speaker and no work, grouped by speaker, otzer subject terms and language (at least 5 classes), named by otzer's own subject label and the language (`פרשה ומועדים (אידיש)`, name method `otzer_subject_lang`). Farkash's 66 Yiddish talks are series 1045602.

**Series names** (`name_method` `hm_path_work`, 50): a `Series #n` category whose parent is a teacher's category was named `<teacher> / Series #1`; it is now named by the nearest category above the teacher that is not structural, a teacher or a series: Reb Chaim Shalom Deitsch's 716 / 722 are `תניא - לקוטי אמרים / Series #1` and `/ Series #2`. The teacher is `speaker_id`. HM serves no other name for these series.

**A mirrored course** (`placements.series_ids`, `series_ids_method`): the canonical row of a tier-A cluster also takes the series of the cluster's other members (method `cluster`; its own series is `own`). **[V]** 2,243 rows gain one; 497 of them had no series. Gopin: 1007594 101 rows, 1007585 9, 1008770 7, 1003465 12, the 129 the site counted.

## Member order (`placements.series_pos`, series `series_pos_method`)

Every recording with a `series_id` has its place in it, from 1 (`series_order.member_order`). The method is per series:

| Method | When | Order | Series |
|---|---|---|---|
| `section_class_part` | more than half the members carry a section (and, if they carry a parsha too, more than half carry a numbered one: a chapter, a year) | first section in book order (a `volume`, `rebbe` or `book` section only when the row has no finer one), then class, then part | 474 |
| `parsha_class_part` | more than half carry a `parsha` and no more than half a numbered section or a hemshech maamar (subjects `level` `maamar`; data gap 20: 24 hemshech series moved to `section_class_part`, e.g. R' Yoel Kahn's Samach-Vav 1006046 ran by parsha, Kadesh Yisroel before Vayoleich) | parsha in book order, then section, then class, then part | 238 |
| `class_part` | otherwise | class, then part | 77 |

Book order is the subjects' `ord` (`Subject.ord`; data gap 20, [series-order.md](series-order.md) "Book order"): the sids' alphabet ordered named sections before, so Wilhelm's Ayin-Beis 30677 opened with אני לדודי and two Likkutei Amarim series put הקדמת המלקט before the title page. Within one place, classes are ordered by their hemshech maamar (`vocab/hemshechim.json`) and then by their first recording (the lowest rid: upload order on both sites); a class's parts by `class_ord` (for otzer, team 3's corrected `part_no` order); a row in no class is a class of its own, by `part_no`. Classes that break another's run: **[V]** 13 in all series (12 in 56059, where a class spans two sections), 0 in 1004111 (was 118), 1002211 (76), 1003969 (45), 1003497 (33), 1005044 (33), 1003848 (4), 1013182, 1013151, 1004287, 1010822, 1004602. Wilhelm's Torah Or now plays Lech Lecha, Vayera, Chayei Sarah … each maamar's parts together. What it cannot do: the order of maamarim inside a parsha is still upload order (no source has the printed order), and a class spanning two sections is split between them.

## Courses (`courses/`, `courses.py`)

A course is one speaker's recordings of one thing he taught. The rule is the join that reb-shlomo-kaplan's site made in `modules/lib.ts` (`courseId`), with one rule added first. Of each canonical recording with a speaker and not `genre:ideas`, the first that applies:

| `course_method` | Key | Courses |
|---|---|---|
| `class` (new) | its series is an `hm_class` series whose recordings carry two or more pieces: the class is a course through several maamarim | 16 |
| `piece` | `piece_sid` (every language and run of the maamar) | 1,727 |
| `section` | its series' `section_scope` is one section | 57 |
| `work_year` | its deepest work, when it has a `year` or its series has no scope | 163 |
| `series` | its series | 9 |
| `unit` | its largest class of the same speaker, then the lowest uid | 1,517 |
| `stem` | `title_stem` | 358 |

A non-canonical recording takes its canonical member's course (`cluster`). **[V]** 3,847 courses; 27,743 recordings in one (team 3 tags 731 otzer talks `genre:ideas`, which are in no course). `missing_parts` (method `part_numbers`) lists the numbers from 1 to the highest part number (`title_part`, else `part_no`) that no member carries (308 courses have one). `course_ord` (method `speaker_work_place`) ranks all courses: speaker (most recordings first), the course's top work in book order, its first recording's parsha or section, its hemshech maamar, its year, its first rid.

**Check against Kaplan.** Over Reb Shlomo Kaplan's canonical rows the pipeline gives 120 courses (80 piece, 22 unit, 9 section, 6 stem, 3 work_year), the same 120 member sets the site's join gives on the data before this change; the `class` rule changes none of his.

**Check against Reb Leibel's hand list** (the `course` entries in `sites/minisites/sites/reb-leibel/site.json`: 11 classes). Seven classes are one course each, exactly: 30667 (`series`), 30672, 30671, 30669, 30668, 30674, 30670 (`class`; without the new rule the piece rule cut the four Samach-Vav classes into 22 maamar courses). Four differ by design, because a course here, as on Kaplan's site, is the speaker's teaching of a text in every language and on both sites: Yiddish 30673 and English 600 are one `work_year` course (Kuntres uMaayan, 43 rows, two languages); 30666 is one course with the 29 otzer Etz HaChaim rows (46); 30676 (נר חנוכה) is one `piece` course with its 17 otzer parts (26). A site that wants one language or one source picks those rows of the course by `lang` or `src`.

## Fields added, by dataset

- `recordings/`: `title_part_method` value `chelek` (with `title_stem`, `title_part`).
- `classes/`: `class_method`, `speaker_id`, `lang`, `lang_method`, `work`, `work_method`, `piece_sid`, `primary_parts`, `run_no`, `runs`, `run_method`; `title_method` values `chelek_stem`, `speaker_parent`.
- `series/`: `series_method`, `series_pos_method`; `name_method` values `hm_path_work`, `hm_shelf_speaker`, `otzer_subject_lang`; new series rows of the three new methods.
- `placements/` (new, key `rid`): `class_uid`, `class_ord`, `class_method`, `series_pos`, `series_ids`, `series_ids_method`, `course_id`, `course_method`. A separate dataset because the recordings shards are within 4% of the 256 KB cap.
- `courses/` (new, key `key`).
