# Bringing the chazaras into the archive

The 719 files of our own (podcast, Drive, the index's bucket) enter as source `yoelchazara`, ids `k-<n in base 36>`. They enter at the sites' data build (`sites/packages/data`), not in unified, as chasidut and ytchassidus do ([why](../../chasidut/docs/archive-ingest.md#where-it-enters-the-sites-data-build-not-unified)). Every fact is computed here, in `scripts/archive_ids.py` from the tables in `scripts/rules.py`. Tests: `test_rules.py`, `test_archive_ids.py`.

Heichal Menachem's 278 and the 25 YouTube videos are not rows of this source. `data/links/` says what they are.

## Fields

| Field | How it is known |
|---|---|
| Speaker | R' Yoel Kahn (unified 8) on every row: the source is his chazaras. The Rebbe is a subject (`rebbe:rebbe`), as the one whose words are reviewed |
| Farbrengen | an episode's title (292 with the bucket's files); a tape's episode, by audio (380); the uploader's index of the tapes (34). 13 tapes name none |
| Its day | the date in the link in the episode's description (632, with the tapes that share its audio). Six links were slips (another year's date): the Shabbos of the parsha is used. Else the Shabbos the parsha was read that year (22), or the occasion's day (22) |
| Parsha, occasion, year | the farbrengen's, from the same words, as unified's subject ids |
| Genre | `genre:chazara`: the review of a farbrengen, never a farbrengen he held (below) |
| Date taught | `taught_year` is the farbrengen's year. No source says the day the chazara was given, so no row has one |
| Spoken language | Yiddish where HM's copy was heard to be (464), where the index says so (114), or by a file with the same audio (92); the other 37 with sound by the owner's word (`owner_default`, 2026-12-23: the chazaras are all Yiddish, with Hebrew quoted), until the audio is heard. The 12 blank tapes have none |
| Series | one a year (5740 to 5751), in the order of the farbrengens, and one for the 30 files with no year |
| Part | the number in an episode's title; for tapes, the order of the sides |
| Same recording | by audio ([overlap.md](overlap.md)) |
| Farbrengen key | the farbrengen's day, `yc:8:<day>` (`farbrengen_key`), so its tapes, its episode and HM's copies are found together. It is no `event`: a chazara is not a part of the farbrengen |
| Status | `quality`, from the source's words and the length of its speech |

## Coverage

Rows and hours with the field, of 719 / 612.9 (`data/archive_ids.json` `coverage`). One speaker, so by origin:

| Field | Podcast (271 / 282.4 h) | Drive (427 / 321.6 h) | Bucket (21 / 8.9 h) |
|---|---|---|---|
| Speaker | 271 / 282.4 | 427 / 321.6 | 21 / 8.9 |
| Spoken language | 271 / 282.4 | 415 / 315.0 (the other 12 are blank) | 21 / 8.9 |
| Year | 271 / 282.4 | 414 / 312.5 | **4 / 1.0** |
| Full date of the chazara | **0** | **0** | **0** |
| Parsha or occasion | 270 / 282.0 | 414 / 312.5 | 17 / 7.9 |
| Day of the farbrengen | 270 / 282.0 | 412 / 311.0 | **0** |
| Work, section, piece | **0** | **0** | **0** |
| Series | 271 / 282.4 | 414 / 312.5 | 4 / 1.0 |
| Part | 4 / 1.3 (the others are whole) | 414 / 312.5 | 0 |
| Genre, event | 271, 270 | 427, 412 | 21, 0 |
| Copy in R2 | 271 / 282.4 | 427 / 321.6 | 21 / 8.9 |

What the gaps are:

- **Which sichos and maamarim** each farbrengen has is said nowhere in the source. The day would find them in Toras Menachem, but nothing here says at which minute.
- **Tapes with no name:** 2, 5, 6, 7, 8, 9 and "migila" of the folder OTHER, and the bucket's "15-2" and "32". They need a listener.
- **37 files are Yiddish by default only** (`owner_default`), nearly all tapes with no copy elsewhere. The transcripts project's language pass reads this source (`yk:<n>`); a confident reading of the audio should replace the default.

## What it adds to recordings already here

HM files its chazaras by month and year. `data/links/` says what farbrengen each of its 278 reviews: the matched episode's where the audio found one (205, `farbrengen_method` `audio_match`), else what HM's own file name says (73, `hm_file_name`: `42-5746_chazora_matos…` is Matos-Masei of 5746; `rules.py` `hm_file`). On the 205 rows that have both, the file name gives the day the audio gives 191 times and another 14 times, so a day from a file name is right about 93 times in 100. The sites' build fills the row's parsha and days from it where HM's has none (`fills` `yoelchazara_match` 133 rows, `hm_file_name` 57). The few YouTube videos matched get the same.

**To check against transcripts (owner, 2026-12-23):** the 73 named by HM's file name alone. Where the audio also gives the day, the file name agrees on 191 of 205, so a few of the 73 are probably filed under the wrong farbrengen. They are listed in `data/archive_ids.json` `farbrengens.to_settle`, and a new transcription queue takes them among its first (`transcripts/scripts/vast/bulk_queue.py` `settle_qids`). The check: does the transcript's parsha, day or sicha fit the farbrengen named? All 73 are in the queue of run `hm`, begun 2026-12-23.

## The genre (owner, 2026-12-23)

"Not farbrengens. A new category. If anything, it's a shiur on a sicha." So `genre:chazara` (unified `data/vocab/genres.json`), with the sicha as its nearest relative, on every chazara the archive holds:

| Source | rows / hours | How it is known |
|---|---|---|
| here | 719 / 612.9 | every file |
| Heichal Menachem | 279 / 259.9 | HM's own categories `חזרות מהתוועדות רבינו` and `לקט חזרות מהתוועדות רבינו` (278), and item 19591 by its cluster with 2848 |
| the @chassidus channel | 11 / 7.3 | 6 by audio (`yoelchazara_match`), 5 by the title (`title_chazara`) |

chasidut.net, Otzer HaChassidus, Zichronos and the students' archives have none.

**Not by R' Yoel, and counted:** four by R' Y. Y. Jacobson (YouTube y-5u5, y-6ag, y-6gp, y-89e) and one by R' Yakov Moshe Wallberg (y-8i4). Their titles say they review a dated sicha of the Rebbe.

**Not chazaras, though the word is near:** YouTube 9969, a farbrengen of 5.4 hours that holds a stretch of one; Heichal Menachem 2200, a review of a class; chasidut.net's review classes on Kuntres HaAvoda (`[חזרה`, 24 of them); talks about being a chozer; halacha classes on `שהייה וחזרה`; farbrengens R' Yoel held ("התוועדות עם החוזר").

## Decisions taken, which the owner can change

- **77 episodes replace HM's copy** as the main row, by the rule for the longer version. The difference is often a minute or two.
- **Blank tapes are kept**, in R2 and as rows flagged `blank` and `stub`. The mini-sites leave them out.
