# The Drive catalog

This page explains how the Baras Google Drive folder is laid out, how `scripts/build_catalog.py` turns the crawl into `data/catalog/`, and what is odd in the data. The numbers are from the crawl of 2026-12-10. Column definitions are in [../data/README.md](../data/README.md).

[V] marks a fact checked against the crawl. [E] marks an inference or estimate.

The catalog uses the same columns, flags and conventions as `gurari/data/catalog/`, so the two can be queried together. Where this archive needed more, columns were added rather than meanings changed; the differences are listed at the end of this page.

## What is in the Drive

The shared root (`1xupXpJj5t6jA83oAa3G_940JfYAiSC18`) holds 4 top-level folders, which the catalog calls **collections**, and 2 loose files. Below them are 17 more folders and 197 more files: 199 files in all, 3.73 GB (3.48 GiB) [V]. Every file is a recorded class or talk. The teacher is named only in the farbrengen filenames (`rabbi Baras …`) and in the folder name of the farbrengen collection [V]; that all the rest is his is the premise of the archive, not something the files say.

| Collection | Files | Series folders | GB | Drive dates | What it holds |
|---|---:|---:|---:|---|---|
| `Tanya` | 135 | 14 | 2.41 | 2020-02 to 2021-06 | English Tanya. `Likutei Amarim/Perek 18` … `Perek 30` (130 files, 2.28 GB): 108 dictaphone recordings `MIC-YYYY-MM-DD_HHhMMmSSs.mp3` from 2008-12 to 2011-06, 20 later classes with descriptive English titles, `Perek 27/Shiur 1` and `Perek 20/ch 20a 5770.mp3`. `Shaar HAyichid Veha'emuna` (5 files, 0.13 GB): Sunday-evening recordings, 2009-10-25 to 2009-11-22 |
| `Ve'ateh Tetzaveh` | 51 | 1 | 1.11 | 2020-02 | A long series on the maamar ואתה תצוה, named `NN VTZ <section> [notes / answering questions]`, numbers 05–64. Also four Tanya chapter-18 classes, `039)_ch._18_(9)_…` to `042)_…` |
| `אמונה ומס'נ` | 8 | 1 | 0.03 | 2020-02 | "Emuna and mesirus nefesh": six short parts `אידישע אמונה ומס'נ א`…`ו`, `Voice 065.m4a`, and `can we actually bring Moshiach?` |
| `Farbrengens secretly recorded by bochurim` | 3 | 1 | 0.14 | 2020-02 | Three WAVs: `rabbi Baras (1)`, `(2)`, and `rabbi Baras 14 Kislev` |
| (root) | 2 | 1 | 0.04 | 2020-02 | `dealing with life's challenges.MP3`, `listening to your teenager.mp3` |

All counts and sizes in this table are [V]. The descriptions of the content are read off folder and file names [V], except the English glosses and the reading of `VTZ`, which are mine.

Two folders are empty: `Tanya/Shaar HAyichid Veha'emuna/Shaar HaYichud V'haEmunah` and `Ve'ateh Tetzaveh/V'atta T'tzave YK Zal 5775` [V]. They are in `folders.csv` but hold no rows in `files`.

**Formats** [V]:

| Extension | Files | GB | Served as | Drive icon |
|---|---:|---:|---|---|
| `mp3` (115 written `.mp3`, 5 `.MP3`) | 120 | 2.13 | `audio/mpeg` | `audio/mp3` |
| `m4a` | 53 | 1.02 | `audio/mp4` | `audio/x-m4a` |
| (none) | 22 | 0.44 | 21 `audio/mpeg`, 1 `audio/mp4` | `audio/mp3` / `audio/x-m4a` |
| `wav` (written `.WAV`) | 3 | 0.14 | `audio/wav` | `audio/wav` |
| `amr` | 1 | 0.002 | `application/octet-stream` | `application/octet-stream` |

