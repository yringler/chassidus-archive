# The readable R2 layout of chasidut.net's audio

Owner decision 2026-12-17: chasidut.net's audio in R2 (bucket `chassidus`, prefix `chasidutnet/`) sits in readable folders with readable file names, in English or simplified transliteration, in a structure of our own. A committed map in the data goes from the site's id to the key. This page says how that map is built. The copy itself, the staging keys and `upload.py relocate` are in [r2.md](r2.md).

- **The map:** `data/r2_layout/` (JSONL shards, key `items.key`, one row per item: 12,104), `data/r2_layout.json` (counts). Columns: [../data/README.md](../data/README.md#r2_layout-the-readable-r2-key-of-each-item).
- **Built by** `scripts/r2_layout.py`; tests `scripts/test_r2_layout.py`. The hand-made names are in `data/layout_names.json`.
- **Who reads it:** `upload.py` uploads a new item straight to its mapped key, and `upload.py relocate` moves an object from its flat staging key (`chasidutnet/audio/<id>.mp3`) to its mapped key with a server-side copy. Then `upload.py build` writes the new keys into `data/r2/`. Sites never build keys: they read `r2_key` / `public_url` from `data/r2/`.

```sh
python3 -I chasidut/scripts/r2_layout.py             # assigns keys to items with no row; prints the planned moves
python3 -I chasidut/scripts/r2_layout.py --dry-run   # the same, writes nothing
python3 -I chasidut/scripts/test_r2_layout.py
```

## The key

```
chasidutnet/audio/<speaker>/<work>/[<section>/][<series>/][<upload year>/]<position> - <title> (<id>).mp3
```

Examples, from the committed map:

```
Reb Chaim Shalom Deitch/Likkutei Amarim/Chapter 49/011 - Sefer Shel Beinonim Chapter 49 Part 2 5775 (8245).mp3
Reb Chaim Shalom Deitch/Tehillim/Chapter 88/009 - Tehillim Im Rashi Chapter 88 Pasuk 10 5778 (11423).mp3
Reb Chaim Shalom Deitch/Hayom Yom/Adar II/001 - Hayom Yom 3 Adar II (2269).mp3
Reb Chaim Shalom Deitch/Siddur im Dach/Mizmor L'Sodah/005 - Siddur im Dach Tefillas HaShachar Mizmor L'Sodah Part 5 (5056).mp3
Reb Chaim Shalom Deitch/Kuntres HaAvodah/Chapter 4/016 - Kuntres HaAvodah Chapter 4 Part 16 Shiur 38 (3861).mp3
Reb Chaim Shalom Deitch/Farbrengens/Kislev/030 - Farbrengen Chanukah Bishivas Oraisa Yaroshalim 5772 (4816).mp3
Reb Mendel Wechter/Likkutei Torah/Reeh/001 - Likkutei Torah Parshas Reeh DH Ani LeDodi Part 1 5777 (11132).mp3
Reb Sholom Ber Levin/Halacha/Hilchos - Various/083 - Hilchos Netilas Yadayim Shacharis - 6 (15302).mp3
Reb Yoel Kahn/The Rebbe's Maamarim/Arbaah Rashei Shanim (Maamar L'Tu B'Shvat)/001 - Maamar L'Tu B'Shvat DH Arba Rashei Shanim Hem 5731 Part 1 Rabbi (6969).mp3
Reb Yoel Kahn/Sefer HaMaamarim Melukat/Sefer HaMaamarim Melukat, Vol. 2 Kislev-Shevat/Margela B'Fumei D'Rava 5740/002 - Maamar the Rebbe DH Margela B'Fumei D'Rava Part 1 5740 (5417).mp3
Reb Zalman Gopin/Derech Mitzvosecha/Zechiras U'Mechiyas Amalek/003 - Derech Mitzvosecha Mitzvos Zechiras U'Mechiyas Amalek Part 3 (7342).mp3
Reb Shlomo Kaplan/Likkutei Sichos/Bein HaMetzarim/002 - Likkutei Sichos LeVein HaMetzarim Part 9 Parshas Devarim (14118).mp3
Reb Yekusiel Farkash/Halacha/Hilchos Shabbos/038 - Hilchos Shabbos Lehamis U'Lehakpi B'Shabbos Part 1 Rabbi (12903).mp3
Reb Noson Gurary/Torah Or/Vaera/001 - Torah Or Parshas Vaera DH VaYomer Go Rabbi Noson Gurary 5780 (13591).mp3
Reb Moshe Eliyohu Gourarie/Torah Or/Megillas Esther/001 - Torah Or L'Purim DH Yaviu Levush Malchus Part 3 - Rabbi Moshe (14637).mp3
Reb Leima Wilhelm/Likkutei Torah/Pekudei/001 - Likkutei Torah Parshas Pekudei DH Eileh Pekudei HaMishkan (12775).mp3
Reb Shabtai Slavaticki/Farbrengens/10 Shvat/002 - Farbrengen LeKavod 10 Shvat Rabbi Shabtai Slavaticki Part 2 (10900).mp3
Various Speakers/Farbrengens/10 Shvat/001 - Farbrengen 10 Shvat Im Rabbi R' Michal Vishatzaki Part 1 5772 (4195).mp3
Unknown Speaker/Yomim Tovim/Purim/002 - Clek62 (14636).mp3
Unknown Speaker/Shaar HaYichud VehaEmunah/2010-08-06 - Shaar HaYichud VehaEmunah (a50).mp3
```

(All under `chasidutnet/audio/`. Public URL: `https://chassidus.torahlearningtools.com/` + the key, percent-encoded per segment.)

### The levels

Each level reads a field of the data; the row records which rule gave it (`*_method`).

| Level | From | Method values (items of 12,104) |
|---|---|---|
| 1 speaker | `archive_ids.unified_speaker_id` → unified speakers `name_en` | `speaker_name_en` 11,339; `various` 109 (the site's "רבנים שונים" list, items `speaker_method` `site_teacher_list_various`) → `Various Speakers`; `unknown` 656 → `Unknown Speaker` |
| 2 work | the item's leaf work sid (`archive_ids.work`, the one no other listed work sits under) → `label_en`; else a topic sid its site category maps to (`subject_methods` `category_map`: `topic:halacha` Halacha, `topic:tehillim` Tehillim, `topic:tefila` Prayer) → `label_en`; else the category's hand name | `work_label` 6,548; `topic_label` 2,513; `category_hand` 3,035; `none` 8 (`Uncategorized`: videos 312 and 3137 and 6 audio items in no category) |
| 3 section | the item's most specific section (`archive_ids.section`) that sits under the folder's work → `label_en`, else `short_en`, else the hand table | `section_label` 4,577; `section_hand` 317; `none` 7,210 |
| 4 series | the item's series (`archive_ids.series_key`: the site's subcategory per speaker) → hand name by subcategory id; else the labels of the subcategory's own sids the folders above do not show; else its Hebrew name transliterated | `hand` 1,240; `sid_label` 3,302; `translit` 1,574; `translit_clash` 309; no folder: `repeats` 4,972, `category` 669, `none` 38 |
| 5 year | only in a leaf folder that would hold more than 500 files: the upload year (`items.added`) | `upload_year` 0: no folder needs it |
| file | `<series_pos, 3 digits> - <title> (<id>).mp3`; the upload day (`items.added`) instead of the position for the 38 items in no series; `a<id>` for the site's audio section | `file_prefix_method` `series_pos` 12,066, `upload_date` 38; `title_method` `translit_dict` 9,612, `translit_letters` 2,286, `latin` 206 |

**Why the levels are what they are.**

- *Work before category.* An item whose subjects name a work goes under that work, whatever site category it came from, so one work is one folder per speaker (`Or HaTorah` collects the Or HaTorah maamarim the site files under מאמרי חסידות). The test checks that each work sid has exactly one folder name.
- *Calendar days are series folders, not work folders.* The brief allowed calendar labels at level 2 for items with no work. They are one level down instead: a farbrengen for 19 Kislev is `<speaker>/Farbrengens/19 Kislev/`, a Yom Tov class `<speaker>/Yomim Tovim/Purim/`. At level 2 they would add dozens of day folders beside each speaker's works and split one site category (התוועדויות, 1,134 items) across them.
- *Topics at level 2* come only from the category (`category_map`), so `Halacha` and `Tehillim` hold the whole category. A topic set by a subcategory (`topic:shabbos` for הלכות שבת) names the series folder under it.
- *The series level is skipped* when it would repeat a folder above: `repeats` when every sid the subcategory sets (method `subcategory_map` or `subcategory_rule`, rebbe and genre sids left out) is the work or section already shown or one of their ancestors (a Tanya chapter subcategory under its chapter folder); `category` when the series is a whole category (`cat:` series keys: מיוחדים, the special selection, is one such, so `<speaker>/Specials/` holds the speaker's specials directly).
- *A series name from sid labels* joins the labels of the subcategory's own remaining sids in the order piece, section, parsha, calendar, topic, person, work, year; a year sid whose piece already carries it is left out. When two different subcategories under one parent folder would get the same label name (in 9 parent folders: הלכות שבת and its parts all map to `topic:shabbos`; several Hayom Yom months; maamarim of one piece in different years), those subcategories fall back to their transliterated names (`translit_clash`) so the site's series stay apart. This check looks at every item, assigned or not, so a re-run gives an item the same name.
- *File names start with the position* in the series (`series_pos`, upload order), not `part_no`: in 279 series `part_no` repeats (a series holds several maamarim, each with its own parts 1, 2, 3 …), so part-first names would not sort. The part is in the title (`חלק ג` → `Part 3`). The site id in parentheses keeps every name unique.

### Names: hand, labels, transliteration

| | Hand (`data/layout_names.json`) | From the data | Transliterated |
|---|---|---|---|
| Work folders | 29 category names (`categories`), used for 3,035 items | 6,548 work labels, 2,513 topic labels | none |
| Section folders | 23 sections with no English in unified (`sections`: 12 Derech Mitzvosecha mitzvos, 10 Siddur shaarim, Shir HaShirim of Likkutei Torah), 317 items | 4,577 `label_en` | none |
| Series folders (distinct speaker + parent + name) | 86 folders from 19 subcategory names (`subcategories`, by id: the largest series whose transliteration read badly or whose sid name clashed) | 803 | 274 `translit` + 25 `translit_clash` |
| File titles | 1,175 words and phrases (`words`) feed the transliteration | unified subject labels and speaker names feed it too | every title: 9,612 with every word from a table or a number, 2,286 with at least one word by the letter rule, 206 already Latin |

The letter rule is the fallback for 4,379 word occurrences (2,993 distinct words) of the titles and subcategory names, mostly names and rare words. Adding a word to `words` improves every new item; existing keys keep their names.

### Transliteration: one function

`r2_layout.Translit.text()`; tests in `test_r2_layout.py` `test_translit_text`, `test_translit_word`.

1. Quotes are unified (unified `norm.unify_quotes`), niqqud dropped, the text split into Hebrew words (with inner quote marks, as in ד"ה), Latin words and digits, `-` and brackets.
2. Per Hebrew word, the first rule that applies:
   - a Hebrew numeral right after a number word (פרק, חלק, סימן, אות, שיעור, מאמר, פסוק, דף, טור, שיחה, סעיף, מזמור …) → digits: `פרק לב` → `Chapter 32`;
   - the longest phrase (2+ words) of the tables: hand `words`, unified subject labels (`label_he` → `label_en` of parsha, calendar, topic, work, person, rebbe, genre, chumash rows), unified speakers (`name_he` → `name_en`, titles dropped: `יואל כהן` → `Yoel Kahn`); a day of Adar followed by ב is that day of Adar II;
   - a word with quote marks: a year (`תשמ"ה` → `5745`, archive_rules.bare_year) or a numeral (`ט"ו` → `15`); a lone letter → its number (`חוקת א` → `Chukas 1`), except ר (Reb);
   - a hand word (`שנת` is dropped: the year follows it);
   - a bare Hebrew year (archive_rules.bare_year: `תשעט` → `5779`);
   - a two-letter numeral under 100 (`יב` → `12`);
   - a known word behind a one-letter prefix ו ה ב ל מ ש כ ד (`לפורים` → `L'Purim`, `והחסידות` → `V'HaChassidus`);
   - else the letter rule `translit_word()`: ב כ פ ת are b k p t at the start of a word and v ch f s after it (Ashkenazi, as the archive writes `Toras`, `Igeres`); א and ע are `a`; ו is `v` at the start, doubled or after a vowel, else `o`; י is `y` at the start or after a vowel, `ei` doubled, else `i`; a final ה after a consonant is `ah`; two consonants in a row get an `a` between them. Right: `שלום` → `Shalom`, `תורה` → `Torah`. Wrong (no vowels in the text): `גופין` → `Gofin` (the hand table has `Gopin`), `מרחשון` → `Marachashon` before it was added.
3. Then `safe_segment()`: ASCII letters, digits, space and `- _ . , ( ) '` only (accents dropped, other characters to spaces, `/` and `\` to `-`), whitespace collapsed, no leading or trailing dot, space or dash, at most 80 characters cut at a word. It builds on gurari's and baras's `sanitize_segment` / `key_segment`, narrowed to ASCII.

Known weaknesses: the site's titles repeat the folders (`Likkutei Amarim/Chapter 49/011 - Sefer Shel Beinonim Chapter 49 Part 2`); they are kept whole so a file name stands on its own when downloaded. A truncated subcategory name loses its cut last word (`archive_rules.truncated`). `לג` before a month (ל"ג = 33, or ל + ג, "for the 3rd") reads as 33.

## Rules the build checks

`check_rows()` fails the build, and `test_r2_layout.py` `test_committed` re-checks the committed map, when any of these break:

- every item has a row; every key passes `r2keys.check_key` (under `chasidutnet/`, ends in `.mp3`, no empty, `.` or `..` segment, not under `catalog/`) and `r2keys.load_layout()` reads the map;
- keys are unique, also ignoring case (a download to a case-insensitive disk must not merge two files), and each ends with its site id;
- ASCII-safe characters only; each segment non-empty, at most 80 characters, no double spaces, no trailing dot or space; the whole key at most 300 characters (longest today: 220);
- a key is its folder columns joined, plus `file_name`;
- folders compare case-insensitively: the first spelling seen wins (`Folders`), so one folder never appears in two cases.

Removed items (items `status` `removed`) keep their rows and keys like any other: a row is never dropped.

## Stability and relayout

- **A key, once assigned, never changes.** (One exception: 12911's stub mp3 keeps the old key, and the audio made from its mp4 has a new one, ` from video` before the id; [r2.md](r2.md).) The build reads the committed `data/r2_layout/` and keeps every row as it is (key, folder columns, `layout_version`, `assigned` date). Only items with no row get keys: after a resync, the new items. Their folders reuse the existing spelling of any folder already in the map.
- Upstream changes (a speaker re-identified, a subcategory remapped, a better name in `layout_names.json`) change only keys assigned after them. To move existing objects, bump `LAYOUT_VERSION`, run `r2_layout.py --relayout` (assigns every key again), review the diff, then `upload.py relocate` and `upload.py build`.
- A leaf folder that grows past 500 files after its first files were assigned stays flat (its keys cannot move); it is listed in `r2_layout.json` `over_split_size_unsplit`. One that is already split by year keeps splitting. Today no leaf folder holds more than 213 files (`Reb Chaim Shalom Deitch/Or HaTorah`), so none is split.

## Counts (2026-12-17)

12,104 rows, `layout_version` 1. 77 speaker folders, 359 work folders, 1,790 leaf folders (median 2 files, largest 213; 1 over 200, none over 500). Largest leaf folders: `Reb Chaim Shalom Deitch/Or HaTorah` 213, `…/Derech Chaim` 169, `…/Specials` 135, `Reb Sholom Ber Levin/Halacha/Hilchos Shabbos - 39 Melachos` 111, `Reb Mendel Wechter/Specials` 108, `Reb Chaim Shalom Deitch/Kuntres Acharon/Siman 4/Lehavin Mah SheKasuv B'Pri Etz Chaim` 107. No key collisions; 309 items' series names fell back from sid labels to transliteration (25 folders in 9 parent folders). Planned moves when this map was first built: the 480 copies `data/r2/` recorded `ok`, and about 5,900 in the running upload's progress file, all from flat staging keys.
