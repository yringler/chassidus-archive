# Sections, sichos and piece labels (team 5, 2026-12-14)

This note covers data gaps 6, 7, 8 and 11 and two items of gap 17 in `sites/docs/integration-todo.md`:

- which section of a work a recording is on;
- how sections and pieces are labelled and ordered;
- the Likkutei Sichos sicha as a piece;
- some maamar pieces that came out wrong.

The rules live in three scripts, each with its rules in its docstring:

- `scripts/sections.py`: row sections, sections from the piece, and the subject columns `level`, `ord`, `ord_method` and `label_method`.
- `scripts/sichos.py`: the Likkutei Sichos sicha identity.
- `scripts/pieces.py`: piece labels, `rebbe`, `section`, `ord`.

The tests are in `scripts/test_sections.py`. Hand decisions are in `data/vocab/works.json`; its `about_sections` key lists the keys this work added. Hand decisions are also in `data/vocab/calendar.json` (`month` on a named day).

Every value derived here records how it was derived:

- recordings `section_method` ({section sid: method}), `piece_method` `ls_sicha`, and the flags `from_title:work` and `from_title:parsha`;
- subjects `label_method`, `level`, `ord_method`;
- pieces `label_method`, `label_en_method`, `rebbe_method`, `section_method`, `ord_method`, `volume_method` `ls_sicha`.

Counts are **[V]**: the build of 2026-12-14 compared with the committed data before it (510e07f).

## Why the data could not give these directly

The sources have no section, sicha or ordering fields.

- **HM** files a recording under a folder: `חלקים / חלק ט"ו / פרשת ויצא (ב)`. Sometimes the folder is a range, such as `פרק א - פרק ז` (all of Kuntres HaAvoda), and the class title names the chapter.
- **otzer** gives a topic term and a class title.
- **English uploads** have only a title.

So when a recording is on one chapter of a range, or on a particular sicha, that fact is in the title or the folder label and nowhere else. The pipeline reads it there, once, and writes a field. Sites read the field.

## 1. Row sections (gap 6)

`sections.refine` runs on the facets of each HM item and otzer class, after the title fill. Methods, in recordings `section_method`:

| method | rule | [V] rows | example |
|---|---|---|---|
| `title_narrow` | The folder is a numbered range and the title names a subset of it. Keep only the subset; never add a chapter the folder lacks. Not applied to the Rambam, and not when the row also has a named (front-matter) section of the work. | 63 (Kuntres HaAvoda 58) | `פרק ה - 4` (Kuntres HaAvoda folder `פרק א - פרק ז`) → `sec:kuntres_haavoda:5` |
| `title` | A division word anywhere in the title, for a work with `section_words`, when the row has no section of the work. Or a named part of a work in `title_sections`. (The opening-word rule, `text_fields.numbered_division`, runs earlier, in the subjects title fill, and records no `section_method`: see "Kuntres uMaayan: the maamar before the perek" below.) | 116 (row 24: +6 introductions); 104 in the build of 2026-12-18, the same before and after that day's fix |
| `file_range` | Row 24: a work with a Latin `section_words` entry whose HM file name gives a range holding every numbered section the row has: the rest of the range. | 10 rows (22 sids) | `סעיף א - #1`, file `…_seif_1-3_…` → se'ifim 2, 3 added | `Kuntres Inyono … (Seif 15-16)` → seifim 15, 16; `אור התורה שיר השירים ד"ה הגידה לי` → `sec:or_hatorah:shir_hashirim` |
| `ls_sicha` | Likkutei Sichos: the volume the title names, when the facets carry none or several. | 93 | `Likutei Sichos Chelek 27 (1) Bechukosei` → `sec:likkutei_sichos:v27` |
| `hemshech` | A Samach-Vav or Ayin-Beis recording placed on a maamar of `vocab/hemshechim.json` gets that maamar's section `sec:<work>:<maamar key>` (level `maamar`). | 1,508 | `המשך תרס"ו ד"ה כי עמך – חלק ד` → `sec:hemshech_samach_vav:ki_imcha` |