Every file is audio by name or by served type, so all 199 get an R2 key.

**Drive dates.** 176 files show 2020-02-08, the day the folders were set up [E for the reading], the two root files 2020-02-20, and the descriptive Tanya classes and `Shiur 1` the days they were added, 2020-04-19 to 2020-07-12, plus one on 2021-06-01 [V]. Drive's date is the upload date, not the recording date. The MIC recordings carry their own dates in their names, which go into `recorded_date`.

By language: 189 files are set to `en` (all inferred), 10 are left empty [V]. By subject: `תניא` 139, `מאמרים` 47, `שונות` 10, `התוועדות` 3 [V].

## How each field is computed

The script reads only the Drive crawl and the size probe (captures that are not committed; how to recapture them, and what they held on 2026-12-10, is in [../raw/README.md](../raw/README.md)), so the same crawl always gives the same output, byte for byte [V: ran it twice and compared checksums; also after the move to sharded JSONL, where the reassembled rows matched the old `files.json`/`series.json` exactly].

- **Paths.** `drive_path` is rebuilt from the parent chain of names, not taken from the crawl's `path` field, so a name containing `/` cannot split a segment. Each segment is sanitized as in gurari (control characters, whitespace, `\` and `/`). No name in this crawl needed any change [V].
- **`ext` and the stem.** The text after the last dot counts as an extension only if it is a known media or document extension (mp3, m4a, wav, amr, mp4, aac, ogg, opus, flac, wma, 3gp, pdf, …), compared case-insensitively; it is then lowercased into `ext`. Otherwise `ext` is empty, the whole filename is the stem, and the row gets the flag `no_extension`. This matters for names such as `Loving G-d, a guide for dummies. Text based class` and `To sacrifice your self: a superhuman feat? The uniqueness of Jewish self sacrifice.`, whose last dot is punctuation. gurari split on any last dot, which is safe there because every gurari name ends in `.mp3` or `.wav`.
- **Type checks.** `served_content_type` is compared with the extension. A specific type that disagrees (e.g. `.mp3` served as `application/pdf`) would give `mislabeled_type`; none does. A generic `application/octet-stream` on a file with an extension gives `generic_content_type` instead, because it says nothing either way. That is the `.amr`.
- **`drive_modified`.** As in gurari: `M/D/YY`, or `Mon D` placed in the crawl year (or the year before if that would be after the crawl date). All dates in this crawl are `M/D/YY` [V].
- **`language`.** No folder or file name states a language. Files in `Tanya`, `Ve'ateh Tetzaveh` and the root get `en`, since their folder and file names are English and the archive is described as English classes [E]. In `אמונה ומס'נ` only the file with an English title (`can we actually bring Moshiach?`) gets `en`. The farbrengens, the six `אידישע אמונה ומס'נ` parts and `Voice 065` are left empty and flagged `no_language`. Every `en` has `language` in `inferred_fields`.
- **`audience`.** `ישיבה` for the farbrengen collection, read off its name ("recorded by bochurim") and written in gurari's vocabulary [V for the name]. Nothing else names an audience.
- **`subject`, `book`, `perek`.** By collection:
  1. `Tanya` → `תניא`. `Likutei Amarim` in the path → `לקוטי אמרים`; `Shaar HAyichid…` → `שער היחוד והאמונה`. A `Perek NN` folder gives `perek`. Book names are spelled as in gurari so the two archives join on `book`.
  2. `Ve'ateh Tetzaveh` → `מאמרים` / `ואתה תצוה`, both marked inferred (see the taxonomy section). Exception: files whose name has a running number and `ch. NN` (`039)_ch._18_(9)_EMUNA_…`) → `תניא` / `לקוטי אמרים`, `perek` from the name, all three marked inferred, flagged `possibly_misfiled`.
  3. `אמונה ומס'נ` → `שונות`, no book, marked inferred.
  4. A collection whose name contains `farbreng` → `התוועדות`, no book. This value is new; gurari has no farbrengens.
  5. Root files → `שונות`, marked inferred.
