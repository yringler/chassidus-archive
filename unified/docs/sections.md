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
| `title` | A division word anywhere in the title, for a work with `section_words`, when the row has no section of the work. Or a named part of a work in `title_sections`. | 116 (row 24: +6 introductions) |
| `file_range` | Row 24: a work with a Latin `section_words` entry whose HM file name gives a range holding every numbered section the row has: the rest of the range. | 10 rows (22 sids) | `סעיף א - #1`, file `…_seif_1-3_…` → se'ifim 2, 3 added | `Kuntres Inyono … (Seif 15-16)` → seifim 15, 16; `אור התורה שיר השירים ד"ה הגידה לי` → `sec:or_hatorah:shir_hashirim` |
| `ls_sicha` | Likkutei Sichos: the volume the title names, when the facets carry none or several. | 93 | `Likutei Sichos Chelek 27 (1) Bechukosei` → `sec:likkutei_sichos:v27` |
| `hemshech` | A Samach-Vav or Ayin-Beis recording placed on a maamar of `vocab/hemshechim.json` gets that maamar's section `sec:<work>:<maamar key>` (level `maamar`). | 1,508 | `המשך תרס"ו ד"ה כי עמך – חלק ד` → `sec:hemshech_samach_vav:ki_imcha` |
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
- Kuntres uMaayan rows naming two maamarim (`ג וד`) keep both (12 rows). This is right: they span two.
- Hadran se'ifim are not read (26 rows): their titles name no se'if.

### Row 24 (2026-12-14): se'if ranges from file names, and introductions

Found while switching the sites to d1-13 (`sites/docs/integration-todo.md` row 24).

**`file_range`.** The Yiddish Kuntres Inyana sessions mostly carried one se'if, or a range's two ends: the title names `סעיף א` (Reb Shlomo Kaplan's 5781 class) or `סעיף א- ג`, which the title fill read as 1 and 3. The HM file name gives the range: `01-kuntres_inyono_shel_toras_hachassidus_seif_1-3_reb_shlomo_kaplan_5781_kuin04_part_1`. `refine` now takes the item's `file_name`: for a work whose `section_words` include a Latin word (Kuntres Inyana `seif`), the numbers after it (`sections.file_divisions`: `seif_1-3` → 1, 2, 3; `seif_18-19,_21` → 18, 19, 21; `seif_4_footnote_30` → 4) are added when they hold every numbered section the row already has. The added ones are `file_range`; the title's keep their method. **[V]** 10 rows, 22 se'ifim: Reb Yoel Kahn's 6 (`סעיף ח- יא` was 8 and 11, now 8–11), Kaplan's 3 (4063 `סעיף א` → 1–3, 4064 → 3–4, 4065 → 5–7) and Reb Shmuel Shor's 47590 (`Seif 18-19, 21`, the title rule read 18–19; 21 added). Left as they are: a file that disagrees with the title (Kaplan's 4071: title `סעיף טו`, file `seif_16`; 1 row), a chain the name does not resolve (`seif_14-19-21`: 14 and 19–21, or 14–19 and 21? 2184 keeps no se'if), and files with no se'if (Reb Shalom Charitonov's 14 and Korf's 7 Yiddish sessions). Hand vocabulary: none.

**Introductions.** The source names them; the vocabulary did not map the names (`vocab/works.json`, hand):
- Likkutei Amarim: `section_aliases` `הקדמה` → `הקדמת_המלקט`. HM files 10 categories `הקדמה` under the work (Yiddish library: Reb Yoel Kahn, Reb Shlomo Majeski, jacobson's 627, Reb Chaim Shalom Deitsch, Reb Mendel Perlow, …). The section's Hebrew label is now set in `section_labels` (`הקדמת המלקט`), since the commonest source label would otherwise become the bare `הקדמה`. `הקדמה` is also in `vocab/genres.json` `structural` (a folder word), which won before; now a structural label that the path's work lists in `section_aliases` is that work's section (`subjects.py` `fold`). **[V]** 16 rows. `title_sections` `author's forward` / `author's foreword` → `הקדמת_המלקט`: jacobson's English 11289, 11290 (`Author's Forward: Discovering Your Personal Path to G-d`, in HM's `Overview` folder with the course's historical and general overviews, which stay without a section: they are not part of the sefer).
- Shaar HaYichud VehaEmunah: `title_sections` `הקדמה` → `חינוך_קטן` (Chinuch Katan is the gate's introduction). **[V]** 3 otzer rows titled `שער היחוד והאמונה (הקדמה)` (baruch-wilhelm's 1006989, Reb Zalman Gopin's 1005221, 1005232). The title rule runs only when the row has no section of the work, so `הקדמה - פרק א` (already `הקדמה_פרק`) is untouched.
- Pirkei Avos: a new front-matter section `sec:pirkei_avos:הקדמה` (label הקדמה / Introduction, ord 1, before chapter 1): `section_aliases` `introduction`, `הקדמה`, `title_sections` the same. **[V]** 8 rows: baruch-wilhelm's 1008228 `הקדמה לפרקי אבות` and the 7 rows of Reb Gershon Avtzon's English `Introduction` folder, which HM lists under Pirkei Avos in each of its six months (`Introduction Kol Yisroel`, and two `Reb Chanaya ben Akashya` rows HM filed there, the mishna said after each chapter). That English label is new to the subjects' English named-section queue: one open `unmapped_label` review row (`lk:528305539637`) with this section as its suggestion. The owner confirmed it as it stands (2026-12-14, `overrides/subjects.json` `lk:528305539637`), so the review row is decided and the two Chananya rows (47529, 10153) stay under the Introduction by that decision.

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

**[V]** Sections with a level: 0 → 1,675 of 1,675 (chapter 1,165, maamar 113, hilchos 89, parsha 70, year 59, volume 43, siman 41, named 40, seif 21, os 18, book 6, front_matter 6, rebbe 4).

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
- 1 half right: `Likutei Sichos Chelek 28 Matos Masei` → `v28_masei`. A combined parsha takes its last name.
- 1 wrong, 3 rows: `ליקוטי שיחות י״ט – אלול א׳` → `v19_12-19`. The title fill (`subjects.extract_dates`, before this work too) reads the volume `י"ט` as the day of Elul, because normalizing drops the dash.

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
- The 3 wrong `אלול א'` rows (section 3).
- Owners follow owner decision 4. A `rebbe` column was added; the sid owner was not changed.
