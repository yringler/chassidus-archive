# Crosswalk: Drive files ↔ chassidus.com (HM) ↔ unified/

Many of Rabbi Gurari's Drive recordings are also on chassidus.com (Heichal Menachem, "HM"), credited to **Reb Moshe Eliyohu Gourarie, HM author 73**, who is **unified speaker 73**. This page explains how `scripts/hm_crosswalk.py` finds the pairs, how sure each pair is, what is covered, and what `unified/` gains. The tables are in `data/crosswalk/` (columns in [../data/README.md](../data/README.md#crosswalk--the-same-recordings-on-chassiduscom-hm-and-in-unified)); the numbers quoted here are in `data/crosswalk/summary.json`, recomputed by every run.

[V] marks a fact checked against the data. [E] marks an inference or estimate. Inputs: the Drive crawl and header survey of 2026-12-10, the chassidus.com catalog of 2026-12-09, the unified build in the repo.

## Result

| | Drive files | Expected false matches (chance runs) |
|---|---:|---|
| **A**: part of an in-order run of ≥ 3 | **240** | 0 in the 6 runs at ±45/60/90 s; 3 rows over 22 runs at ±30…±180 s, i.e. 0.14 per run (0.06 %) |
| **B**: only candidate, titles agree | **23** | 0 in the 6 runs; 8 rows over 22 runs, 0.36 per run (1.6 %) |
| C: in the window, nothing else agrees | 60 (not written) | 110 per run on average, more than the real run: C is noise |

All counts [V]. **263 of the 678 Drive audio files (39 %) have a copy on HM**, matched to 330 of the 343 HM items in the pool, re-uploads included [V]. The prior estimate of ~200–250 real matches was low; its chance baseline (~105–121 files with a candidate under a shift) agrees with the C rate here.

## Inputs

- **HM pool (343 items)** [V]. Every item with `author_id` 73 that has a duration (336 of his 348; the other 12 are link items), plus 7 items credited to **author 59, Reb Shlomo Kaplan**, whose file names say `reb_moshe_gourarie` (`01-podo_besholom_5726_page_116_reb_moshe_gourarie_mr504_part_1` … `_part_7`, items 48443–48449, English library, `Podo BeSholom (5726) / Series 1`). No other author has items in Gurari's HM categories: the categories that hold his items and others' are calendar and topic listings (`נושאים`, `ענינא דיומא`, `התוועדות חסידים`) [V]. The other Gurarys on HM (authors 33, 35, 47, 68, 126) are different people [V].
- **Drive durations.** The script prefers the decoded duration (`audio/files.source_duration_s`) and falls back to the header estimate (`audio/header_survey.est_duration_s`). When both exist, a candidate counts if **either** is in the window. Since the full sync of 2026-12-10, 669 of 678 use the decoded duration; the 9 Nyack MP3 copies, excluded from R2 and so without a decoded duration, use the header estimate [V]. The switch from estimates to decoded durations added one tier A match (`מה טובו` Shiur 8 ↔ 5058, see below) and changed no other row [V]. Trying both matters: for `אנגלית - אנ''ש - גירסא/ד"ה כי ישאלך תשל"ח/Shiur 4.mp3` the decoder gives 1220.1 s, the header estimate (size ÷ bitrate, no Xing frame) 1225.2 s, and HM says 1225 s [V]. HM's durations follow the header arithmetic, not the decoded length [E], so a decoded-only match would lose such files once everything is synced.
- **unified**: `recordings` (rid = HM item id), `series`, `transcript_priority`.

## Method

