# The Drive catalog

This page explains how the Gurari Google Drive folder is laid out, how `scripts/build_catalog.py` turns the crawl into `data/catalog/`, and what is odd in the data. The numbers are from the crawl of 2026-12-10. Column definitions are in [../data/README.md](../data/README.md).

[V] marks a fact checked against the crawl. [E] marks an inference or estimate.

## What is in the Drive

The shared root holds 11 top-level folders, which the catalog calls **collections**. Below them are 96 more folders and 679 files, 16.74 GB in all (15.59 GiB) [V]. 670 files are MP3 and 9 are WAV [V]. Every file is a recorded class; two filenames name the teacher as "R' Moshe Gurary" / "הרב משה גוראריה" [V].

The collection name usually says the language and the audience, separated by ` - `. The next level down is the work or maamar being learned. The folder that holds the files is one class series, and the files in it are numbered shiurim.

| Collection | Files | Series folders | GB | Drive dates | What it holds |
|---|---:|---:|---:|---|---|
| `אידיש - היכל מנחם מונסי` | 187 | 22 | 5.46 | 2019-06 to 2024-08 | Yiddish classes at Heichal Menachem, Monsey: Tanya (Likkutei Amorim, Shaar Hayichud, Igeres Hateshuva, Igeres Hakodesh 26), Derech Mitzvosecha, Torah Or, Likkutei Torah, the Rebbe's maamarim and sichos, a Moadim folder |
| `תניא - אנגלית` | 161 | 4 | 2.65 | 2020-11 to 2026-10 | English Tanya: `1. Likkutei Amorim` (46 numbered shiurim to perek 17, then 97 unsorted recordings and 11 loosely sorted ones), `3. Igeres Hateshuva` (7). There is no `2.` folder |
| `אנגלית - אנ''ש - גירסא` | 127 | 27 | 1.82 | 2019-06 to 2025-06 | English "girsa" (reading) classes for Anash, one folder per maamar of the Rebbe, plus two Likkutei Sichos |
| `אנגלית - אנ"ש - עיון` | 121 | 22 | 3.05 | 2019-12 to 2026-06 | English "iyun" (in-depth) classes for Anash: Hemshech 5666 in two passes (the first, and a 5784 re-run) plus a review series, Shaar Hayichud, and `תורת רבינו` (the Rebbe's maamarim) |
| `אידיש - ישיבה` | 43 | 8 | 0.91 | 2019-06 to 2022-10 | Yiddish yeshiva classes on maamarim, Hemshech Pesach 5709, Hemshech 5666 (first maamar) |
| `גמרא` | 12 | 1 | 0.66 | 2026-08 | Bava Basra 2a–2b |
| `פרוייקט לקוטי שיחות` | 11 | 4 | 0.44 | 2020-04 to 2020-08 | Four Likkutei Sichos, each folder name ending `. אנגלית` |
| `תרס"ו - נייאק - אידיש` | 9 | 1 | 1.52 | 2022-08 to 2022-09 | Nine WAVs of Hemshech 5666, Yom Tov Shel Rosh Hashana, recorded in Nyack |
| `אנגלית - ישיבה` | 5 | 2 | 0.14 | 2020-05 to 2023-09 | English yeshiva classes: one maamar, one sicha |
| `אידיש - אנ"ש` | 2 | 1 | 0.07 | 2023-01 | Yiddish class for Anash on Basi Legani 5723 |
| `שונות` | 1 | 1 | 0.02 | 2020-06 | One file, `Reshimas HaMenorah.mp3`, directly in the collection folder |

All counts and sizes in this table are [V]. The descriptions of the content are read off folder names [V], except the English glosses, which are mine.

By language: 425 files are English (8.09 GB), 241 Yiddish (7.97 GB), and 13 have no language in their path (0.68 GB) [V]. By audience: אנ"ש 250 files, קהל 187, ישיבה 57, no audience 185 [V].

The same maamar is often taught in several collections. For example `ונחה עליו תשכ"ה` has series in four places (Monsey, yeshiva, girsa, iyun), and `אשה כי תזריע תשכ"ה` in three. The `book` column is normalized so these can be grouped.

## How each field is computed

The script reads only the Drive crawl and the size probe (captures that are not committed; how to recapture them, and what they held on 2026-12-10, is in [../raw/README.md](../raw/README.md)), so the same crawl always gives the same output, byte for byte [V: ran it twice and compared checksums; also after the move to sharded JSONL, where the reassembled rows matched the old `files.json`/`series.json` exactly].

- **Paths.** `drive_path` is rebuilt from the parent chain of names, not taken from the crawl's `path` field, so that a name containing `/` cannot split a segment. Each segment is sanitized the same way as the R2 keys. No name in this crawl needed any change [V].
- **`drive_modified`.** Drive's folder view gives `M/D/YY` for older items and `Mon D` for items changed in the current year. `Mon D` is placed in the crawl's year, or the year before if that would be after the crawl date. A bare time (Drive's format for today) would become the crawl date; none occur. 132 files show a 2026 date [V]. This is Drive's modification time, which is usually the upload time, not the recording date.
- **`language`.** The first folder on the path containing `אידיש` gives `yi`, `אנגלית` gives `en`, `עברית` or `לשון הקודש` gives `he`. The collection is checked first, then deeper folders; this is how `פרוייקט לקוטי שיחות` gets `en` from its subfolders.
- **`audience`.** From the collection name: `אנ"ש` (written `אנ"ש` in one collection and `אנ''ש` in another; both map to `אנ"ש`) or `ישיבה`. Heichal Menachem Monsey gets `קהל`, since it is a shul class open to the public [E].
- **`track`.** `עיון` or `גירסא`, from the third part of the two `אנגלית - אנ"ש` collection names.
- **`venue`.** `היכל מנחם מונסי` or `נייאק`, from the collection name.
- **`subject` and `book`.** Rules are tried in this order against the folder path, with `''` read as `"`:
  1. `Likkutei Amorim`, `לקוטי אמרים` or `תניא - סיכום` → `תניא` / `לקוטי אמרים`
  2. `לקוטי שיחות` or `לקו"ש` → `לקוטי שיחות` / `לקוטי שיחות חלק <volume>`
  3. `Igeres Hateshuva` or `אגרת התשובה` → `תניא` / `אגרת התשובה`
  4. `אגרת הקודש` → `תניא` / `אגרת הקודש`
  5. `שער היחוד והאמונה` → `תניא` / `שער היחוד והאמונה`
  6. collection `גמרא` → `גמרא` / tractate in Hebrew (`Bava Basra` → `בבא בתרא`)
  7. a `מועדים` folder → `מועדים`, no book
  8. `דרך מצותיך`, `תורה אור`, `לקוטי תורה` → `מאמרים` / that sefer
  9. `המשך תרס"ו`, or a collection starting `תרס"ו` → `מאמרים` / `המשך תרס"ו`
  10. collection `שונות` → `שונות`, no book
  11. a leaf folder starting `הדרן` → `הדרנים` (the Rebbe's hadranim), `book` the folder name without its trailing `(…)`: `הדרן על הרמב"ם תשמ"ו` (9 files; until 2026-12-10 they fell to rule 12 as `מאמרים`)
  12. anything else → `מאמרים`, and `book` is the leaf folder name with a leading `N. `, a leading `ד"ה` and a trailing `(…)` removed. These 226 rows carry `subject` in `inferred_fields`.

  One alias is applied: `ונחה תשכ"ה` → `ונחה עליו תשכ"ה`.
- **`series`.** The name of the folder the file sits in, unchanged.
- **`part_number` and `part_ref`.** The filename stem is matched against, in order: `Shiur N` / `שיעור N` / `שעור N` (any case, space optional), a bare number (`7.mp3`), and `… MG N` (the later Igeres Hateshuva files). Whatever follows the number, with one pair of outer brackets removed, is `part_ref`. Nothing else is treated as a number: `3 Matzos & 4 Cups`, `Perek 49 (1)` and `Perokim 1-12` get no `part_number`.
- **`recorded_date`.** Only from `SoundRecord-YYYY-MM-DD-HH-MM-SS` names (the phone-recorder files in the unsorted Tanya folder).
- **`perek`.** Tanya books only. From the file name first (`Perek 7 (2)` → 7, `Perek 3 (2). Perek 4 (1)` → `3-4`, `Perokim 1-12`, `סיכום תניא - פרקים יח-כה` → `18-25`), then the folder name (`אגרת הקודש סימן כו` → 26, `שיחה על שער היחוד והאמונה פרקים ד-ה` → `4-5`; `פרקים יח ואילך` "from 18 on" gives none). A Hebrew numeral counts only in its canonical spelling (`כו`, `טו`), so `פרק זה` is no chapter. 141 files get it this way [V]. Then, for a file whose name has none, the chapter of its tier A/B match in the HM crosswalk (`data/crosswalk/hm/`: the last segment of the HM category path, `… / תניא - שער היחוד והאמונה / … / פרק ז`, or the HM title `פרק ז - #4`), only when that path names the same Tanya book: 36 files, all 33 Monsey Shaar Hayichud `Shiur N` and three Monsey `Igeres HaTeshuva MG 16-18`, with `perek` in `inferred_fields`. Where a file name and its HM match both give a chapter they agree in all 52 cases [V], which is why the crosswalk is trusted for the rest. Still without a chapter: the 97 phone recordings of `פרקים יח ואילך - עוד לא מסודר`, `MG 19-21` (not matched to HM) and `Chinuch Kotton` (the introduction; it gets a named section in `u_section`).
- **`hebrew_date` and `taught_year`.** `hebrew_date` is a Hebrew date or year the file name gives for the class, as written: `23 Shevat 5782` (the `MG` files), `9 Nissan 5782` and `11 Nissan 5782` (the Pesach talks), `5779` from `(5779)`. `taught_year` is its year, or else a bracket holding only a Hebrew year, 5700 or later, on the file or any folder (the deepest wins): `(ה'תשפ"ד)` 5784 on the 9 files of `תרס"ו - על הסדר (ה'תשפ"ד)`, `(תשפ"ו)` 5786 on 7, `(תש"פ)` 5780 on 1. 26 files have one [V]. Years are read with unified's `norm.find_year`, so its guards apply (`ת"ר` + word, quoted ת-words, `תומ"צ` are not years), and only a whole bracket counts, so `(1-3)` or a maamar's own year in a folder name never does. Per rule B3 the maamar's year stays in `book` (and goes to `u_year`); a re-teach year is only ever a teaching year. The SoundRecord dates are Gregorian and are not converted. A full `hebrew_date` (day, month, year) is converted to the Gregorian `class_date` (see `../data/README.md#derived-columns`).
- **`title`.** `<series> - שיעור N (<part_ref>)`, with a leading `N. ` stripped from the series name. A SoundRecord file becomes `<series> - Recording YYYY-MM-DD HH:MM`. Any other unnumbered file becomes `<series> - <filename stem>`, or just the stem when the file sits directly in a collection.
- **R2 key.** Only normalized audio goes to R2, at `gurari/audio/<drive_path with .mp3>`; originals stay in Google Drive. A row whose audio key would collide gets ` [<8-char drive id>]` before `.mp3`, and the flag `duplicate_name`. The script asserts the key column is unique. All 679 files get an audio key, since all are named `.mp3` or `.wav`.

## Links to unified

Each file and series row carries the ids of `../unified/`'s subject concepts (sids) in eight columns named after unified's facets: `u_rebbe`, `u_work`, `u_section`, `u_parsha`, `u_cal`, `u_year`, `u_genre`, `u_piece` (unified's `rebbe`, `work`, `section`, `parsha`, `cal`, `year`, `genre`, `piece_sid`). Several sids are joined with `;`. Our Hebrew labels (`subject`, `book`, `series`) are not renamed; the links sit beside them. unified's other facets (`chumash`, `topics`, `persons`) are not emitted. The speaker needs no column: every file is by unified speaker 73 (`unified_speaker_id` in `sync.json`).

**Method.** `scripts/build_catalog.py` calls `../drive-sync/scripts/unified_link.py` after the overrides are applied (so a corrected `book` maps; a `u_` column set in `overrides.json` is kept). It reads `data/unified_map.json`, a hand-made map of our 57 distinct `subject|book` values (`לקוטי שיחות|*` for every volume), 22 series names and 7 file names (the `מועדים` talks) to sids, and unified's vocabulary read-only: `unified/data/vocab/` (a work's parent, author and genre; the rebbes' years) and `unified/data/subjects/` (every sid unified knows), with `unified/scripts/norm.py` and `subjects.py` imported read-only for `find_year`, `norm`, `years_in` and `piece_sid`. Then per row:
- **Works** get their parents (`work:tanya/shaar_hayichud` adds `work:tanya`).
- **Year.** For a maamar, the map names the label to read it from (`book`): unified's rule B3, the first year after `ד"ה`, else the first year. `באתי לגני תשי"א` → `year:5711`, `המשך תרס"ו` → `year:5666`.
- **Rebbe.** Explicit in the map, else the author of the most specific work (`works.json`), else the rebbe of the year (`rebbes.json` years: 5706 and 5709 → `rebbe:rayatz`, 5675 and 5666 → `rebbe:rashab`, 5711 on → `rebbe:rebbe`).
- **Genre.** Explicit (`genre:maamar` for every maamar heading), else the most specific work's genre walking up its parents (Likkutei Sichos → `genre:sicha`, Torah Or → `genre:maamar`, `kuntresim/…` → `genre:maamar`).
- **Piece.** unified's own `piece_sid(owner, year, text)`: owner the rebbe of the year, else the single most specific work (`piece:rebbe:5711:באתי_לגני`, `piece:rashab:5666:יום_טוב_של`, `piece:torah_or:0:יביאו_לבוש_מלכות`). From `book` for the Rebbe's maamarim and the hadran, from the series name for the Hemshech 5666 maamar folders and the Torah Or / Likkutei Torah folders. Per rule B6 an English label (`1. Yom Tov Shel Rosh Hashana 5666`) gets no piece id; `המשך פסח תש"ט` (several maamarim) and the summary folders get none.
- **Section.** `perek` N of a Tanya book → `sec:tanya/<part>:N`; the volume of `לקוטי שיחות חלק יד` (gematria) → `sec:likkutei_sichos:v14`; `Chinuch Kotton` → `sec:tanya/shaar_hayichud:חינוך_קטן`; named sections from the map (`sec:derech_mitzvosecha:אחדות_השם`, `sec:torah_or:megillas_esther`, `sec:likkutei_torah:balak`).
- **Parsha and calendar** come only from the map: the Likkutei Sichos folders (`תזריע`, `חוקת`, `נשא`, `ואתחנן`, `ברכה - שמחת תורה`, `ראש השנה`), the Torah Or / Likkutei Torah maamarim, and the seven `מועדים` talks (`Rosh Hashana` → `cal:01-01`, `Lag Baomer` → `cal:08-18`, `Purim` → `cal:06-14`, the Pesach talks → `cal:07-15`, `Aseres Yemei Teshuva` → `cal:aseres_yemei_teshuva`). A class's teaching date is not put in `u_cal`.

Every sid but a piece id must exist in unified: a sid in the map that does not fails the build, and a derived one that does not is dropped and printed (`unified gap: …`). The build asserts no emitted sid is invented.

**Fill rates** (679 files) [V]: `u_rebbe` 658, `u_work` 444, `u_section` 239, `u_parsha` 32, `u_cal` 20, `u_year` 302, `u_genre` 357, `u_piece` 295 (48 distinct). Series (93): `u_rebbe` 90, `u_work` 41, `u_section` 15, `u_parsha` 7, `u_cal` 5, `u_year` 63, `u_genre` 77, `u_piece` 62.

**Checked against unified.** For the 262 files matched to an HM item, our sids were compared with that item's row in `unified/data/recordings/` [V]: no conflicting rebbe, year or genre. Ours are usually equal or a superset (unified's English "Trending" items carry no facets at all). The differences: unified files several Rebbe maamarim under `work:sefer_hamaamarim_melukat` (we name no book for them); `כי ישאלך תשל"ח` is `…:כי_ישאלך_בנך` there (HM's longer title) and `…:כי_ישאלך` here; HM writes `תשל'א` with one geresh, which unified's `find_year` does not read, so its `ארבעה ראשי שנים הם` piece is `piece:sefer_hamaamarim_melukat:0:…` while ours is `piece:rebbe:5731:…`; and `שיחה על שער היחוד והאמונה פרקים ד-ה` is a Likkutei Sichos vol. 21 sicha in HM, which we keep under Shaar Hayichud ch. 4–5 with `genre:sicha` and `rebbe:rebbe`.

**Gaps** (no sid in unified's vocabulary, left empty):
- `year:5675` (`ד"ה ויהי הענן תרע"ה`, 5 files): unified has year sids only for years it has seen. Its piece id `piece:rashab:5675:ויהי_הענן` and `rebbe:rashab` are set.
- Gemara (`גמרא/Bava Basra`, 12 files): no work, genre or section.
- `Teshuva.mp3` (`מועדים`): a topic (`topic:teshuva` exists), but no `u_topics` column is emitted. HM files its copy under `עשרת ימי תשובה` (tier B).
- `Reshimas HaMenorah.mp3` (`שונות`): `work:reshimos` exists, but that the talk is on the Rebbe's reshima is not confirmed.
- Hemshech 5666 has no section sids in unified; its maamarim are piece ids only.
- `לקו''ש חלק יט אגה''ת שיחה ב`: volume 19 is set; which parsha `אגה"ת` refers to is not known.
- `hadranim` has no genre in `works.json`, so the hadran's `u_genre` is empty.

**ID3.** The sync tags each MP3 with `title`, `artist` (from `sync.json`), `album` (`{series_clean}`, else `{collection}`), `track` (`part_number`), `date` (`recorded_date`), `language` and `comment` (`drive_url`) (`drive-sync/scripts/sync.py` `tags_for`, `project.py` `album`). None of the new columns, nor the `subject`/`inferred_fields` changes, feed a tag: recomputing the tags of all 679 rows before and after gives 0 changes [V], so the next sync retags nothing.

## Taxonomy decisions and doubtful cases

- **Monsey audience.** `היכל מנחם מונסי` is a venue, not an audience. I set `audience = קהל` and kept the venue in `venue` [E].
- **Nyack.** The Nyack collection names no audience. Its nine WAVs are the originals of the nine MP3s in `אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו`: each WAV is 11.020–11.022 times the size of the MP3 with the same shiur number, which is the ratio of CD-quality PCM to 128 kbps MP3, and the MP3s were uploaded ten days after the last WAV [V for the sizes and dates, E for the conclusion]. So I set `audience = ישיבה` and marked it in `inferred_fields`. That also suggests the `אידיש - ישיבה` classes are given in Nyack [E].
- **No language.** `גמרא` (12 files) and `שונות` (1 file) say nothing about language. Their filenames are in English transliteration, but so are Yiddish classes (`Shiur 1.mp3`), so that proves nothing. Left empty and flagged `no_language`.
- **No audience.** `תניא - אנגלית`, `פרוייקט לקוטי שיחות`, `גמרא` and `שונות` name no audience. Left empty.
- **"Maamarim" as default.** Folders that match no rule are maamarim of the Rebbe or earlier Rebbeim by their `ד"ה …` names or year suffix. This holds for every folder in this crawl, but a new folder of another kind would also land there, which is why it is marked inferred.
- **Book for a maamar.** For Torah Or, Likkutei Torah and Derech Mitzvosecha, `book` is the sefer and the specific maamar is only in `series`. For the Rebbe's maamarim, which are not grouped in one sefer here, `book` is the maamar heading with its year. Hemshech 5666 is one book whatever maamar of it a folder covers.
- **Likkutei Sichos on Igeres Hateshuva** (`לקו''ש חלק יט אגה''ת שיחה ב`) is classed as `לקוטי שיחות`, not Tanya; the sichos rule runs first. `שיחה על שער היחוד והאמונה פרקים ד-ה` is classed as Tanya / Shaar Hayichud, since it is a talk on those chapters.
- **`תניא - סיכום`** (summary classes on perakim 1–12 and 18–25) is filed under `לקוטי אמרים`.
- **The hadran** `הדרן על הרמב"ם תשמ"ו` (and its 5786 re-teach) is the Rebbe's siyum talk on the Rambam, not a maamar: subject `הדרנים`, linked to `work:hadranim`.
- **Same name, different maamar.** `בשעה שעלה תש"ו` and `בשעה שעלה משה למרום תשכ"ה` are different maamarim, as are the many `באתי לגני` years and `פדה בשלום` תשל"ט / תשכ"ו. Their books stay distinct.

## Anomalies

All of these are [V] against the crawl unless marked.

1. **A non-audio file named `.mp3`.** `אידיש - היכל מנחם מונסי/תניא - סיכום/Perokim 18-25.mp3` is 337,250 bytes, served as `application/octet-stream`, and Drive shows it with a PDF icon. Next to it is `סיכום תניא - פרקים יח-כה - הרב משה גוראריה.mp3` (30.4 MB), which is the audio for the same perakim. The small file is probably a PDF summary sheet with the wrong extension [E]. Flagged `mislabeled_type`; it keeps its audio key so the audio pipeline can decide.
2. **Same filename twice in one folder.** In `תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר`, `SoundRecord-2025-02-23-09-34-35.mp3`, `SoundRecord-2025-03-02-09-34-45.mp3` and `SoundRecord-2025-03-09-09-37-45.mp3` each appear twice, with different Drive IDs and identical sizes. They are almost certainly double uploads [E]. All six get the ID suffix in their keys.
3. **Other same-size pairs.** `אידיש - היכל מנחם מונסי/כימי צאתך תשל"ט/MG Pesach 1.mp3` and `Shiur 1.mp3` in the same folder are both 23,333,809 bytes. `אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשי"א/Shiur 2.mp3` and `Shiur 4.mp3` are both 15,637,900 bytes. In each pair one file is probably a copy of the other, and in the Basi Legani case shiur 2 or 4 may be missing from the Drive [E]. Flagged `same_size_duplicate`.
4. **WAV originals alongside their MP3s.** The 9 Nyack WAVs (1.52 GB) duplicate the 9 Yiddish yeshiva MP3s, see above. Flagged `likely_same_recording` on both sides. **Resolved 2026-12-10 by the owner:** only the WAV-derived versions are kept; the MP3 folder is excluded in `data/overrides.json` (rows stay in the catalog with `excluded=yes`, not in R2) and the flag is acknowledged on both folders. The WAV names are also inconsistent: `שעור1`, `שיעור2`…`שיעור5`, `שיעור 6`…`שיעור 8`, `shiur 9`.
5. **Unsorted folders.** `פרקים יח ואילך - עוד לא מסודר` ("not yet organized", 97 files) holds phone recordings named only by date, 2021-11-14 to 2025-07-13, weekly on Sunday mornings with gaps. `פרקים מח ואילך (לא כ"כ מסודר)` ("not very organized", 11 files) holds `Perek 48 (?)`, `Perek 48 middle`, `Perek 49 (1)` … `Perek 53`. Both are flagged `unsorted_folder`. Their order and perek coverage will need a human or a transcript.
6. **Filenames that say something is missing.** `שער היחוד והאמונה/Shiur 14 (missing).mp3` (a full-size 26.6 MB file, so the note's meaning is unclear), `ד"ה להבין ענין נרות חנוכה תשכ"ו/Shiur 2 (Missing second half).mp3`, and `ד"ה פדה בשלום תשכ"ו/Shiur 3 (Shiurim 4-5 are missing).mp3`. Flagged `name_says_missing`.
7. **Gaps in numbering** (`series.missing_parts`): Monsey `ונחה תשכ"ה` has only shiur 4; Monsey `לקוטי אמרים - תניא` lacks 21; iyun `שער היחוד והאמונה` lacks 3–7; the 5784 `Yom Tov Shel Rosh Hashana 5666` lacks 1; `שיעורי סיכום ועיון` lacks 10 and 15; girsa `ד"ה כימי צאתך תשל"ט` lacks 2.
8. **Mixed numbering in one folder.** `כימי צאתך תשל"ט` (Monsey) mixes `Shiur 1–2` with `MG Pesach 1–2`. `5. ביום השמיני תרס"ו` has `Shiur 1–7` and an unnumbered `Shiur Sikkum`. The Monsey `אגרת התשובה` switches from `Shiur 1 (Perek 1 (1))` … `Shiur 15` to `Igeres HaTeshuva MG 16 - 23 Shevat 5782` … `MG 21`; the numbers continue, so they are parsed as parts 16–21.
9. **Inconsistent quoting.** The same abbreviation is written `''` and `"` in different folders (`אנ''ש` vs `אנ"ש`, `ד''ה` vs `ד"ה`, and both within the girsa collection). Paths and keys keep them as they are; only `book` and the taxonomy matching normalize them.
10. **Odd internal references.** Some `part_ref` ranges run backwards across a page boundary, e.g. `Shiur 2 (11-2)`, `Shiur 3 (12-3)`, `Shiur 1 (25-6)`. These look like shorthand for 11–12, 12–13, 25–26 [E]; they are kept verbatim.
11. **Re-taught series.** Some maamarim were taught twice and the second run is in a folder with a year in brackets: `הדרן על הרמב"ם תשמ"ו (תשפ"ו)`, `ד"ה להבין ענין פסח שני תשל"ח (תש"פ)`, `תרס"ו - על הסדר (ה'תשפ"ד)`. They are separate series with the same `book`.
12. **Drive icon types.** 187 MP3s show the icon type `audio/mp3` and 482 show `audio/mpeg`; all 670 MP3s except the one in item 1 are served as `audio/mpeg`. This is not an error, just two upload paths.
13. **Recent dates on old recordings.** 75 files in the unsorted folder show a Drive date of 2026-03-10 although their names date them to 2021–2025, so they were uploaded in bulk. Use `recorded_date`, not `drive_modified`, for their order.

## Re-running

The usual way to re-run everything is the sync (`python3 drive-sync/scripts/sync.py --project gurari`, see [drive-sync/docs/sync.md](../../drive-sync/docs/sync.md)), which crawls, probes, rebuilds and syncs. To rebuild the catalog alone: after a new crawl (`drive-sync/scripts/crawl_drive.py --project gurari`, then `drive-sync/scripts/probe_sizes.py --project gurari`), run `python3 scripts/build_catalog.py`. It rewrites everything in `data/catalog/` and prints the row counts, a count of each flag, and any `unified map:` (a label with no map entry: add one to `data/unified_map.json`) or `unified gap:` line. It reads the committed HM crosswalk for chapters, so after a crawl that changes files, run `scripts/hm_crosswalk.py` and then this script again to pick up new matches; without a crosswalk those chapters are simply left empty. It prints a warning if a folder's listed child count differs from what the crawl found. New folders are classified by the rules above; check the rows whose `inferred_fields` is not empty, and add to the rule list or the alias table in the script when a new folder is mis-classed.

Keys depend on the Drive path. If a file is renamed or moved in Drive, its keys change, while its `drive_id` stays the same; the sync script should match on `drive_id`.
