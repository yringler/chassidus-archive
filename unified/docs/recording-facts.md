# Per-recording facts (data gaps 3, 9, 13, 15, 16, 17)

The twelve speaker mini-sites listed facts the data lacked (`../../sites/docs/integration-todo.md`, "Data gaps from the speaker mini-sites"). This page covers six of them. The rules are in one module, `scripts/rec_facts.py`, which the `recordings` stage calls from one marked hook after its HM category facts. Tests: `python3 -I scripts/test_rec_facts.py`. The bidi cleaning lives in `scripts/text_fields.py` (`clean_title`).

Where the module corrects a column that already existed (`part_no`, `title`, `rebbe`, `work`, `section`, `parsha`, `genre`), the corrected value is in `recordings/`, and the method that says how it was made is in a new dataset, **`recording_facts/`** (key `rid`; one row per recording that has at least one fact, **[V]** 24,085). The new facts (`class_ord`, `class_kind`, `occasion`, `lesson`, `audio_status`) are there too. They live in a separate dataset because `recordings/` is at its size limits: another 11 columns would push a 200-row shard past 256 KB, and smaller shards would push its manifest past 40 KB. Columns: `../data/README.md` "recording_facts". Counts are in `data/summary.json` under `rec_facts_*`.

Counts below are over all rows of the speaker unless a subset is named. The builders counted canonical rows only, so their figures can be slightly lower.

## Gap 3: `part_no` and the order of parts in a class

**Why the data could not give it directly.** otzer lists a class's parts (`shiurim.part_ids`) in the **string order of the titles**: `חלק א'` … `חלק ט'`, then `ט"ו`, `ט"ז`, then `י'`, `י"א` …, because ט sorts before י. `part_no` was the position in that list, and the sites' `units[].ord` was the same position. HM has no part field, and the old title rule (`xref.nums`) read the wrong number in two cases: a trailing range (`Summation of the Tanya, Chapters 1-25` became part 25) and a Likkutei Sichos volume (`לקוטי שיחות חלק כ - וירא` became part 20).

**Rule (`rec_facts.otzer_parts`, `hm_part`).**
- otzer: when **every** audio part of a class ends its title in `- חלק <n>` (a short tag may follow, as in `– חלק כ״ב – סיכום`), with a canonical numeral (letters in descending value, `ט"ו`/`ט"ז`), and the numbers are distinct, `part_no` is that number, method `otzer_title_chelek`. Otherwise `part_no` stays the list position, method `otzer_parts_list`. `class_ord` is the position in the class once the parts are in `part_no` order (null for a class of one). The sites' data build now reads `class_ord` for `units[].ord`.
- HM: the same title rule as before, except: a `חלק` is skipped when the title names Likkutei Sichos (`שיחות`, `לקו"ש`) or the word after it is not a canonical numeral (`יש חלק בכל קרבנות`); a trailing range `n-m` is not a part (the leading `n -`, if any, is); `… Part n` is read before a leading number. Method `hm_title`.

**Counts.** **[V]** 1,349 otzer classes numbered by their titles, 62 of them (1,138 rows) reordered; `part_no` changed on 420 otzer rows and 217 HM rows.
- reb-meilich 1005792 (Eileh Toldos Noach): parts 15–16 were at ord 10–11; now ord = part 1–18. reb-meilich: 21 otzer rows changed.
- reb-leibel 1001944 (Etz HaChaim, 29 parts): played 1–9, 15, 16, 10 …; now in order. reb-leibel: 22 otzer and 6 HM rows changed.
- farkash 5671 ולקחתם (class 1007224): `…9, 11–15, 10` → 1–15. farkash: 19 otzer rows changed. 5720 באתי לגני: the second row with `part_no` 1 (1013572, `ד"ה באתי לגני תש"כ ותש"מ – השלמות`) is a one-part class of its own; it is now `class_kind` `supplement` (gap 13), so it no longer reads as a second part 1.
- jacobson summations 11589–11592: `part_no` 25, 25, 53, 53 → null (`class_kind` `summary`; the sides are in `lesson`, gap 16).
- reb-fishel Likkutei Sichos volumes: 23 rows with the volume as `part_no` (`לקוטי שיחות חלק כ''ו (ב)` was 26) → null. 36 HM rows of his changed in all.
- Also reordered: reb-chaim-shalom (71 rows), gopin (54), reb-zushe (55), wechter (12), ofen (7).