1. **Window.** A candidate is an HM item whose duration minus the Drive duration lies in the window of the item's **upload batch** (see the next section): `legacy`, +2.3…+4.3 s, or `plain`, −0.7…+0.7 s. The batch is read from the HM file's `Last-Modified` in `chassidus/data/hosting/media_head`: before 2024-07-01 is legacy.
2. **Re-uploads fold together.** HM often holds one recording twice, for example the English Tanya shiurim once in a first upload and once in a second, or a maamar under both `Sefer HaMaamorim Melukat` and `Toras Menachem`. Items in the same library with the same part number and durations within 2 s count as one recording. The row names one item (`hm_item_id`, preferring a real category over `Trending`) and lists the rest in `hm_copy_item_ids` (80 rows have one) [V].
3. **Tier A: sequence.** Drive files are ordered within their folder and numbering scheme (`Shiur N`, `MG N`, unnumbered files by path). HM items are ordered by item id within a **sequence group**: the item's unified series (`Series #1` of Likkutei Amarim, Shaar Hayichud, …) if it has one, else its main category. `English Library / Trending`, a dump of ~110 re-uploads, is split by title (`Tanya Shiur`, `Basi L'gani`, `Hadran`, `Kuntres`, …). For each (folder, group) pair the script finds the longest chain that rises on both sides, each step at most 4 places on either side, and repeats on the files left over. Files in a chain of ≥ 3 are tier A. The step limit is what keeps chance out: without it, chains hopped across the 97-file unsorted Tanya folder or the 110-item Trending dump, and the shifted runs produced about 7 A rows per run. With it they produce none.
4. **Tier B: title agreement.** A file outside every chain whose in-window candidates fold to one recording is B if the titles agree; with several candidates it is B only if exactly one agrees. Agreement means the same Tanya book and chapters (`Perek 7 (3). Perek 8 (1)` ↔ `פרק ז פרק ח`, `Perokim 1-12` ↔ `פרקים א-יב`), or the same maamar or series: shared Hebrew heading words, a transliterated heading that matches the Hebrew one consonant for consonant (`Bosi LeGani` ↔ `באתי לגני`), shared Latin file-name words (`Lag Baomer` ↔ `02-18_lag_baomer_…`), or the same seif range, with no part number against it. A different year on the two sides cancels everything, and a year alone is never enough. Each rule was added after it showed up in a shifted run: perek numbers from different books, a series match with the wrong part number, a year-only match.
5. **Tier C** is everything else in the window. It is counted but not written.
6. **Chance rate.** The whole pipeline is re-run with every Drive duration shifted by −90, −60, −45, +45, +60, +90 s (and, for a tighter bound, every 15 s from ±30 to ±180 s). A shifted Drive duration matches no real HM copy, so whatever is still found is chance.

## Why two windows: the +3 s is an HM upload batch, not a library

In tier A, `delta_s` (HM − Drive) is **+2.9…+3.9 s, median +3.3, on all 143 legacy matches**, and **−0.5…+0.6 s, median +0.1, on all 97 plain matches** [V]. Every legacy item is in the Yiddish library, which is why an earlier pass saw this as "Yiddish +3.2 s, English +0.3 s". But the 6 Yiddish items uploaded in September 2026 (`להבין ענין נרות חנוכה תשכ"ו`, `פדה בשלום תשכ"ו`, matched to the yeshiva series on Drive) have no offset (−0.4…+0.2 s) [V]. So the offset belongs to HM's bulk upload of 2024-06-03, not to the language. 166 of the pool's 174 Yiddish items are from that upload; all 169 English items are later [V]. Across all of HM, 18,247 media files carry a 2024-06 date and 7,830 a later one [V]. Whether the English files of the 2024-06 upload also run 3 s long cannot be tested here, because none of them is Gurari's [E].

**Checked against otzer.** otzer has none of Rabbi Gurari's recordings: unified speaker 73 has no otzer term, and otzer's Gurarys are other people [V]. The check is therefore indirect, through the otzer↔HM matches in `unified/data/matches`. There, `dd` = otzer − HM peaks at **−3 s** (median −3.0 on 2,720 tier A/B pairs, 2,716 of them on legacy HM items) [V]. Tier A's own window (−4.5…−1.5) would force that, but tier B's window (−6.5…+1.5) admits 0 and still has 367 pairs at −3 against 18 at 0 [V]. So two independent sources, Drive and otzer, both have the shorter file, and **HM's legacy copies are ~3 s longer than the originals. otzer does not trim; HM added the time** [E: consistent with both; the 3 s is probably an intro or padding added when HM re-encoded, which the audio would confirm].

## Coverage by collection

| Collection | Audio files | A | B | Matched | On HM |
|---|---:|---:|---:|---:|---|
| `אידיש - היכל מנחם מונסי` | 186 | 143 | 20 | 163 (88 %) | Almost everything. Likkutei Amarim 31/46 (HM Series #1 stops at perek 18; Drive goes to perek 24), Shaar Hayichud 33/33, Igeres HaTeshuva 18/21, Igeres Hakodesh 26 4/4, Derech Mitzvosecha 15/15, Pesach Eliyahu 10/10, Mah Tovu 9/9, every maamar folder, the Likkutei Sichos 14 sichos, the Tanya sikkum 2/2, the sicha on Shaar Hayichud 4–5 (on HM as Likkutei Sichos 21 Hosafos Yisro), Moadim 6/8. Not on HM: `ונחה תשכ"ה` (1 file) |
| `תניא - אנגלית` | 161 | 45 | 1 | 46 | `1. Likkutei Amorim` Shiur 1–46: 46/46, the HM `Tanya Shiur` items. Not on HM: the 97 unsorted and 11 loosely sorted recordings (perek 18 on), `3. Igeres Hateshuva` (7) |
| `אנגלית - אנ"ש - עיון` | 121 | 23 | 2 | 25 | Only `תורת רבינו`: Basi Legani 5724 3/3, 5725 3/5, 5726 4/7, Podo BeSholom 5726 5/6, Kuntres Inyana 5/5, Hadran 5746 (5786 re-teach) 4/7, Bayom Ashtei Asar 1/3. Not on HM: all of Hemshech 5666 (both passes and the review series, 66 files), Shaar Hayichud (9), Vinacha 5725, Lehavin Neiros Chanuka 5726, Hadran 5746 (first pass) |
| `אנגלית - אנ''ש - גירסא` | 127 | 23 | 0 | 23 | 4 of 27 maamarim: VeDovid Avdi 6/6, BaChodesh HaShlishi 6/6, Ki Yishalcha 6/6, Behaaloscha 5/5. The other 23 folders (104 files) are not on HM |
| `אידיש - ישיבה` | 43 | 6 | 0 | 6 | Lehavin Neiros Chanuka 5726 3/3 and Podo BeSholom 5726 3/3 (both uploaded to HM in 2026-09). Not on HM: Hemshech 5666, Hemshech Pesach 5709, Kuntres Inyana, Bsha'ah She'alah 5725, Vayehi He'anan 5675, Vinacha 5725 |
| `אידיש - אנ"ש`, `אנגלית - ישיבה`, `גמרא`, `פרוייקט לקוטי שיחות`, `שונות`, `תרס"ו - נייאק - אידיש` | 40 | 0 | 0 | 0 | None of it |