Since 2026-12-18 every maamar of `vocab/hemshechim.json` has its section subject and `ord`, whether or not an HM or otzer recording is placed on it (`sections.rid_sections`; test `test_rid_sections_every_vocab_maamar`). The one it added is `sec:hemshech_samach_vav:vayishlach` (וישלח יעקב, `ord` 12, 0 HM / 0 otzer rows): chasidut.net has three classes on it (Gopin's c-54d, c-54k, c-54w), which had no section to sit on and fell to the end of his series. 75 Samach-Vav sections and 43 pieces after it moved one place in `ord`; no recording changed. Subjects 4,631 → 4,632.
| `piece_vocab` | A Kuntres Acharon recording whose piece opens with words that `works.json` `piece_sections` lists gets that siman. | 14 | `קונטרס אחרון ד"ה הוכח תוכיח` → siman 9 |
| `piece_peer` | No section of the piece's work, and every other recording of the piece that has one has the same single numbered section. | 1 | `קונטרס אחרון ד"ה הנה לא טוב השמועה` → siman 8 |

`text_fields.numbered_division` now reads a ו after a number as "and": in `מאמר ג וד`, the `ד` is chapter 4, not part of the number 10. That case went from 1 wrong row to 0.

The title's numbers are read by `sections.division_anywhere`. A dash range is read whole (`פרקים י"ב-י"ד` → 12, 13, 14), and a second word with no dash and no ו is a word, not a number. So `פרק ד' "הוי גולה למקום תורה"` gives chapter 4, where the title fill had read chapters 4–21 of Pirkei Avos. The 15 subjects `sec:pirkei_avos:7`…`21` existed only because of that row, and are gone.

**[V]** Recordings with a section: 16,059 → 17,782.

| measure | before | after |
|---|---|---|
| Kuntres HaAvoda rows with more than one chapter (reb-chaim-shalom) | 58 | 0 |
| Kuntres HaAvoda rows with more than one chapter (reb-leibel) | 9 | 0 |
| hemshech rows with no section | 1,508 | 0 |
| Torah Or / Likkutei Torah rows with two sections and no level | 125 | 0 |
| Or HaTorah rows with no section of the work | 57 | 0 |
| Kuntres Acharon rows with no siman | 20 | 5 |
| Kuntres Inyana rows with no se'if | 23 | 0 |

The 5 Kuntres Acharon rows left are pieces (`דוד זמירות`, `ע"ח שער הנקודת`) that have no siman evidence.

What it gets wrong:

- A title naming a chapter that is really the class's part narrows wrongly. The front-matter guard catches `תניא סיכום על דף השער – פרק ב'`; other such titles may remain.
- Kuntres uMaayan rows naming two maamarim (`ג וד`) keep both (12 rows). This is right: they span two. Since 2026-12-18 two more do (`מאמר ג פרק ג - מאמר ד`, `מאמר ה פרק ג - מאמר ו`): 14 rows.
- Hadran se'ifim are not read (26 rows): their titles name no se'if.

### Kuntres uMaayan: the maamar before the perek (2026-12-18)

**What was wrong.** Reb Leibel's English Kuntres uMaayan course (series 56059, HM category 600, `/reb-leibel/courses/600/`) played perek-first: Mamar 1 Perek 1, Mamar 2 Perek 1, Mamar 3 Perek 1, Mamar 8 Perek 1, … then every Perek 2. The site was right to order by `placements.series_pos`, and `series_order.member_order` (`section_class_part`) was right to put the section first. The section was wrong. In `subjects.fill_from_title` the generic title rule (`extract_title`: `פרק|סימן|חלק|chapter|perek N`) ran first, and because `works.json` marks `kuntres_umaayan` `numbered`, it read `Mamar 7 Perek 1-2` as `sec:kuntres_umaayan:1` and `:2`. In this work section N is maamar N (owner decision 5, [maamarim.md](maamarim.md)). The opening-word rule (`section_words`, `text_fields.numbered_division`, already tested on `Mamar 7 Perek 1-2` → 7) only ran when no numbered section was set, so it never fired on these rows. The same happened on two Yiddish rows of 30673: `מאמר ג (קיצור פרק ב) - 1` got maamar 2, and `מאמר ה פרק ג - מאמר ו - 1` got maamar 3.

**The rules now.**

- `subjects.fill_from_title`: for a work with `section_words`, `numbered_division` runs before the generic rule; when it returns numbers they are the section and the generic rule is skipped. The opening division word names the section, and a later `פרק` / `Perek` is a part of it.
- `text_fields.numbered_division`: after the opening numbers, any other word (`פרק ג`, `(קיצור פרק ב)`) is a sub-unit and is skipped until the division word comes again; that word's number ends a range, as a title range does elsewhere (at most 20): `מאמר ה פרק ג - מאמר ו` → 5, 6; `מאמר ג פרק ג - מאמר ד` → 3, 4; `אות א - אות ב` → 1, 2 (it read 1 before).
- `sections.refine` `title_narrow` reads a `section_words` work's title with `numbered_division` too (its docstring already said so; the code used `division_anywhere`, which stops at the first other word and would have narrowed 5, 6 back to 5).
- **Source-backed section.** HM's English course has a folder per maamar, `Mamar 1` … `Mamar 8` (categories 56061–56068 under 56059), which mapped to nothing (`seg_type` `piece`, method `none`). The subjects fold now maps a label that is only a work's division word and its numbers (`text_fields.division_label`: `Mamar 3` → 3, `מאמר ב` → 2; not a range folder that repeats the word, `אות א - אות ו`, `מאמר א - מאמר ו`) under a work with `section_words` to that numbered section: `seg_type` `section`, `sids` `sec:kuntres_umaayan:N`, `subject_sources.method` `section_word` (tier A). The English rows now get the maamar from their folder, so the title fill no longer runs for them (their `from_title:section` flag is gone); the title rule above is the fallback for rows with no such folder (the Yiddish 30673).

Tests: `scripts/test_text_fields.py` `test_english` (`Mamar 1 Perek 2` → 1), `test_sub_unit` (the three titles above and more), `test_division_label`.

**[V] What changed** (build of 2026-12-18 against the committed data before it):

| measure | before | after |
|---|---|---|
| recordings whose `section` changed | | 22: 18 English (56059, rid 19566 included), 3 Yiddish (1233 → 3, 1234 → 3, 4, 1240 → 5, 6), 1 Etz HaChaim (1245 `אות א - אות ב` → 1, 2) |
| recordings that only lost `from_title:section` (section unchanged, now from the folder) | | 4 (11863, 11900, 11903, 11904) |
| `placements.series_pos` changed | | 28 (20 in 56059, 8 in 30673) |
| `subject_sources` rows with method `none` (`summary.json`) | 2,679 | 2,671 (the 8 `Mamar N` folders are `section_word`) |
| `subjects.hm_categories_piece` | 2,445 | 2,437 |
| Kuntres uMaayan rows with more than one maamar | 15 | 14 |
| series 56059 `end_section`, `sections_covered` | `:4`, 4 | `:8`, 8 |
| classes that break another's run in a series (`classes-courses.md` "Order inside a series") | 14 (12 in 56059) | 3 (1 in 56059) |

Nothing else moved: no change in `classes/`, `courses/`, `recording_facts/`, `pieces/`; `subjects/` changed only the counts and `hm_sources` of the eight Kuntres uMaayan maamar sections and the count of `sec:kuntres_etz_hachaim:2` (3 → 4, rid 1245). Etz HaChaim and Kuntres Inyana keep their sections, except 1245, which now carries both its אותיות.

56059 now plays in HM's own order of category 600 (`category_positions` 1–21), with rid 19566 (`Kuntres uMayon`, a duplicate of 11864 in folder `Mamar 1`, no position in it) at 7, the end of maamar 1. 30673 plays in its file order 1–22 (positions 11–19 were 13, 11, 12, 14, 19, 15, 16, 17, 18).

### Row 24 (2026-12-14): se'if ranges from file names, and introductions

Found while switching the sites to d1-13 (`sites/docs/integration-todo.md` row 24).

**`file_range`.** The Yiddish Kuntres Inyana sessions mostly carried one se'if, or a range's two ends: the title names `סעיף א` (Reb Shlomo Kaplan's 5781 class) or `סעיף א- ג`, which the title fill read as 1 and 3. The HM file name gives the range: `01-kuntres_inyono_shel_toras_hachassidus_seif_1-3_reb_shlomo_kaplan_5781_kuin04_part_1`. `refine` now takes the item's `file_name`: for a work whose `section_words` include a Latin word (Kuntres Inyana `seif`), the numbers after it (`sections.file_divisions`: `seif_1-3` → 1, 2, 3; `seif_18-19,_21` → 18, 19, 21; `seif_4_footnote_30` → 4) are added when they hold every numbered section the row already has. The added ones are `file_range`; the title's keep their method. **[V]** 10 rows, 22 se'ifim: Reb Yoel Kahn's 6 (`סעיף ח- יא` was 8 and 11, now 8–11), Kaplan's 3 (4063 `סעיף א` → 1–3, 4064 → 3–4, 4065 → 5–7) and Reb Shmuel Shor's 47590 (`Seif 18-19, 21`, the title rule read 18–19; 21 added). Left as they are: a file that disagrees with the title (Kaplan's 4071: title `סעיף טו`, file `seif_16`; 1 row), a chain the name does not resolve (`seif_14-19-21`: 14 and 19–21, or 14–19 and 21? 2184 keeps no se'if), and files with no se'if (Reb Shalom Charitonov's 14 and Korf's 7 Yiddish sessions). Hand vocabulary: none.

**Introductions.** The source names them; the vocabulary did not map the names (`vocab/works.json`, hand):
- Likkutei Amarim: `section_aliases` `הקדמה` → `הקדמת_המלקט`. HM files 10 categories `הקדמה` under the work (Yiddish library: Reb Yoel Kahn, Reb Shlomo Majeski, jacobson's 627, Reb Chaim Shalom Deitsch, Reb Mendel Perlow, …). The section's Hebrew label is now set in `section_labels` (`הקדמת המלקט`), since the commonest source label would otherwise become the bare `הקדמה`. `הקדמה` is also in `vocab/genres.json` `structural` (a folder word), which won before; now a structural label that the path's work lists in `section_aliases` is that work's section (`subjects.py` `fold`). **[V]** 16 rows. `title_sections` `author's forward` / `author's foreword` → `הקדמת_המלקט`: jacobson's English 11289, 11290 (`Author's Forward: Discovering Your Personal Path to G-d`, in HM's `Overview` folder with the course's historical and general overviews, which stay without a section: they are not part of the sefer).
- Shaar HaYichud VehaEmunah: `title_sections` `הקדמה` → `חינוך_קטן` (Chinuch Katan is the gate's introduction). **[V]** 3 otzer rows titled `שער היחוד והאמונה (הקדמה)` (baruch-wilhelm's 1006989, Reb Zalman Gopin's 1005221, 1005232). The title rule runs only when the row has no section of the work, so `הקדמה - פרק א` (already `הקדמה_פרק`) is untouched.
- Pirkei Avos: a new front-matter section `sec:pirkei_avos:הקדמה` (label הקדמה / Introduction, ord 1, before chapter 1): `section_aliases` `introduction`, `הקדמה`, `title_sections` the same. **[V]** 8 rows: baruch-wilhelm's 1008228 `הקדמה לפרקי אבות` and the 7 rows of Reb Gershon Avtzon's English `Introduction` folder, which HM lists under Pirkei Avos in each of its six months (`Introduction Kol Yisroel`, and two `Reb Chanaya ben Akashya` rows HM filed there, the mishna said after each chapter). That English label is new to the subjects' English named-section queue: one open `unmapped_label` review row (`lk:528305539637`) with this section as its suggestion. The owner confirmed it as it stands (2026-12-14, `overrides/subjects.json` `lk:528305539637`), so the review row is decided and the two Chananya rows (47529, 10153) stay under the Introduction by that decision.
- Derech Mitzvosecha (2026-12-24): `section_labels` has `ספירת_העומר` (Counting the Omer). No HM or otzer recording is on it, but 10 classes of chasidut.net and the @chassidus channel are ([follow-likkutei-torah.md](../../texts/docs/follow-likkutei-torah.md)), so `subjects.py` now makes a section of every slug in `section_labels`.
- Derech Mitzvosecha (2026-12-30): every class has its mitzvah. 105 classes on the derech-mitzvosecha site had none:

  | source | classes | why it was missed | now |
  |---|---|---|---|
  | dalfin | 74 | the import only read hand-made rules, which named the sefer and not the mitzvah | `title_mitzva` |
  | heichalmonsey | 12 | the same | `title_mitzva` |
  | greenwald | 11 | the hand-made rule missed other spellings ("d m tfila", "tfila") | `folder_map`: the whole folder is one run through שורש מצות התפלה, chapters 1 to 10 |
  | ytchassidus | 6 | three on Hallel and two on ושבתה הארץ read maamarim that had no id; one title says חמץ ומצה in other words | `transcript` |
  | chasidut | 2 | not on this sefer: the site filed them wrongly | `item_map`: Or HaTorah Balak (`cn:9693`), the Rebbe Rayatz's בשעה שעלה משה of 5706 (`cn:13965`, with its parts 1 and 3) |

  The title rule was in ytchassidus only and read Hebrew after the word מצות. It is now `mitzva_of_title` in `chasidut/scripts/archive_rules.py`, used by every source, and also reads the names in works.json `title_sections`, English spellings included. A title that names two mitzvos gets none. New sections: ברכת כהנים, ענין ההלל, ושבתה הארץ. `scripts/test_named_mitzva.py` fails while any class on the sefer, from any source, has no mitzvah.
- Derech Chaim (2026-12-15): a new front-matter section `sec:derech_chaim:הקדמה` (label הקדמה / Introduction, ord 1, before chapter 1; the chapters' `ord` move up by one), from works.json `title_sections` `הקדמה`, like Pirkei Avos. **[V]** 9 rows, all of Reb Chaim Shalom Deitch's series 1010447 (`דרך חיים שער התשובה הקדמה – חלק א'`…`ט'`, rids 1010447–1010455, method `title`); no other row changed. With no section, `series_order.py` put them after chapter 16 (`series_pos` 49–57); now they are 1–9, so the course opens with the Introduction. They leave the `no_section` transcript-priority queue (one entry, 9 rows of leverage).

### Row 27 (2026-12-15): Pirkei Avos mishnayos

Pirkei Avos sections stopped at the chapter (`sec:pirkei_avos:1` … `6`, and the Introduction `הקדמה`), so a series on one chapter could only play in HM's class order. Reb Gershon Avtzon's chapter 2 (series 51185, 18 rows) is two runs of the course one after the other: 10193–10202 and 6880 in mishna order (5780–5782), then 47507–47537 in mishna order (5783–5785).

**Where a mishna number is stated.** All 230 Pirkei Avos rows were surveyed (every row with `work:pirkei_avos`; no other row's title names Avos with a number):

- HM category paths: none. The six speakers' folders stop at the chapter (`Chapter 2`, `פרק ב`), the Introduction, a maamar or a date. otzer topic terms stop at the chapter (terms 607–612).
- HM file names: the structured source. `02-09_pirkei_avos_chapter_2_mishna_9_reb_gershon_avtzon_5780_paga03`, `chapter_1,_mishna_6_--_rabbi_laibel_altein_--_pirkei_avos`, `chapter_5,_mishna_12_&_16_--_…`, `…_mishna_8-9_…`, `01-pirkei_avos,_perek_2,_mishna_1_chelek_4_sicha_1_reb_yoel_kahn_lsa24`. They agree with every title that also states a number (0 disagreements).
- Titles: the last resort, for HM rows whose file name is a date (The Rebbe's sichos, `09-19-5722_…`) or has no mishna. English `Chapter 2 - Mishna 9`, `Mishnayos 3-4`; Hebrew `משנה ט`, `משנה יב, טז`, `פרק א' משנה ט`, and the abbreviation `פ"ב מ"ג`, `פ"ג מט"ו`, `פ"ד מ"יא`.
- otzer titles: an opening phrase of the mishna (`והוי דן את כל האדם לכף זכות`), never a number.

**The rule** (`scripts/sections.py` `subsections`, `file_subdivisions`, `title_subdivisions`; tests in `scripts/test_sections.py`). For a work with works.json `subsections` (only Pirkei Avos), after the other row-section rules:

1. Read the chapter and mishnayos from the HM file name (`chapter_<n>` or `perek_<n>`, then `mishna_<m>`, a range `8-9` or a list `12_&_16`). Method `mishna_file`.
2. Only if the file name states none, from the title. Method `mishna_title`. A Hebrew number is 1–29 in plain letters (`זו` is a word, not 13); the `מ"<n>` abbreviation counts only right after a `פ"<n>` chapter.
3. Chapter: the one the source states must be the row's chapter. If the row has no chapter, the stated one is added, with the same method (8 rows: 5644 from its file name; 8847, 8852, 8895, 8955, 9088, 9185, 9201 from their titles). If the source states none, the row must have exactly one chapter.
4. Each mishna must be within the chapter's count in works.json `subsections.counts`.
5. The row gets `sec:pirkei_avos:<chapter>:<mishna>` for every mishna the source names (a range carries each one, like Kuntres Inyana's `file_range`), and keeps its chapter.
6. Introduction rows are skipped.

**Numbering.** The sources use the common numbering, with 18, 16, 18, 22, 23 and 11 mishnayos in chapters 1–6. That is what `counts` holds (hand, works.json). Evidence for chapters 2 and 3: Avtzon's 3:18 and the highest chapter-2 number in any source, 15. Altein's and Charitonov's Hebrew titles put their opening words where the common numbering does: 1:6 `והוי דן את כל האדם לכף זכות`, 5:6 `עשרה דברים נבראו`, 5:12 `מהר לשמוע`, 5:16 `כל אהבה`, 5:20 `יהי רצון שיבנה`, 6:6 `האומר דבר בשם אומרו`. So do The Rebbe's: 1:9, 2:3, 3:11, 3:15, 4:6, 4:11, 5:16, 6:3. No source number exceeds its chapter's count.

**Subjects.** One section per mishna some row carries, under its chapter. **[V]** 87 sections (chapters 1–6: 12, 12, 17, 15, 20, 11). Columns:

- `level` `mishna`;
- `n` the mishna;
- `ord` its place among the chapter's mishnayos in the data, by `n` (`ord_method` `number`);
- labels `משנה ט` / `Mishna 9`, `label_method` `number`. The word comes from works.json `subsections.word`.

The chapter's own rows and counts are unchanged, except that the 8 rows above now count under their chapter. Subjects 4,385 → 4,472.

**Counts [V]** (build of 2026-12-15 against a033cec): 136 of 230 rows carry a mishna; 138 mishna tags, because two rows each name two mishnayos.

| speaker | `mishna_file` | `mishna_title` |
|---|---|---|
| Reb Gershon Avtzon (88) | 104 | 0 |
| Reb Leibel Altein (9) | 10 | 0 |
| Reb Shalom Charitonov (25) | 10 | 1 (3189: file `chapter_5_why_no_10_commandments`, title `משנה א- בעשרה מאמרות`) |
| Reb Yoel Kahn (8) | 1 (5644, Likkutei Sichos 4 on 2:1) | 0 |
| The Rebbe (87) | 0 | 10 |

**Declined: 94 rows.**

- 86 rows state no number:
  - otzer, 64 rows. baruch-wilhelm 13, Reb Leibel Altein 9 and Reb Shalom Charitonov 8 have opening phrases only. Reb Yoel Kahn 14 and Reb Chaim Shalom Deitch 7 are maamarim named by their opening words: `כל ישראל`, `על שלשה דברים` (1:2), `עשרה שיושבין` (3:6), `חמשה קנינים` (6:10); one is a sicha on chapter 2. Reb Mendel Wechter 13 are Likkutei Sichos on a chapter (`ליקוטי שיחות חלק י״ז פרקי אבות א׳`).
  - HM, 22 rows. Reb Yoel Kahn's maamarim, 15: `כל ישראל` is the mishna said before each chapter, which has no number; also `על שלשה דברים` and `עשרה שיושבין`. Reb Shmuel Shor's `ר' חנניא`, 3: the mishna said after each chapter. The Rebbe, 4: `בפרק"א פרק ד' "הוי גולה למקום תורה"` names the chapter only; 8117, 8963 and 9063 name neither.
- 8 Introduction rows: the 7 of Reb Gershon Avtzon's `Introduction` folder, and baruch-wilhelm's 1008228.
- The other refusals (a stated chapter that is not the row's, no chapter or two, a mishna past the chapter's count) catch nothing in today's data. The tests cover them.

Matching opening phrases to mishnayos would place most of the 64 otzer rows. That would mean reading the mishna's text, not a stated number, so this rule does not do it.

**What it gets wrong.** One row, as far as the titles show. The Rebbe's 9201, `פרק"א פ"ה מ"י עשרה ניסים נעשו לאבותנו בבית המקדש`, is placed at 5:10 because that is what its title states. In the common numbering that mishna is 5:5. The data keeps the source's number.

**Order.** `series_order.member_order` (`section_class_part`) used to take a row's first section in book order. A chapter's key is a prefix of its mishna's key, so the chapter always came first. Now a section that is an ancestor of another of the row's sections does not count (`most_specific`), so the mishna places the row. Within one mishna, rows are ordered by class, then `class_ord`, which is HM's order of the class. **[V]** 51185 now plays:

| series_pos | rid | mishna |
|---|---|---|
| 1 | 47508 | 2:1 |
| 2 | 47536 | 2:2 |
| 3 | 10193 | 2:3 |
| 4 | 47535 | 2:3 |
| 5 | 47509 | 2:4 |
| 6 | 10194 | 2:6 |
| 7 | 10195 | 2:9 |
| 8 | 10196 | 2:9 |
| 9 | 6880 | 2:9 |
| 10 | 10197 | 2:9 |
| 11 | 47507 | 2:9 |
| 12–14 | 10198, 10199, 47510 | 2:10 |
| 15 | 10200 | 2:11 |
| 16 | 10201 | 2:13 |
| 17 | 47537 | 2:14 |
| 18 | 10202 | 2:15 |

The other Avtzon chapter series changed in the same way: 51186, 51187, 51188, 51189 and 51191. Their spans now start and end on a mishna (51185: `sec:pirkei_avos:2:1` … `2:15`, 11 sections covered). No other series' `series_pos` or span changed. Three of The Rebbe's Pirkei Avos year courses (5738, 5739, 5742) swapped `course_ord`.

## 2. Subject columns (gap 7)

`sections.finish_subjects` runs over every subjects row in the subjects stage, and again in the pieces stage.

### `level`

On sections only:

- `volume`
- `rebbe`, `year`
- `book`, `parsha`
- `hilchos`
- `maamar`
- `front_matter`
- `named`
- the numbered section's level from `works.json` `section_level`: `chapter` by default; `siman` for Igeres HaKodesh and Kuntres Acharon; `os` for Etz HaChaim; `seif` for Inyana; `maamar` for Kuntres uMaayan.

Row 27 adds `mishna`: a Pirkei Avos mishna under its chapter (87 sections; works.json `subsections`).

**[V]** Sections with a level: 0 → 1,675 of 1,675 (chapter 1,165, maamar 113, hilchos 89, parsha 70, year 59, volume 43, siman 41, named 40, seif 21, os 18, book 6, front_matter 6, rebbe 4). Since then Derech Chaim's Introduction adds one front_matter section (above).

### `ord`, `ord_method`

`ord` is the row's place among the rows with the same `parent_sid`, from 1. `ord_method` gives the sort key. The order is:

1. `front_matter` first;
2. then `number`, `vocab`, `occasion` or `ext_ord`;
3. then `label`.

Within a parent, sections come before pieces.

**[V]** For sections: number 1,375, vocab 154, label 140, front_matter 6. For pieces: occasion 1,063, label 122, ext_ord 82. Every row has an `ord`.

Examples:

- Likkutei Amarim front matter: `דף השער`, `בלאט הקדמה`, `הקדמת המלקט`, `הקדמה פרק` get ord 1–4. Before, the sites' label sort put them at 55–58.
- Melukat volumes 1–6 get ord 1–6.

The sites data build now takes this `ord` for `Subject.ord` when it is present (`sites/packages/data/src/build.ts` sortKey).

### `label_he`, `label_en`, `label_method`

For sections, `label_method` is one of:

- `number`: formatted from `n` and the work's `section_word`, such as `פרק ד` / `Chapter 4` or `סימן ה` / `Siman 5`. The old label is kept in `aliases`.
- `volume`: such as `לקוטי שיחות חלק ט"ז` / `Likkutei Sichos, Vol. 16`. A volume's `n` is now set, and `short_*` is `חלק ט"ז` / `Vol. 16` with `short_method` `volume`.
- `vocab`: `section_labels`, `volume_labels` (Melukat 1–4 with their months), the hemshech vocabulary, front matter.
- `parsha`: Torah Or / Likkutei Torah sections, from the parsha names.
- `source`: as before.

**[V]** Sections: number 1,190, source 280, vocab 101, parsha 65, volume 39.

| measure | before | after |
|---|---|---|
| sections with no `label_en` | 199 | 49 |
| Likkutei Sichos volumes with `n` null | 35 | 0 |
| Likkutei Sichos volume labels naming a sicha | 20 | 0 |
| Etz HaChaim rows with `label_he` null | 18 | 0 |

- Kuntres HaAvoda chapters were labelled as ranges; they are now `פרק א` … `פרק ז`.
- Igeres HaKodesh mixed `פרק` and `סימן`; all 32 now read `סימן`.

## 3. The Likkutei Sichos sicha (gap 8)

`sichos.identity` reads a sicha's volume, occasion (parsha, day or Pirkei Avos chapter) and number from the facets first, then the title, then the folder labels. Each value records where it came from. The full rule is in the module docstring.

- The piece is `piece:likkutei_sichos:0:v<vol>_<occasion>[_<n>]`, placed with `piece_method` `ls_sicha`.
- Its subject row hangs under its volume section. Its labels are `חלק כ"ה - נח - שיחה ב'` / `Vol. 25 - Noach - Sicha 2`, with `label_method` `sicha`. It gets `volume` with `volume_method` `ls_sicha`.
- Rows with no Likkutei Sichos facet get `work:likkutei_sichos` from the title (flag `from_title:work`, 131 rows). Rows with no parsha get one from the title (`from_title:parsha`, 158 rows).

**[V]** 220 sicha pieces (16 before), on 530 recordings (27 before): HM 282, otzer 245.

| speaker | before | after |
|---|---|---|
| reb-fishel, 114 Likkutei Sichos rows: no work | 114 | 0 |
| reb-fishel: no volume | 87 | 0 |
| reb-fishel: no piece | 114 | 12 |
| kaplan, 42 rows: no piece | 40 | 1 |
| jacobson, 43 rows: no piece | 39 | 0 |
| wechter, 189 rows: no piece | 184 | 3 |
| wechter: no parsha or day | 74 | 13 |

Item 1045681 `ליקוטי שיחות חלק ב' – ח״י אלול` had volumes v2–v18; it now has v2 only.

A sample of 25 placements:

- 23 right, such as:
  - `ליקוטי שיחות חלק ט״ז שיחת כ״ד טבת` → `v16_04-24`;
  - `פרשת בראשית (ד) - #1` (HM folder `חלק ט"ו`) → `v15_bereishis_4`;
  - `Likutei Sichos Chelek 29 - Yom Kipur` → `v29_01-10`.
- 1 half right: `Likutei Sichos Chelek 28 Matos Masei` → `v28_masei`. A combined parsha takes its last name. (Since 2026-12-22 `v28_matos-masei`, by hand: section 7.)
- 1 wrong, 3 rows: `ליקוטי שיחות י״ט – אלול א׳` → `v19_12-19`. The title fill (`subjects.extract_dates`, before this work too) read the volume `י"ט` as the day of Elul, because normalizing drops the dash. (Fixed 2026-12-22, `v19_12_1`: section 7.)

## 4. Maamar pieces (gap 11)

| measure | before | after | how |
|---|---|---|---|
| item 1012800 | none | `piece:rebbe:5729:זאת_חוקת` | An otzer maamar class with no ד"ה takes its piece from the two or more words before the year (`sections.opening_before_year`; `piece_method` `title`). |
| item 1012944 | year 5711 | year 5731 | A ד"ה year wins over a folder year. |
| item 1013136 | 5712 | `piece:rebbe:5714:ונחה_עליו` | |
| `וירד` | two sids | one sid, `piece:rashab:5662:וירד_ה` | `ה` is read as `השם` in the word compare (`pieces.ABBREV`). |
| reb-fishel `כי תשמע` | two sids | `כי_תשמע_1` | A trailing shiur number is dropped in the compare. |

The farkash 5679 `החודש` / `זכור` classes became four sids. A one-word prefix join is now refused when the two sids' recordings fall on disjoint occasions (`Identity` `ctx_occ`).

Labels:

- A sid with no label is written back from a title's ד"ה (`pieces.label_from_titles`). For example, rayatz 5703 now reads `יו"ט של ר"ה`.
- Pieces with `label_en`: 0 → 303 (`sicha` 218, `vocab` 85).

New pieces columns:

- `rebbe_method`: every row is `owner`.
- `section` and `section_method`:
  - `parent` (577): the piece's parent subject is the section;
  - `recordings` (393): the section most of its recordings carry;
  - null (297).
- `ord` and `ord_method`, copied from the subject row.

Sid owners are unchanged (owner decision 4).

## 5. Named days (gap 17)

`calendar.json` gives one month to 10 named days:

- Shabbos Shuva and Aseres Yemei Teshuva: Tishrei;
- Shekalim, Zachor, Parah and HaChodesh: Adar;
- Shabbos HaGadol and the first days of Pesach: Nisan;
- Chazon and Nachamu: Av.

`subjects.parent_of` hangs such a day under its month.

**[V]** Named days with no parent: 16 → 6. The 6 left fall in more than one month, or their month is not certain.

## 6. Tehillim and section groups (2026-12-18)

For the chasidut.net ingest (R' Chaim Shalom Deitsch's 955 Tehillim classes, one per chapter: `../../chasidut/docs/archive-ingest.md`). `works.json` gained `work:tehillim` with two new keys, both read by `subjects.py` and `sections.py`:

- `section_count` (150): every numbered section 1..n is a subject, even before an otzer or HM row names it (`sec:tehillim:1` … `sec:tehillim:150`, level `chapter`, labels `פרק קיט` / `Chapter 119`).
  Derech Chaim has it too (16, 2026-12-27): chapters 10 and 11 are named by no source, and classes were found to read them by their transcripts ([../../texts/docs/follow-derech-chaim.md](../../texts/docs/follow-derech-chaim.md)).
- `section_groups` (`{level: book, groups: [{slug, first, last}]}`): named sections that hold runs of the numbered ones, the five books (`sec:tehillim:sefer_1` = 1-41, `sefer_2` 42-72, `sefer_3` 73-89, `sefer_4` 90-106, `sefer_5` 107-150), level `book`, labels from `section_labels` (`ספר ראשון` / `Book I`), order from `section_order`. A chapter's `parent_sid` is its book, so a site shows book → chapter from `parent_sid` without reading a label.

156 subjects were added (the work, 150 chapters, 5 books); no recording changed. One HM topic is labelled תהילים, which is now also the work's name: `subjects.py` keeps an HM topic that names both a topic and a work as the topic (an HM topic says what the item is about), so its 11 recordings keep `topic:tehillim` and gain no work.

## 7. Misfiled recordings (2026-12-22)

Matching our ids to the tables of contents of chabad.org and chabadlibrary.org brought up recordings under the wrong sefer, parsha, volume or sicha ([../../texts/docs/data-errors.md](../../texts/docs/data-errors.md) lists each). The folders and terms of the sources say what they say, so the facts had to come from somewhere else: the HM file name, the book the maamar is printed in, or, where neither rule nor field could tell, a hand decision with its reason. Tests: `scripts/test_sections.py`.

### Torah Or or Likkutei Torah

HM and otzer file the two under one shelf in places, and HM's folders put a few parshiyos in the wrong one.

| rule | from | [V] recordings | example |
|---|---|---|---|
| Pekudei is Likkutei Torah's: Torah Or ends its parshiyos at Vayakhel (`subjects.set_work`) | the folder's parsha | 11 | 102 `אלה פקודי - ג.` → `sec:likkutei_torah:pekudei` |
| Parshas Zachor is Torah Or's, printed in Tetzaveh (daf 84) | the folder's day | 4 | 2044 `זכור את אשר עשה לך עמלק` → `sec:torah_or:tetzaveh`; `sec:likkutei_torah:parshas_zachor` is gone |
| `hm_file_code`: the course code in the HM file name (`…_lt136-d`, `…_to51-d`) names the sefer; sections and piece move to it | `file_name` | 1 | 4034 `ראו כי ה' נתן לכם את השבת` → `sec:likkutei_torah:beshalach` |
| `hm_file_parsha`: the file name opens with its parsha (`03-Vayishlach - Vayomr Yakov …`); when the folders name that one and another, the file's stays | `file_name` | 2 | 26478, 47610 `ויאמר יעקב`: no longer also in Lech Lecha |

The code is a good witness: of the 873 recordings with one, 855 already agreed with their folders, 17 did not and were all misfiled, and one (83) had no sefer. Now all 873 agree. Two needed a hand decision (`overrides/recordings.json`): 83, which HM filed under neither sefer, and 26083, whose title says Likkutei Torah while its file name is Torah Or, Lech Lecha, daf 11. 47610's method shows on the recording; 26478 changed by the same rule, but its section was there already.

`verify.py` `check_tolt_pieces` guards the result. A maamar is printed in one place, so the recordings of one Torah Or or Likkutei Torah piece must agree on one parsha's section (the Chumash sections do not count; Sukkos and Shemini Atzeres do) and on one number in the title (`(א)`, `(הב')`, `(השלישי)`). A failure means two maamarim with one opening share a sid (split them in `overrides/pieces.json`) or a recording is misfiled. **[V]** 14 failures on the data from before 2026-12-22 (7 by section, such as מים רבים of Noach and Toldos; 7 by number, such as בהעלותך (א) and (ב)), 0 now. It cannot see a recording whose title and folder say nothing.

### Melukat: one edition

Sefer HaMaamarim Melukat was printed in six volumes, and later in four, by month. HM's folders are the four (`חלק א - תשרי-חשון`). otzer's term `חלק ה'` (its `litwork` field) is of the six. The same section `sec:sefer_hamaamarim_melukat:v3` therefore held two different books, and one maamar stood in two volumes.

The data keeps **the four-volume edition**: it is the one HM, chabad.org (by month) and chabadlibrary.org (four parts) use. The volume an otzer term gives is dropped (`sections.drop_title_volume`), and the recording takes the volume of its maamar in the four, from `pieces/` `volume` (`section_method` `piece_volume`, 1,156 recordings; `pieces.py`).

**[V]** Of the 1,283 otzer recordings with a volume, 912 changed volume, 325 were in the right one already, and 46 now have none. 29 otzer and 55 HM recordings without a volume got one, 6 HM recordings changed theirs and 5 lost it (copies of otzer recordings, which had passed the old one on). `v5` and `v6` are still subjects, because otzer has the terms, and no recording is in them.

- Right: 1002087 `זה היום תשמ"ב`, otzer's `חלק ג'` → v1 (Tishrei–Cheshvan).
- No volume: 88 Melukat recordings (otzer 46, HM 42) whose maamar has no Melukat volume in a list, such as `piece:rebbe:5741:פדה_בשלום`, which Melukat has twice.
- A title states no volume, so nothing on the page contradicts the section. otzer's own site still shows its old volume.

### Likkutei Sichos

| rule (`sichos.py`, `subjects.extract_dates`) | [V] recordings | example |
|---|---|---|
| `לקו"ש ח"ח` is volume 8; `ח"י אלול` stays the 18th of Elul | 2 | 2504, 2505: v16 → `v8_09-06` |
| a number set off by a spaced dash is not the day of the month after it, and a month with a number after it is an occasion | 3 | `ליקוטי שיחות י"ט – אלול א'` → `v19_12_1` |
| `שיחה י"ב י"ג תמוז` is the sicha of the 12th and 13th, not sicha 12 | 2 | `v4_10-12_12` → `v4_10-12` |
| a numeral right after the day's month is the sicha's number | 6 | `שיחת י"ט כסלו ב'` → `v20_03-19_2` |
| the last word of a parsha's name is enough: `תצא ג'` is כי תצא | 3 | 1045994–96 → `v29_ki_seitzei_3` |

Seven more are hand decisions in `overrides/recordings.json`, because the title itself is wrong or leaves out what the file name says: 25648 (title volume 28, file `29_devarim_shabbos_chazon`), 26521 and 26533 (title volume 25, which is on Bereishis only), 2176 (Acharon Shel Pesach), 49209 (Zos Chanukah), 47957 (Matos-Masei) and 25720 (file `29_teitzei_2`).

Not settled: 1045773–80, `חלק כ' י"ט כסלו` with no number, stay `v20_03-19`.

### The section of a piece

`pieces/` `section` is the section most of a piece's recordings carry. When two tied, as a parsha and its Chumash always do, the first name won, often the Chumash. Now the narrower one wins (`toldos`, not `sefer_bereishis`). With the changes above, 112 pieces changed section.

## Left open

- Hadran se'ifim (26 rows): there is no evidence in the titles.
- Kuntres Inyana: 4071 (title se'if 15, file 16) and 2184 (`seif_14-19-21`) need a listen.
- Kuntres Acharon (5 rows): see section 1.
- Maamar rows with no piece and no ד"ה:
  - wechter 25;
  - farkash 12;
  - reb-fishel 49.
- No English labels yet:
  - farkash pieces (81) and baruch-wilhelm pieces (127);
  - 49 sections.
- reb-zushe: 16 of 28 pieces have no `label_en`.
- Pirkei Avos (row 27): 64 otzer rows name their mishna only by its opening words, and 9201's 5:10 is 5:5 in the common numbering.
- Five HM `Likutei Torah` recordings whose opening has two maamarim, and the other rows under "Still open" in [../../texts/docs/data-errors.md](../../texts/docs/data-errors.md) (2026-12-22).
- Owners follow owner decision 4. A `rebbe` column was added; the sid owner was not changed.