**Right and wrong.** Right: every class whose parts are numbered once each. `15 - The Rebbetzin Devorah Leah - Part 1` is now part 1, not 15: the leading 15 is the story's number (`subject_sources.label_no` has it on the category). Left on the list order: 3 classes whose titles repeat a number (2007 has two `י"ב`, 2637 two `ו'`, 3096 both `י` and `י'`) and 18 where some or all parts have no number (8 and 10). The typos can't be resolved without listening, so there is no hand decision. Not parts: `Mamar 7 Perek 1-2` (a perek range) is now null.

## Gap 9: missing `work`, `section`, `parsha`, `genre`

**Why the data could not give it directly.** These facets come from each recording's own labels (its HM categories, its otzer class terms). A weekly-shiur folder (HM 29149), a "Trending" folder (56077) or an otzer topic with no book term names nothing, even when another field of the same row does: its section, its piece, its duplicate.

**Rules**, applied in this order, each only adding to the row. Every added sid is in `recording_facts.facet_fill_method` as `{sid: method}`:
1. `section_parent`: each `work:` ancestor of a section the row has (`sec:tanya/igeres_hakodesh:10` → `work:tanya/igeres_hakodesh`, `work:tanya`). Run again after rules 3, 4 and 4b, for a section they added (row 24, below). **[V]** 96 (89 sids after row 24).
2. `piece_work`: an empty `work` takes the piece's `work` (`pieces/`) and its parents. **[V]** 266.
3. `piece_rows`: an empty facet takes the value that **all** the other rows of the same `piece_sid` that have the facet agree on. **[V]** parsha 1,050, section 201, genre 90, work 6.
4. `cluster`: the same, over the rows of the row's duplicate cluster, except a member of another speaker whose title differs (row 24, below; `rec_facts.cluster_sources`). **[V]** genre 103, parsha 52, section 52, work 25 (row 24: sids genre 114, parsha 72, section 87, work 30). A section set wider than 3 is not copied (1 row: a summary of chapters 35–53).
4b. `title_work` (row 24): an HM row with no work and no genre takes the work its title names (`subjects.extract_title`, the works' names and aliases in `vocab/works.json`; handed over as `ctx.state['subjects.title_work']`) and its parents. **[V]** 118 rows, 137 sids.
5. `work_genre`: an empty `genre` takes the genre of its most specific work, when at least half of that work's rows have a genre and at least 95% of those have the same one. **[V]** 105 (Kuntres Etz HaChaim and HaAvoda → maamar, Likkutei Sichos → sicha).
6. `oz_subject_ideas`: an otzer row with no work and no genre whose otzer subject is only `פרשה ומועדים` and/or `נושאים בחסידות` → `genre:ideas`, as HM files the same talks under `רעיונות`. **[V]** 731.
7. `title_parsha`: an empty `parsha` from `פרשת <parsha>` in the title or the otzer class title (vocab `parshiyos.json`; `ויקהל-פקודי` gives both; `פרשת זכור`, `פרשת החודש` are not parshiyos). **[V]** 150.

**Counts, rows without the facet, before → after:**

| Site | work | genre | parsha |
|---|---|---|---|
| reb-fishel | 241 → 151 | 228 → 139 | 539 → 475 |
| reb-leibel | 208 → 188 | 312 → 208 | 782 → 715 |
| ofen | 112 → 110 | 120 → 88 | 512 → 498 |
| wechter | 216 → 213 | 246 → 204 | 714 → 641 |
| farkash | 147 → 147 | 298 → 231 | 410 → 390 |
| jacobson | 71 → 71 | 387 → 359 | 426 → 423 |
| reb-zushe | 8 → 8 | 14 → 9 | 259 → 242 |
| reb-chaim-shalom | 28 → 28 | 716 → 669 | 1,464 → 1,432 |
| all 35,149 rows | 14,543 → 14,182 | 11,688 → 10,663 | 30,699 → 29,476 |

The cases the sites named:
- reb-fishel's 63 weekly rows with a TO/LT piece from the title and no work: 1 still has no work, 13 no parsha, 12 no section. His Likkutei Sichos rows in 56077 now carry `work:likkutei_sichos` and `genre:sicha` where they have a volume section.
- reb-leibel's weekly class (29149, 25 rows): 25 → 11 without a work (the 14 with Igeres HaTeshuva/HaKodesh sections now carry those works); his otzer rows without a genre: 75 → 24.
- reb-chaim-shalom's 3 Igeres HaKodesh rows (1003777, 1003845, 1003846) now carry `work:tanya/igeres_hakodesh`.
- jacobson's 3 otzer Va'era rows (series 1006807): `parsha:vaera` from the class title `לקוטי שיחות חלק ט"ז פרשת וארא שיחה ה'`.
- reb-zushe's 5 non-maamar otzer rows → `genre:ideas`.
- ofen: the 21 otzer inyanim → `ideas`, the 8 Etz HaChaim rows → `maamar`.

**Left, and why.**
- Tanya, Derech Mitzvosecha and the Rambam have no genre by design (`vocab/works.json` `genre` null; 58 + 21 of ofen's rows). A site selects them by `work`.
- farkash's weekly class (29149): 57 of 58 still have no parsha. Their titles say only `שיעור שבועי על הפרשה`, and no field has the week.
- wechter: 213 rows have no work. Most are talks with no book (`שיעור בעניין התפילה`). His maamarim with a piece whose `work` is null (`piece:rebbe:5734:בכל_דור_ודור`) stay without one until `pieces/` gives them a work.

**Right and wrong.** `piece_rows` copies what the tagged rows say. `piece:rebbe:5740:בסוכות_תשבו` gets `parsha:emor` because its tagged rows carry the parsha of the verse, not of the day it was said. `section_parent` adds `work:sefer_hamaamarim` to Melukat rows that carry a Sefer HaMaamarim year section (d1-8). That is consistent with the relation below.

### Row 24 (2026-12-14): the cluster fill, section parents, works from titles

Found while switching the sites to d1-13 (`sites/docs/integration-todo.md` row 24).

**Why HM 20178 had a section and no work.** 20178 (Reb Asher Farkash, `שיעור שבועי על הפרשה`, series 391490085) and 20179 (Reb Berel Korf, `שיעור שבועי - מאמרים לעיונא`) are one file (`hm_same_md5`, flag `same_bytes_different_author`). 20179's title gives `sec:sefer_hamaamarim:rayatz:5687`; rule 4 copied it to 20178. Rule 4 had also copied 20179's work, but 20179's `work:sefer_hamaamarim` came from rule 1, which the rules read from a snapshot taken before rule 1 ran, and rule 1 had already run on 20178 with no section. So 20178 kept a section with no work. Two fixes, both general:
- **Rule 1 runs again** after rules 3, 4 and 4b, so every section they add brings its works. **[V]** rows with a section and no work: 9 → 0 (7091, 1045926–28 by `piece_rows`; 19952, 20178, 24529, 24728, 25507 by `cluster`).
- **Rule 4 skips another speaker's copy with another title.** Two speakers' items with the same audio and different titles mean HM filed the file under one of them by mistake; the other row's facets say what its own title says, not this row's. A member is a source when either row has no speaker, the speakers are the same, or the titles are equal once spaces are collapsed (`1-LeHuvin Inyan Neiros Chanuka (5726)` under two speakers still fills). **[V]** 16 rows have such a member; fills before → after: section 96 → 87, work 35 → 30, genre 115 → 114, parsha 73 → 72. Right: 20178 and 19952 (`התוועדות - ו' תשרי`, Reb Yosef Yitzchok Ofen, the file of Korf's 19951) no longer carry a Sefer HaMaamarim year; 19628 (Korf's weekly hemshechim class) no longer carries Likkutei Sichos 24 and Vayelech from 19648 (`לקו''ש - Project Likutei Sichos`), and 19648 no longer the niggun genre from 19628. Lost along with them: the `hm_same_url` group 19352–19358 (seven items of one URL under `לקוטי תורה`, `לקוטי שיחות` and `חלק מהתוועדות ג תמוז`) now fills only from same-speaker or same-title members, so 19356 and 19358 lost `work:likkutei_sichos` and 19352 and 19357 now carry Likkutei Torah from their own speaker's copy. Which file is the real one needs a listen.
- **A listing moved off its author by an attribution override is still another speaker's listing (2026-12-18).** When `overrides/attributions.json` gives an HM item a speaker other than its HM author's (the listing names one speaker, the file is another's), its title describes the listing, not the shared file, so rule 4 takes it as a source only for a row with the same title, even though the override has made the two speakers one (`rec_facts.cluster_sources`, argument `moved`). Without this, reassigning 19648 to Korf would have copied its listing's Likkutei Sichos 24 / Vayelech facets onto Korf's own 19628. The moved row itself still fills from the file's own rows: 19952, now Korf's, takes `sec:sefer_hamaamarim:rayatz:5709` and its work from 19951 again, which is right for the file; 19648 takes 19628's `genre:niggun`, which is 19628's own (doubtful) genre. [docs/speakers.md](speakers.md).

**Works from the title (rule 4b).** HM's weekly shelf (29149) and "Trending" (56077) file a class under no work even when its title names one: ofen's 19965 `שיעור חדש! לקו''ת סוכות` (subtitle `ד''ה ביום השמיני שלח`). The title rule already read the work for pieces and sections; rule 4b writes it to `work` when the row has no work and no genre. Not on rows with a genre: a story about a sefer (`17 - The Printing of Tanya - Part 1`, `genre:story`) or a maamar whose opening words quote a book (`תניא אר"י זמנא חדא`) is not a class on it. Not on otzer rows: their titles name books in passing (`א חסידיש'ער געדאנק אויפן פרשה – פרשת דברים – בענין משנה תורה` is Devarim, not the Rambam), and rule 6 gives them their subject. `vocab/works.json` adds the abbreviation `לקו"ת` to Likkutei Torah (hand vocab, as `לקו"ש` and `אגה"ק` already are). **[V]** 118 rows: Tanya 95 (90 of them Reb Moshe Gourarie's `Tanya shiur` in 56077), Igeres HaKodesh 11 (Reb Leibel Altein's `שיעור שבועי - אגרת הקודש`), Kuntres Inyana 7 (Korf's weekly class), Torah Or 2, Likkutei Torah 1, Shaar HaYichud 1, Sefer HaMaamarim 1 (19985 `שיעור שבועי - המשכים לעיונא`). With the work, 19964 and 19965 get their pieces from their subtitles (`ושאבתם מים בששון`, `ביום השמיני שלח`) and `genre:maamar`. Rows with no work: 14,081 → 13,959.

### Row 24: parts of a talk from its file names (`title_part_method` `hm_file_part`)

Some HM talks are cut into files that all carry one title with no part marker: jacobson's `קרבן פסח ברוחניות` twice, `מהותה של גלות - האהבה הגדולה שבתוך הגלות` three times. Their file names number them: `01-15_pesach_korban_pesach_spiritually_reb_yossi_jacobson_id458_part_1`, `…_part_2`. When two or more HM items have the same title (spaces collapsed), no part marker in it, and file names that are one stem plus `_part_<n>` with distinct n (`rec_facts.file_part`), each gets `title_stem` = its title and `title_part` = n, method `hm_file_part`. **[V]** 33 rows, 12 talks: jacobson 11 (the 4 talks his site listed), Reb Zalman Gopin 11 (`פסח באור החסידות` …), Reb Yoel Kahn 6, 3 and 2 of two more speakers. Left: an item whose file name has `_part_1` and no sibling (3,261 such files) stays without a part: one file says nothing about an order.

## Gap 13: `class_kind`

`summary` / `supplement` / `course_part`, with `class_kind_method` (`rec_facts.class_kind`). `סיכום`, `Summation` or `Summary` in the title → `summary` (method `title`; **[V]** 114). `השלמות` → `supplement` (1: farkash 1013572). An HM event label segment that is exactly `סיכום` (`פרק ד · סיכום`, `סיכום`) → `summary` (method `hm_event_label`; 36). Otherwise a row of an otzer class of two or more parts, or an HM row with a `#n`/`Part n` title, is a `course_part` (method `class_parts`; 14,135). Null otherwise.

reb-zushe: 0 → 17 `summary` (16 otzer, plus HM 487 `סיכום - 1`). Also jacobson's 4 summations, ofen 6, wechter 4, gopin 3, and 108 of Reb Yoel Kahn's Tanya chapter summaries. The source has no field that says "summary", so the title and the category label are the only evidence. A row whose title says `סיכום` in another sense would be wrong; none was found in the 151.

## Gap 15: a farbrengen's occasion

`occasion` `{label, cal, method}` on rows with `genre:farbrengen`, and since 2026-12-23 `genre:chazara`, whose occasion is that of the farbrengen it reviews (all are HM). `hm_event.name` was null on 4,854 of 5,946 farbrengens: it holds what the label says *beyond* its date, and most labels are only a date (`סוכות ה'תשפ"ד`). Rule (`rec_facts.apply`): when the row has exactly one `cal` day or named-day sid, that subject's `label_he` (method `cal`, **[V]** 5,547: `יט כסלו`, `סוכות`, `פורים`), so the spelling variants of one day (`יט - כסלו`, `י״ט כסלו`) become one label and `cal` links it. Otherwise the event label less its Hebrew year (method `hm_event_label`, 160: `מוצ״ש פרשת נח`, `י״ב-י״ג תמוז`). A month name alone and a `month_parent` label (`חזרות מהתוועדות רבינו · ניסן`, a shelf, not an occasion) give none: **[V]** 239 farbrengens have no occasion, none of them on the 12 speaker sites.

Ofen: 82 of 85 had no `hm_event.name`; all 85 have an occasion. Every speaker site's farbrengen list: 0 without an occasion (reb-leibel 67, reb-fishel 40, farkash 22, kaplan 20, reb-meilich 13, jacobson 10 …). Where the label adds something to the date (`מלוה מלכה`), it stays in `hm_event.name`.

## Gap 16: the two sides of a taped lesson

`lesson` `{key, no, side, method}` from the HM audio file name (`rec_facts.lesson_of`), since no other field joins the two sides:
- `hm_file_lesson_side`: `149a_summation_of_the_tanya,_chapters_1-25_lesson_149,_side_a` (the lead `149a` must agree);
- `hm_file_lead_side`: a lead `NNNa_` alone (0 today);
- `hm_file_part_side`: `3-01c_igeres_hateshuva_chapter_1_…_part_2a`: the key is the file name without the running letter after `3-01` and without the side.

The key is prefixed with the item's first HM category, and a key is kept only when it has exactly one side `a` and one side `b`.

jacobson: 0 → 330 rows, 165 lessons (150 in series 55898 by lesson number, 15 in 56022 by chapter and part). Elsewhere 48 rows (24 pairs) of Reb Yoel Kahn's and others' Torah Or / Likkutei Torah tapes (`…_to01_part_1a` / `_1b`). Left unpaired: 222 `part_Na` files whose key has one side only, or more than two.

## Gap 17: smaller one-offs

- **Dead audio** (`audio_status`, method `hm_media_head`): HM answers 404 for the file (`../chassidus/data/hosting/media_head`). `dead` when no member of its duplicate cluster plays (**[V]** 100), `dead_has_copy` otherwise (1). jacobson's 9 Igeres HaTeshuva rows (2150–2154, 2156–2159) are `dead`. No other host has them in the data. (2155 is another speaker's, also dead.)
- **Bidi controls in titles** (`title_method`, `text_fields.clean_title`): U+200E/F, U+202A–E, U+2066–9 and U+061C are removed from `title` (method `strip_bidi`, **[V]** 24). reb-leibel 26703 was `U+202E שיעור שבועי - תניא U+2069`. Under a right-to-left override (U+202E) a part marker typed as it should look comes out reversed in the text: `זאת חוקת - תשכ"ט - 21#` is shown as `#12`. Those markers are restored (`strip_bidi_rlo_part`, 39), so their `title_part` and `part_no` now read. The source title is kept in `source_title`.
- **Two Rebbeim on one row** (`rebbe_method` `piece_owner`, `source_rebbe`): when a row lists more than one rebbe and its piece is owned by one of them, `rebbe` is that one. **[V]** 5: farkash's 4 rows of `ספר המאמרים פר"ת` (5680: their pieces and year section `sec:sefer_hamaamarim:rayatz:5680` are the Rayatz's; the Rashab tag came with the class's labels, and the fifth row of that year, spelled `תר"פ`, never had it) and wechter's 1045837 (`מאמר הרבי הרש״ב`, Maharash and Rashab). The 4 rows of the Rebbe's sicha on Shaar HaYichud keep both (no piece).
- **Sefer HaMaamarim and Melukat on one row**: decided and recorded in `data/vocab/work_relations.json`, relation `same_maamarim`. Melukat collects the Rebbe's maamarim of 5711–5752, which are also printed in his yearly Sefer HaMaamarim volumes (the fourth series, `sec:sefer_hamaamarim:rebbe`). Neither is a part of the other, so both tags are right and no `Subject.parent` joins the two works. A site may show Melukat beside or under Sefer HaMaamarim, never as a part of it. **[V]** 1,214 rows carry both (85 of reb-chaim-shalom's, series 1004111); every one is the Rebbe's (`rec_facts_work_relation_other_rebbe` 0, checked on each build).