All counts [V]. In short, the HM copies are the **Monsey Yiddish shul classes**, the **numbered English Tanya**, and **a handful of English maamarim**. Hemshech 5666 in every collection, Gemara, the Likkutei Sichos project, the yeshiva classes before 2026, and most of the English iyun and girsa have no HM copy. Per-folder counts are in `data/crosswalk/series/`.

## HM content that is not on Drive

13 of the 343 pool items have no Drive copy [V]:
- **7 items credited to Reb Shlomo Kaplan** (48443–48449, `Podo BeSholom (5726) / Series 1`, 58–80 min each). Their file names name Gurari (`mr504`), and they sit next to Gurari's own 4-part `Podo BeSholom (5726)` (`mr503`, author 73, matched to Drive). Only one of them, 48443, falls in a Drive file's window, and that file is Hemshech 5666 `5. ביום השמיני` Shiur 1, a different maamar and year: chance [V]. Either the credit is right and the file names are wrong, or they are a Gurari series that is not on Drive [E]. unified credits them to speaker 59 and has no flag on them [V]. This is worth a review row.
- `Tanya shiur` 20103, the first upload of English Tanya Shiur 1: 3,208 s, 14.8 s shorter than the Drive file. The re-upload 26553 (3,223 s) matches [V]. A different cut [E].
- `ארבעה ראשי שנים הם #4` (4982): Drive has only 3 shiurim, and those match HM #1–#3 [V].
- Two Yiddish Moadim talks, `מאי חנוכה` (5062) and `תשובה תתאה ועילאה` (5065); a 13-minute segment of the 19 Kislev 5787 farbrengen (49206, uploaded 2026-12-04); and item 19538, a listing in `פרשת השבוע` that has a duration but no file.

