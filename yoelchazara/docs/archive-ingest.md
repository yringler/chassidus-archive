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
| Genre | `genre:farbrengen`. There is no genre for a review of a farbrengen (below) |
| Date taught | `taught_year` is the farbrengen's year. No source says the day the chazara was given, so no row has one |
| Spoken language | Yiddish where HM's copy was heard to be (464), where the index says so (114), or by a file with the same audio (92). 49 have none: no language model was run here |
| Series | one a year (5740 to 5751), in the order of the farbrengens, and one for the 30 files with no year |
| Part | the number in an episode's title; for tapes, the order of the sides |
| Same recording | by audio ([overlap.md](overlap.md)) |
| Event | the farbrengen's day, `yc:8:<day>`, so its tapes and its episode are one event |
| Status | `quality`, from the source's words and the length of its speech |

## Coverage

Rows and hours with the field, of 719 / 612.9 (`data/archive_ids.json` `coverage`). One speaker, so by origin:

| Field | Podcast (271 / 282.4 h) | Drive (427 / 321.6 h) | Bucket (21 / 8.9 h) |
|---|---|---|---|
| Speaker | 271 / 282.4 | 427 / 321.6 | 21 / 8.9 |
| Spoken language | 269 / 282.0 | **380 / 291.2** | 21 / 8.9 |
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
- **47 new files with no language** are nearly all the tapes with no copy elsewhere. The transcripts project's language pass reads this source now (`yk:<n>`), so its next run fills them.

## What it adds to recordings already here

HM files its chazaras by month and year. Where the audio matched one to an episode, the episode's parsha, day and genre are carried to HM's row in the sites' build: 205 rows (`fills` `yoelchazara_match`, from `data/links/`). The few YouTube videos matched get the same.

## Decisions taken, which the owner can change

- **Genre.** They are filed as farbrengens, so they are on the farbrengen, moadim and parsha sites beside farbrengens R' Yoel held himself. A genre of their own (`genre:chazara`) would separate them.
- **77 episodes replace HM's copy** as the main row, by the rule for the longer version. The difference is often a minute or two.
- **Blank tapes are kept**, in R2 and as rows flagged `blank` and `stub`. The mini-sites leave them out.