- **`series`.** The name of the folder the file sits in, unchanged; for files directly in a collection it is the collection name; empty at the root.
- **`part_number`, `part_suffix`, `part_ref`.** The stem (after removing a trailing ` - Copy`) is matched, in order, against:
  - `MIC-YYYY-MM-DD_HHhMMmSSs`: no part number; date into `recorded_date`.
  - `NN[x] VTZ rest`: `NN` → `part_number`, a letter right after it → `part_suffix`, `rest` → `part_ref`.
  - `NNN)_rest`: the running number → `part_number`, `rest` (underscores as spaces) → `part_ref`.
  - `Shiur N rest`.
  - A trailing single Hebrew letter after a space (`אידישע אמונה ומס'נ ג`) → its numeric value (א=1 … י=10).

  Nothing else is treated as a number: `Voice 065`, `rabbi Baras (1)`, `ch 20a 5770` and the descriptive titles get none.
- **`recorded_date`.** Only from `MIC-…` names (108 Likutei Amarim files and the 5 Shaar Hayichud files) [V].
- **`hebrew_date`.** A day and Hebrew month in the name (`14 Kislev`), else a year 57xx (`5770` in `ch 20a 5770.mp3`). Kept as written; no Gregorian date is computed. Two files have one [V].
- **`taught_year`.** The year in `hebrew_date` as an integer (`5770`, one file); `14 Kislev` has none. The MIC dates are Gregorian and are not converted.
- **`title`.**
  - Descriptive names are the title as written, with a trailing `.` removed: `To sacrifice your self: a superhuman feat? The uniqueness of Jewish self sacrifice`.
  - MIC recordings: `Likutei Amarim Perek 20 - Recording 2009-10-14 21:14`, or `Shaar HAyichid Veha'emuna - Recording …`.
  - VTZ classes: `Ve'ateh Tetzaveh 08b - 2b`, `Ve'ateh Tetzaveh 36 - answering questions`. `VTZ` is expanded because the folder holding them is `Ve'ateh Tetzaveh` [V]; the ` - Copy` suffix is dropped, so a copy has the same title as its original.
  - The misfiled Tanya files: `Tanya ch. 18 (9) EMUNA 1st symptom of AHAVA MISUTERES` (underscores as spaces).
  - **Relabelled folder** (owner, 2026-12-20, `data/overrides.json`): the Drive folder `Farbrengens secretly recorded by bochurim` is shown as `Farbrengens recorded by his students` (`collection`, `series`, `series_name` and its 3 titles; `overridden_fields` says which). `drive_path`, `folder_path` and the R2 keys keep the folder's own name.
  - Generic names get the series in front: `Likutei Amarim Perek 27 - Shiur 1`, `Likutei Amarim Perek 20 - ch 20a 5770`, `Farbrengens recorded by his students - rabbi Baras 14 Kislev` (the folder's name relabelled, below), `אמונה ומס'נ - Voice 065`.
- **R2 key.** Only normalized audio goes to R2, at `baras/audio/<folder path>/<stem>.mp3`; originals stay in Google Drive. Segments get the same sanitizing as paths plus trailing dots and spaces stripped, so `…MISUTERES..MP3` becomes `…MISUTERES.mp3` and `…self sacrifice.` becomes `…self sacrifice.mp3`. `:` `?` `,` `'` and Hebrew are kept. A key that would collide (compared case-insensitively) gets ` [<8-char drive id>]` before `.mp3` and the flag `duplicate_name`. No key collides in this crawl, not even the ` - Copy` pairs, since their names differ [V]. The script asserts uniqueness.
- **Duplicates.** `same_size_duplicate` compares byte sizes across the whole archive, regardless of extension or folder (gurari compared within one extension). `likely_same_recording` marks the same title in one folder in two formats; gurari's WAV/MP3 size-ratio test is not used, since the three WAVs here have no MP3 counterparts [V].

## Links to unified

As in gurari (see [../../gurari/docs/catalog.md](../../gurari/docs/catalog.md#links-to-unified) for the method): eight columns `u_rebbe`, `u_work`, `u_section`, `u_parsha`, `u_cal`, `u_year`, `u_genre`, `u_piece` hold `../unified/` subject ids, `;`-joined, beside our unchanged Hebrew labels. They come from `data/unified_map.json` (5 `subject|book` entries) through the shared `../drive-sync/scripts/unified_link.py`, after the overrides. Every sid exists in `unified/data/subjects/`; the build asserts it. Baras has no unified speaker: Rabbi Baras is on neither otzer nor chassidus.com, so `sync.json` has no `unified_speaker_id`.

| Our label | Sids |
|---|---|
| `תניא` / `לקוטי אמרים`, perek N | `work:tanya;work:tanya/likkutei_amarim`, `sec:tanya/likkutei_amarim:N`, `rebbe:admur_hazaken` (the four misfiled ch. 18 files too; their `perek` is already marked inferred) |
| `תניא` / `שער היחוד והאמונה` | `work:tanya;work:tanya/shaar_hayichud`, `rebbe:admur_hazaken`; no chapter is known |
| `מאמרים` / `ואתה תצוה` | `genre:maamar` only, with `u_genre` added to `inferred_fields`: the book is itself a guess (maybe ד"ה ואתה תצוה תשנ"ב), so no year, rebbe or piece id |
| `התוועדות` | `genre:farbrengen`; `rabbi Baras 14 Kislev` also `cal:03-14` (from `hebrew_date`) |
| `שונות` | nothing: unified has no work or genre for talks on faith, life and parenting, and no `u_topics` column is emitted |

**Fill rates** (199 files) [V]: `u_rebbe` 139, `u_work` 139, `u_section` 134, `u_genre` 50, `u_cal` 1; `u_parsha`, `u_year`, `u_piece` 0. Series (18): `u_rebbe`/`u_work` 14, `u_section` 13, `u_genre` 2.

**Gaps:** the VTZ maamar's year and piece id (unconfirmed book); the 10 `שונות` talks. No needed sid was missing from unified's vocabulary.

**ID3.** The tags are `title`, `artist`, `album` (`{folder_title}`, else `Rabbi Baras`), `track` (`part_number`), `date` (`recorded_date`), `language`, `comment` (`drive_url`). No new column or changed value feeds one: 0 of 199 rows' tags change [V], so the next sync retags nothing.

## Taxonomy decisions and doubtful cases

- **What `Ve'ateh Tetzaveh` is.** The files are numbered classes moving through sections `1-2`, `2b`, `3`, `4a`, `4b`, `5`, `6a`, `6b`, `7`, `8`, `9a`–`9c`, `10a`, `10b`, `11a`, `11-12b`–`d`, with a `Hakdama` (introduction), `notes`, `answering questions` sessions, `1-2 without brackets` and `11 brackets` [V]. That is the shape of a class on a maamar studied os by os, where the bracketed passages are read separately, so it is filed as `מאמרים` / `ואתה תצוה` [E]. It is not a class on the parsha. Which maamar is not stated. The most likely is the Rebbe's ד"ה ואתה תצוה of Purim Katan 5752 (Kuntres Purim Katan), whose theme, Moshe Rabbeinu, emuna and mesirus nefesh, matches the neighbouring `אמונה ומס'נ` folder and the question session `35 VTZ answering questions` = `can we actually bring Moshiach?` (same bytes, see Anomalies) [E]. The empty subfolder `V'atta T'tzave YK Zal 5775` suggests the class was given in 5775 (2014–15), perhaps dedicated to someone (`YK ז"ל`) [E]. Because the year is unconfirmed, `book` is `ואתה תצוה` without a year. If it is confirmed, set it to `ואתה תצוה תשנ"ב` in the script, which is how gurari would write it.
- **Tanya chapter 18 in the VTZ folder.** `039)_ch._18_(9)_EMUNA_1st_symptom_of_AHAVA_MISUTERES` through `042)_ch._18_(12)._cont._Chaya_vs._Yechida` are MP3s with a different naming scheme (three-digit running number, underscores, `ch. 18 (n)`) from the VTZ m4a files [V]. Their topics, emuna as the first sign of ahava mesuteres, chaya and yechida, levels of mesirus nefesh, are Tanya ch. 18–19, so they are filed as Tanya / Likutei Amarim / perek 18 and flagged `possibly_misfiled` [E]. They may have been put in the VTZ folder on purpose, since that maamar discusses the same ideas. Running numbers 39–42 imply a Tanya series of at least 42 classes, of which only these four are here (`Perek 18` holds the 2020 classes instead). They are left out of the VTZ series' part statistics.
- **Language.** `en` is a guess everywhere. The six `אידישע אמונה ומס'נ` files have a Yiddish title ("Jewish emuna and mesirus nefesh") and may be in Yiddish; the farbrengens could be in either language. All are left empty until someone listens.
- **`אמונה ומס'נ`** is filed as `שונות` with no book. It may be connected to the VTZ classes (see above) [E].
- **Farbrengens.** `audience = ישיבה` comes from "recorded by bochurim". `rabbi Baras (1)` and `(2)` look like Windows duplicate-name numbering rather than part numbers, and the sizes differ (73.8 MB vs 37.4 MB), so they are different farbrengens; no `part_number` is set.
- **Root files.** Two talks on life and parenting. `subject = שונות`, `collection` and `series` empty, flagged `root_file`.
- **Two Likutei Amarim layers.** Each `Perek NN` folder mixes two kinds of recording [V]: dated MIC files (a daily morning class, about 08:30, 2008–2011) and the 2020 classes with descriptive titles, five of them marked `Text based class`. `Perek 18` and `19` hold only the 2020 classes; `Perek 21`, `23`–`25`, `28` and `30` only MIC files. `Text based class` is kept in the title; there is no column for class type.

## Anomalies

All of these are [V] against the crawl unless marked.

1. **Names with no extension.** 22 files: the 20 descriptive-titled Tanya classes plus `Perek 27/Shiur 1` (21 files served as `audio/mpeg`, so MP3 [E]), and `אמונה ומס'נ/can we actually bring Moshiach?` (served `audio/mp4`). Flagged `no_extension`.
2. **`.amr` served as octet-stream.** `Ve'ateh Tetzaveh/36 VTZ answering questions.amr` (2.46 MB) is served as `application/octet-stream` with a generic Drive icon. AMR is a phone voice-memo codec; the bytes will tell. Flagged `generic_content_type`.
3. **Windows copies.** `05 VTZ Hakdama - Copy.m4a` and `06 VTZ 1-2 without brackets - Copy.m4a` are byte-for-byte the same size as the files without ` - Copy` (8,783,195 and 32,610,623 bytes). Almost certainly identical [E]. Flagged `same_size_duplicate`; they appear as `duplicate_parts` 5 and 6 in `series`.
4. **The same file in two collections.** `Ve'ateh Tetzaveh/35 VTZ answering questions.m4a` and `אמונה ומס'נ/can we actually bring Moshiach?` are both 16,275,151 bytes, both `audio/mp4`. Probably one recording uploaded twice under two names [E]. Flagged `same_size_duplicate`.
5. **Double dots and trailing dots.** The four `0NN)_ch._18_…` files end `..MP3` or `._.MP3`, and two descriptive titles end with `.` or `?`. Keys strip the trailing dots; titles strip trailing dots but keep `?`.
6. **Gaps in the VTZ numbering.** Present: 5–11, 21–23, 25–32, 34–39, 44, 47, 49–64. Missing: 1–4, 12–20, 24, 33, 40–43, 45, 46, 48 (`series.missing_parts`). Some gaps may be classes never uploaded and some numbers may never have been used; the sections jump from `4b` (11) to `notes for 5` (21), which suggests nine missing classes on sections 4–5 [E]. `08b`, `11b` and `47b` are short add-ons (0.7–2.3 MB) to the class with the same number.
7. **Very short recordings.** 19 files are under 2 MB: seven MIC files (0.2–1.7 MB, likely false starts or tails of a class), nine short VTZ files (notes, add-ons, questions, `11-12c`/`d`), and three `אמונה ומס'נ` parts [V for sizes, E for the reading].
8. **Overlapping MIC recordings across folders.** `Perek 27/MIC-2010-05-14_08h52m53s.mp3` (1.1 MB) and `Perek 28/MIC-2010-05-14_08h50m17s.mp3` (12.8 MB) start 2.5 minutes apart on the same morning, and Perek 27's files run to 2010-05-14 while Perek 28's start 2010-05-13. The class crossed from 27 to 28 that week; which folder each file belongs in may be approximate [E].
9. **Recording order is not perek order.** `Perek 21`'s recordings are from 2008-12 to 2009-01, before `Perek 20` (2009-10 to 2009-11). `Perek 22` to `29` follow on from 2009-11 to 2010-06, and `Perek 30` is from 2011-06. So the MIC files come from at least two cycles [E]. Sort by `recorded_date` within a perek, not across perakim.
10. **Mixed numbering.** `Perek 27` has one `Shiur 1` among eight MIC files; `אמונה ומס'נ` has six lettered parts and two unnumbered files.
11. **Inconsistent spellings.** `Shaar HAyichid Veha'emuna` (folder) vs `Shaar HaYichud V'haEmunah` (its empty subfolder); `Ve'ateh Tetzaveh` vs `V'atta T'tzave`. Paths and keys keep them as written; `book` is normalized.
12. **Uppercase extensions.** 5 `.MP3`, 3 `.WAV`. `ext` is lowercased; keys always end `.mp3`.

## Differences from the gurari catalog

- **Added file column:** `part_suffix` (the `b` in `08b`). `perek`, `hebrew_date` and `taught_year` started here and gurari now has them too (2026-12-10), as do the `u_*` links.
- **Kept but always empty:** `language_label`, `track`, `venue`.
- **Added flags:** `no_extension`, `generic_content_type`, `possibly_misfiled`, `root_file`. gurari's `unsorted_folder` and `name_says_missing` are not used (nothing matches).
- **Changed rules:** `ext` is only a known extension (gurari took any last dot); R2 key segments also lose trailing dots and spaces, and collisions are checked case-insensitively; `same_size_duplicate` is checked across extensions and folders; `likely_same_recording` means same title in another format, not the WAV/MP3 size ratio; series part statistics count only files of the folder's own book; series `language` is the folder-level value.
- **New `subject` value:** `התוועדות`. `collection` can be empty (root files), which gurari's script forbade.

## Re-running

The usual way to re-run everything is the sync (`python3 drive-sync/scripts/sync.py --project baras`, see [drive-sync/docs/sync.md](../../drive-sync/docs/sync.md)), which crawls, probes, rebuilds and syncs. To rebuild the catalog alone: after a new crawl (`drive-sync/scripts/crawl_drive.py --project baras`, then `drive-sync/scripts/probe_sizes.py --project baras`), run `python3 scripts/build_catalog.py`. It rewrites everything in `data/catalog/` and prints the row counts and a count of each flag. It prints a warning if a folder's listed child count differs from what the crawl found. Collections are classified by name in `classify()`; a new top-level folder gets no subject until a rule is added there.

Keys depend on the Drive path. If a file is renamed or moved in Drive, its key changes, while its `drive_id` stays the same; the sync script should match on `drive_id`.