## What unified gains

unified has 335 recordings of speaker 73 [V]. The crosswalk reaches **330** of them, counting re-uploads [V].
- **No work.** 118 have no `work`, mostly because the English items sit only in `Trending` with titles like `Tanya Shiur` [V]. The crosswalk covers **114**. For 108 of them the Drive folder names the work: 89 English Tanya shiurim (Likkutei Amarim, and `part_ref` gives the perek), Kuntres Inyana 5, Basi Legani 5726 4, Hadran 5746 4, Basi Legani 5725 3, Podo BeSholom 5726 2, Bayom Ashtei Asar 5731 1. The other 6 are Moadim talks, where Drive gives only the occasion (`Lag Baomer`, `Purim`, …) [V]. The 4 not covered are 5062, 5065, 20103 and 49206, listed above.
- **No section.** All 17 recordings that have a work but no section are covered; Drive gives the maamar and seif range (`באתי לגני תשכ"ד`, `Shiur 2 (3-4)`) [V].
- **transcript_priority.** 131 rows are speaker-73 recordings (114 `no_work`, 14 `no_section`, 3 `near_dup_within`+`no_work`). The crosswalk covers **128**, so the taxonomy question can come from the Drive folder instead of a transcript [V]. The 3 near-duplicate rows are pairs of Trending re-uploads (20261/26787, 20374/47194, 21097/47604), and the crosswalk folds each pair as one recording [V].
- **Series.** Seven unified series map one-to-one onto Drive folders (`unified_series_id` in `series/`): 701 ↔ Monsey Likkutei Amarim, 677 ↔ Shaar Hayichud, 658 ↔ Igeres HaTeshuva, 644 ↔ Igeres Hakodesh 26, 19305 ↔ Derech Mitzvosecha, 705 ↔ Tanya sikkum, 63196 ↔ English Kuntres Inyana [V]. Every other match lands in an HM category that unified does not treat as a series; the Drive folder supplies that grouping.
- **Attribution.** The HM author index under-reports him: `items_count_en` is 0, yet 169 of his items are in the English library [V].

## Other findings

- `אידיש - היכל מנחם מונסי/כימי צאתך תשל"ט`: `MG Pesach 1.mp3` and `Shiur 1.mp3` both match HM 5014 with the same duration. The catalog already flags them `same_size_duplicate` [V].
- On HM, a maamar is often under two or three categories, for example `Sefer HaMaamorim Melukat` and `Toras Menachem` for Bosi LeGani 5724. These are separate items with the same file name (47861 and 48278) [V]. The crosswalk lists the second in `hm_copy_item_ids`.

## Re-running

```sh
python3 gurari/scripts/hm_crosswalk.py            # rebuild data/crosswalk/
python3 gurari/scripts/hm_crosswalk.py --check    # rebuild in memory, compare with the committed files
python3 drive-sync/scripts/shards.py verify gurari/data/crosswalk/hm gurari/data/crosswalk/series
```

Re-run it after a sync adds decoded durations, after a new Drive crawl, or after a chassidus.com or unified rebuild. The output is deterministic [V: `--check` after a rebuild]. When most files have decoded durations, check `delta_s_tier_a` in `summary.json`: if the decoded durations move the plain-batch deltas, the ±0.7 s window may need widening.
