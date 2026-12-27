# The readable R2 layout of the channel's audio

The 10,100 mp3s of the channel (227.8 GB, bucket `chassidus`) sit in readable folders under `ytchassidus/audio/`. Until 2026-12-23 they were a flat list, `ytchassidus/staging/<video_id>.mp3`; the owner asked for a move, so **the staging objects are gone** and old addresses answer 404. `staging/` is only where the audio pass puts a new upload until the steps below give it its place.

The design, the transliteration and the hand names are chasidut's ([../../chasidut/docs/r2-layout.md](../../chasidut/docs/r2-layout.md)), used as code, so one teacher and one sefer have the same folder name in both sources (tested).

- **The map:** `data/r2_layout/` (key `n`, one row per uploaded video, each level with its method); counts in `data/r2_layout.json`.
- **Where a file is now:** `data/r2/` (`public_url`). Read it there; never build a key.
- **Scripts:** `scripts/r2_layout.py` (the map), `scripts/r2_move.py` (the move), `scripts/test_r2_layout.py`. Hand names: `data/layout_names.json`.

## The key

```
ytchassidus/audio/<speaker>/<work or category>/[<section>/][<series>/][<upload year>/]<prefix> - <title> (<video id>).mp3

Reb Leibel Altein/Hayom Yom/Teves/05 - Hayom Yom 5 Teves Rabbi Leibel Altein 5786 (F3zn61GRTyI).mp3
Reb Leima Wilhelm/Shaar HaYichud VehaEmunah/Chapter 2/003 - Shaar HaYichud VehaEmunah Chapter 2 Part 1 Rabbi Leima Wilhelm 5780 (1bs2tIjPUz8).mp3
Reb Yossi Paltiel/The Rebbe's Maamarim/Ki Sisa 5711/001 - Ma'amar D H Ki Tisa 5711 Class One Rabbi Yossi Paltiel - 5784 (ef1WThgpmLU).mp3
```

| Level | From | Notes |
|---|---|---|
| speaker | `archive_ids.unified_speaker_id` → unified `name_en`; `items.speakers_named` with two or more → `Various Speakers`; none → `Unknown Speaker` | 9,584 named by unified, 5 by `speaker_name` (a teacher held for review), 63 various, 448 unknown |
| work | the leaf sefer's label (4,204); else the first that applies: Halacha, The Rebbe's Maamarim / Maamarei Chassidus, Farbrengens, Stories and Memories, Weekly Parsha, Yomim Tovim, Topics in Chassidus | from `genre`, `topics`, `parsha`, `cal`; a weekly-parsha playlist (`archive_map.json` `title_parsha`) counts as Weekly Parsha. Nothing but a playlist: `Various Topics` (443). Neither subject nor playlist: `Uncategorized` (360) |
| section | the section of the sefer; the month for Hayom Yom; the day, parsha or topic for a category | only where the work folder has over 12 files and at least 2 a section on average, or over 50 files |
| series | the playlist's hand name (`layout_names.json` `playlists`, by `pn`), else transliterated | only for 3 files or more; none when the playlist says no more than the folders above (`repeats`, `generic`) |
| upload year | only where a folder would hold over 200 files | none does today |
| prefix | the day of the month in Hayom Yom; the place in the playlist where the folder is one playlist; else the upload day | `file_prefix_method` |
| title | `items.title`, transliterated | too long: without the teacher's name (`_less_speaker`), then cut at a word (`_cut`) |

**The one derivation from text** is the file name's title: names have to be ASCII and most titles are Hebrew. It is `latin_title` in `r2_layout.py` over chasidut's `Translit`, and `title_method` records it: every word from a table or a number (`translit_dict`), some by the letter rule (`translit_letters`), or already Latin (`latin`). Letter-rule words can read badly ('ביאר' without its vowels), and Yiddish worst. It is a label for people browsing the bucket; no site or script reads it.

## Counts (2026-12-23, layout version 1)

204 speaker folders, 799 speaker-and-work folders, 2,126 folders that hold files (median 2 files, 658 with one file, largest 123: `Reb Mendel Wechter/Various Topics/Selections on Avodas Hashem`). The longest key is 230 characters.

## What the build checks

Every uploaded video has a row; keys are unique ignoring case and end with the exact video id; ASCII-safe characters only; no Windows-reserved name, trailing dot or double space; no folder in two spellings; keys at most 230 characters, so a download into a short Windows folder stays under 260.

(One exception, 2026-12-27, asked for by the owner: the 25 keys under the misspelled `Rabbi Chaim Delfin/` moved to `Rabbi Chaim Dalfin/`, the spelling of his name in the data.) A key never changes once assigned: later runs give keys only to new uploads and reuse existing folders. A better name or a corrected speaker reaches only later files. To move old ones, raise `LAYOUT_VERSION`, run `r2_layout.py --relayout`, and extend `r2_move.py` to take the old key as its source (today it moves only from staging).

## New uploads (after a resync)

The audio pass uploads to `ytchassidus/staging/` and `data/r2/` says so, so a new video plays at once. After `archive_ids.py` has given it its fields:

```sh
python -I -X utf8 ytchassidus/scripts/r2_layout.py      # keys for the new uploads; commit data/r2_layout/
python -X utf8 ytchassidus/scripts/r2_move.py plan      # reads only
python -X utf8 ytchassidus/scripts/r2_move.py copy      # server side, each copy checked by HEAD
python -X utf8 ytchassidus/scripts/r2_move.py record    # data/audio_pass/, data/r2/ and the R2 manifest; commit
python -X utf8 ytchassidus/scripts/r2_move.py delete    # each staging object, right after its new object verifies
```

Deploy the sites between `record` and `delete` if the new videos are already live, or they stop playing until the next deploy. Every step can be stopped and rerun. Transcripts are filed by `yt:<n>`, never by address, so a move causes no second transcription.
