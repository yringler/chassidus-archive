# What the channel has that the archive doesn't

Built by [`../scripts/overlap.py`](../scripts/overlap.py) from committed data only (no network, no audio): `../data/overlap_items/` (one row per video), `../data/overlap.json` (totals, estimate, tables) and `../data/overlap_strata.json` (every test with its control). The headline table is from the rerun of 2026-12-18 after playlists filled teachers in (9,540 videos with an archive speaker, 2,139 with a teacher the archive lacks, 1,113 with none). The tables further down are from the first run, on the title-only attribution of commit 8c9a73c (9,235 / 2,121 / 1,436); playlists moved the estimate by less than 15 h, so they were not redone. `overlap.json` always holds the current figures. Rerun the script after `build.py`; it reads whatever `data/items` holds.

## Answer

Of **12,792 videos (10,484 h)**:

| | Items [point, low, high] | Hours [point, low, high] |
|---|---|---|
| Detected by metadata as copies of something a source holds | 2,937 (2,788–3,058) | 2,720 (2,662–2,759) |
| Held, after adding the HM/otzer copies a duration window misses | 3,798 (2,788–4,425) | **3,317 (2,662–3,728)** |
| **New** (not in any source) | 8,994 (8,367–10,004) | **7,167 (6,757–7,822)** |

(`overlap.json` `estimate`.) The low end of "held" counts only what the tests detect; the high end adds HM and otzer copies the tests cannot see, at the rate the chasidut audio checks measured, and gives the videos with no speaker the same rate as the rest. A hard lower bound that needs no matching at all: for each archive speaker, hours here minus every source's hours of that speaker, summed, is **2,242 h new** (`new_hours_floor_by_speaker`); the estimate is far above it.

**Where the held part is.** Almost all of it is **chasidut.net**: 2,628 videos (2,486–2,731), 2,531 h (2,468–2,581). The channel and video.chasidut.net are the same publisher's two outlets until 2021: the titles are the same words (1,939 videos have a chasidut item with exactly the same title words, 1,838 of them within a second of the expected duration), and the upload dates agree (below). Copies of what otzer and HM hold directly: **408 videos (374–447), 291 h (272–315)**; another 286 videos (247 h) are copies of chasidut items that the chasidut HM pass found on HM. gurari: 41 videos (32–49), 35 h. mgourarie, zichronos and baras: nothing above chance.

**By upload year** (`by_upload_year`, hours held of hours uploaded, point): 2014–2020 are 75–95% copies of chasidut.net (2015: 232 of 245 h; 2020: 796 of 1,131 h); 2021 is 297 of 1,153 h; **2022–2026 are almost all new** (2022: 72 of 1,346 h; 2023: 30 of 1,519 h; 2024: 71 of 1,328 h; 2025: 29 of 1,267 h; 2026: 27 of 941 h). chasidut.net itself added 1,009 items in 2020, 422 in 2021, 249 in 2022 and under 80 a year since: the channel carried on after the site slowed.

### By speaker

`overlap.json` `by_speaker` (top 22 by hours, then the rest); `dup_hours_est` and `new_hours_est` are [point, low, high] of the detected part (no HM/otzer extrapolation per speaker).

Most **new** hours:

| Speaker | Videos | Hours | New hours | Held hours | Source hours of the speaker |
|---|---:|---:|---|---|---:|
| R' Yossi Paltiel | 730 | 631 | 606 (594–612) | 26 | 22 |
| R' Chaim Shalom Deitch | 544 | 551 | 368 (351–379) | 183 | 5,025 |
| R' Yossi Jacobson | 272 | 340 | 334 (326–334) | 7 | 361 |
| R' Yosef Klyne | 186 | 346 | 304 (298–307) | 42 | 60 |
| R' Yoel Kahn | 585 | 492 | 267 (256–278) | 225 | 4,533 |
| R' Asher Farkash | 567 | 290 | 257 (252–266) | 33 | 342 |
| R' Mendel Wechter | 946 | 444 | 255 (245–268) | 189 | 872 |
| R' Zalman Gopin | 155 | 296 | 211 (208–218) | 84 | 1,295 |
| R' Shlomo Kaplan | 294 | 339 | 191 (182–210) | 149 | 734 |
| R' Yakov Moshe Wallberg | 175 | 239 | 189 (183–199) | 50 | 18 |
| (no speaker) | 1,436 | 1,517 | 980 (956–1,005) | 536 | |
| 176 other speakers, incl. the 78 teachers the archive lacks | 4,044 | 2,989 | 2,405 (2,322–2,462) | 584 | |

Teachers the archive has no speaker for at all (`new_speakers.json`; 2,121 videos, 1,319 h): about 98 h of them match a source copy (`by_speaker_known` `new_speaker`), so **~1,220 h are new teachers' material**.

Most **held** (duplicate) hours: R' Yoel Kahn 225 h, R' Sholom Ber Levin 200 h (all but 6 of his 206 h: his halacha classes are on chasidut.net), R' Mendel Wechter 189 h, R' Chaim Shalom Deitch 183 h, R' Shlomo Kaplan 149 h, R' Leima Wilhelm 103 h, R' Zalman Gopin 84 h, R' Shlomo Zarchi 77 h, R' Moshe Gourarie 77 h, R' Zushe Alperovitz 68 h; and 536 h of the videos with no speaker.

### Who had it first (evidence, not proof)

For the 2,483 `likely_dup` videos (`direction`, rebuilt 2026-12-20): **archive earlier 571, YouTube earlier 237, undecidable 1,675**.

Since 2026-12-20, 9,375 videos have an exact upload day from the watch page (`items.upload_date_method` `watch_page`, from the audio pass; [../data/README.md](../data/README.md)), and their `yt_window` is that day ±1 instead of the listing's "N years ago" range. That decided 742 pairs that were undecidable (475 archive earlier, 267 YouTube earlier); no video's `status` changed. Most of the newly decided chasidut pairs are the same publisher posting to both outlets a few days apart, not one copying the other later.

- chasidut: 412 / 222 / 1,627. Of the 222 YouTube-earlier pairs, 203 are within 30 days (the site's `added` day a median 4 days after the YouTube upload) and 5 more than a year apart. Of the 412 archive-earlier ones, 282 are within 30 days and 115 more than a year: those are classes the site had a year or more before, re-uploaded, spread over every upload year. Undecidable remains the normal case where the video's date is still only the listing's, because the two were posted at the same time: for 2,148 of 2,276 likely chasidut pairs (2026-12-18, listing dates only) the site's `added` day fell inside the video's upload window, and the listing date minus `added` was 31 days at the 10th percentile, 191 at the median and 347 at the 90th, which is what posting both on the same day looks like when YouTube shows "N years ago" rounded down (this is also why `yt_window` ends at the listing date).
- HM: 51 / 0 / 25. HM's own dates are a bulk-upload day (2024-06-03 for 17,303 files), a ceiling only, so HM can never be shown later. Where the HM recording has an otzer twin uploaded in 2013–2014 (R' Yoel Kahn's and R' Shalom Charitonov's "א חסידיש'ער געדאנק אויפן פרשה"), the archive had it first. R' Leima Wilhelm's Tanya classes (YouTube 2020–2022; on HM as "פרק יב - #2") are undecidable: HM may have taken them from the channel.
- otzer: 108 / 15 / 20. The YouTube-earlier ones are classes otzer uploaded in 2024 after the channel had them, such as R' Asher Farkash's n 7168 "חג השבועות זכרונות פון שבועות מיטן רבין" and n 7208 "ימי תשלומין למתן תורה…" (YouTube by 2023-12, otzer 2024-09-29).

So the metadata supports the owner's account in both directions, but weakly: copies taken by the channel are mostly re-uploads of old chasidut.net and otzer material, and copies taken from it are visible only where the other side has a real first-appearance date (chasidut `added`, otzer upload, Telegram post). Direction is not meaningful for `weak` rows: their candidate is usually a chance hit.

## Method

### Sources compared

Every committed source with per-item durations: otzer and HM (`unified/data/recordings` `duration_s`, `speaker_id`, `src`), video.chasidut.net (`chasidut/data/items` `duration_s`, `unified_speaker_id`), gurari (`gurari/data/audio/files` `source_duration_s`, speaker 73), mgourarie (`catalog/files` `source_duration_s`), zichronos (`recordings` `dur_sec`, speaker from `archive_ids`) and baras (`audio/files` `source_duration_s`; no archive speaker). chabadorg, chabadlibrary and hebrewbooks are texts, drive-sync is code: no durations.

### Windows, from the data

For a YouTube video and a source item, delta = source duration − YouTube duration. Counting same-speaker pairs of videos ≥ 300 s by delta (`overlap.json` `delta_hist`, −12…+12 s) shows where copies sit against a flat floor of chance pairs:

- **chasidut: −1 s** (2,963 pairs against ~1,180 in every other bin). The site's listing is one second short of YouTube's, always: nothing at 0 or −2.
- **HM: +3 s, and +2** (991 and 786 against ~690). HM puts its ~3.8 s spoken intro in front (INGESTING.md); YouTube is the version without it. Window +2…+3.
- **otzer: 0 s** (875 against ~740). Window ±0.5 s (otzer durations are mostly whole seconds).
- **gurari: −1 s** (92 against ~50; decoded float durations, window −1.6…−0.4).
- mgourarie, zichronos, baras: no peak. They get a ±1 s (±1.5) window and are tested anyway; nothing comes out above chance.

One-second windows are chosen because the peaks are one or two seconds wide and the floor is high: within one speaker there are hundreds of chance pairs per second of delta. Wider windows add chance faster than copies. The cost is that copies re-trimmed at the head or tail fall outside; that is what the sensitivity correction below is for.

### Tests and the control

Per source, per mode (`same`: both sides the same archive speaker; `compat`: one side has no speaker; `any`: different speakers allowed), per duration band (short < 300 s, mid 300–1,800 s, long ≥ 1,800 s):

- `single`: a candidate in the window;
- `run`: the video and one at most 3 places later in channel order both have candidates of one speaker that are 1–3 apart in the source's own order (consecutive parts uploaded together);
- `title`: a candidate in the window widened by 1 s whose title words agree (Dice ≥ 0.6 over normalized words: points, quote marks and punctuation removed, a few stop words like הרב, חלק, שנת dropped). Titles are text, so this is a derived signal; the control below counts how often it agrees by chance.

**Control:** every test is run again with all YouTube durations shifted by −29, −19, −13, −7, +7, +13, +19 and +29 s. Small shifts keep the local density of durations (long shifts move short videos into a different density and gave a biased control in a first run); none lands on a peak. The control count is what the test finds by chance. A stratum is **used** only in modes same or compat, with at least 5 videos, above every control and at least 3 Poisson sigmas above the mean control. Its precision is 1 − mean control / real. All 123 strata with a count (real or control) are in `overlap_strata.json`. The main ones (long band, real vs mean control, precision):

| Source | single same | single any | run same | title compat |
|---|---|---|---|---|
| chasidut | 1,533 vs 396 (0.74) | 5,653 vs 4,992 (0.12) | 288 vs 0.6 (1.00) | 1,788 vs 31 (0.98) |
| HM | 725 vs 560 (0.23) | 5,831 vs 5,818 (0.00) | 40 vs 1.2 (0.97) | 14 vs 2.4 (0.83) |
| otzer | 246 vs 221 (0.10, not used) | 4,748 vs 4,760 (0.00) | 12 vs 0 (1.00) | 46 vs 5.9 (0.87) |
| gurari | 83 vs 48 (0.42) | 1,541 vs 1,465 (0.05) | 2 vs 0 | 13 vs 0.8 (0.94) |

A single duration means something only within one speaker: across speakers ("any") the chance count equals the real one for HM and otzer, and HM with one side speakerless (compat) is only 8% above chance. Runs and titles are what make single videos decidable.

### Per-video status (`overlap_items`)

The used strata are ordered by precision. Each gets a **residual precision**: its control set against the videos no more precise stratum already holds, so a stratum whose true copies are nearly all caught by a title test does not lend its precision to the chance hits it has left. A video's `p_dup` is the residual precision of the first stratum it is in. Status: `likely_dup` p ≥ 0.75 (2,493 videos, 2,486 h), `possible` 0.5–0.75 (11, 2 h), `weak` in a used stratum but p < 0.5, so mostly chance (3,276, 1,782 h), `new` in no used stratum (7,012, 6,214 h). The weak group holds an estimated ~500 true copies that metadata cannot single out; they are counted in the estimate, not per video.

### The estimate

Tier 1 is the videos in strata of precision ≥ 0.75, tier 2 the videos in the other used strata and not in tier 1. Each tier is (real − control) / (1 − control / N): with chance rates up to 40% in tier 2, a true copy is often also a chance hit, and the plain difference real − control would undercount copies by that rate. [point, low, high] use the mean, largest and smallest of the eight controls.

**Copies a window misses.** HM re-trims its copies, so many true copies are not 2–3 s longer. The chasidut audio checks measure how many: of 359 HM copies of chasidut items confirmed by audio (`chasidut/data/hm_pass`, verdict same), 93 (26%, 22–31%) have HM − site in +3…+4 s, the same window shifted by the site's −1 s; of 805 tight-band otzer size matches (90% audio-confirmed), 196 (24%, 22–27%) have otzer − site in +0.5…+1.5 s. The point estimate divides the HM and otzer detections among videos no other source claims (157 and 110 videos, 125 h and 68 h) by those rates; the high end uses the low end of the rates and also applies the known-speaker rate to the 1,436 videos with no speaker. This is the least certain part of the estimate (it assumes YouTube–HM copies are trimmed like chasidut–HM ones) and it is why the range is about 1,000 h wide.

### Inside the channel

25 videos (17 h) repeat an earlier video exactly (same title words, length within 1 s; control 2.8): `repeat_of`. They are counted as videos here; the new-hours figure includes their ~17 h twice.

## Examples

Right (`likely_dup`):

- n 388 "דרך מצוותיך מצות אחדות ה' חלק ד" (3,505 s) = chasidut 8916 "דרך מצוותיך מצות אחדות ה חלק ד", −1 s, in a run; the site added it 2015-11-06, the video is from 2015 (undecidable: same time).
- n 2474 "Likkutei Sichos Parshas Vaschanon Chelek 14 Sicha 2, Part 2 R' Moshe Gourarie" = chasidut 14164 of the same title, −1 s.
- n 4660 "ספר של בינונים פרק י״ב חלק ב׳, הרב לימא וילהעלם" = HM "פרק יב - #2", +3 s, in a run of his Tanya classes.
- n 3100 "תורה אור פרשת בא ד"ה בעצם היום הזה חלק ב' - הרב יואל כהן" = otzer "תורה אור פרשת בא ד"ה בעצם היום הזה – חלק ב'", 0 s, title 0.89.
- n 3246 "תורה אור לפורים ד"ה יביאו לבוש מלכות, חלק ד' - הרב משה גורארי'" = gurari "תורה אור ד"ה יביאו לבוש מלכות - שיעור 4", +0.2 s.

Wrong-looking, and labelled so:

- `weak` chasidut single matches: n 9131 "מאמר הרבי לשבועות ויהי ביום השלישי תש"ל, הרב חיים שלום דייטש" against chasidut 6439 "הלכות מוקצה בנושא טולטול כלאחר יד" (same speaker, −1 s, chance); n 6671 "Melava Malka … Rabbi Ephraim Piekarski" against chasidut 1237 "שער היחוד והאמונה - פרק א חלק א".
- `weak` HM single matches: n 6263 "לקוטי אמרים תניא פרק ט"ז חלק ג', הרב לימא ווילהעלם" against HM "ביום השמיני עצרת - 3" (+3 s, chance). Some weak ones are right but undecidable by metadata: n 2970 "שער היחוד והאמונה פרק ז חלק ו הרב לימא וילהעלם" against HM "פרק ז - #6".
- otzer runs where one side has no speaker looked 81% precise overall, but the videos left once title matches are removed were chance (n 8008 "ליקוטי שיחות חלק כ"ה … הרב מענדל וועכטר" against "מאמר הרבי הריי"צ ד"ה אני לדודי תש"ט – חלק י"ז"); residual precision puts them at weak.
- Some `likely_dup` chasidut rows name the right series but a neighbouring part (n 2202 "התוועדות בנושא אמונה ובטחון חלק ב'" against chasidut 13939 "… חלק א", title 0.93): the run is real, the listed partner is the nearest title. Audio decides.

## What audio must confirm next

Audio of YouTube videos **cannot be fetched from this container**: YouTube answers per-video requests from a datacenter address with a bot check ("Sign in to confirm you're not a bot"), and the catalog does not work around it (no cookies, no alternate player clients, no proxies). So the check runs on the owner's computer: section "Audio check" below, runbook [audio-check-runbook.md](audio-check-runbook.md).

## Audio check

**Status: pending run.** Nothing has been measured yet; every figure marked *pending run* below is filled in from `../data/audio_checks.json` once the owner's first batches are pushed.

### What runs

[`../scripts/audio_pass.py`](../scripts/audio_pass.py) (through `audio_check.py run`) goes through the whole channel in batches of about 50 GB of downloaded audio: it downloads each video's audio, compares it with its archive candidates, makes the mp3 (owner, 2026-12-18: mono 64 kbps, `derived_from_youtube_audio`), uploads it to R2 unless the audio confirms it as a copy of a chasidut.net item (those are already in R2), verifies the upload, and deletes the batch. Every video gets a row in `../data/audio_pass/` (state, verdict, the candidates with their scores, R2 key and hashes). So this is a **full pass**, not only a sample: the estimate below becomes a count as batches come in.

**Candidates per video** (`audio_check.Cands.for_pass`, at most 8): every match `overlap_items` lists with playable audio; the speaker's 3 HM recordings nearest to +3 s among those 180 s shorter to 120 s longer (HM re-trims its copies by up to minutes: chasidut's HM pass); and per source the speaker's items within ±10 s of the source's window centre (2 nearest), or with no archive speaker any item within ±2 s (1 nearest). So the pass also looks for copies the duration windows missed (re-trimmed HM copies, and others within ±10 s). Over the whole channel this gives 3.0 candidates a video on average; 2,628 videos get none (mostly no archive speaker and no source item within ±2 s), and count as `no_candidate`.

**Comparison** (as chasidut's audio check, INGESTING.md §2): loudness envelopes (0.25 s frames) cross-correlated, same if r ≥ 0.7, different if r < 0.4.

- Stage 1: a 120 s window at 45% of the video against the archive file's stretch around it, searched over archive − YouTube time from min(0, Δ) − 60 s to max(0, Δ) + 60 s (Δ = the duration difference: a head trim moves the middle by Δ, a tail trim by 0).
- Stage 2, when stage 1 reaches 0.4: three 180 s windows (start at 15 s, middle at 45%, end 30 s before the end), each searched over ±180 s, so YouTube's own intros and outros, HM's ~3.8 s spoken intro and HM's re-trims are found wherever they are; HM audio is never compared from t = 0. The score is the second-best window (two windows must agree).
- A video is `same` when any candidate scores ≥ 0.7, `unclear` when the best is 0.4–0.7, else `different`; `no_candidate` when the rules found nothing to compare.
- For each same pair the window offsets say how the archive copy differs from the YouTube audio: `head_s` (+3.8 for HM's intro), `tail_s`, and `mid_shift_s` (a cut in the middle). `audio_checks.json` `copies_vs_youtube` has them by source.

**Calibration.** The sample's decoys (below) are known-different pairs of the same speaker; their scores (`calibration`) show whether 0.4 / 0.7 hold on this material. Before any YouTube audio existed, the whole pipeline was run here with "YouTube" audio built from archive files (the file re-encoded to opus with 7 s of silence in front): true pairs scored 0.93–0.99 with the expected offsets (chasidut −7 s, HM −3.25 s: the 7 s minus HM's intro), unrelated candidates 0.15–0.25, decoys up to 0.38.

### The sample (first batch)

Drawn by `audio_check.py draw` (seed 20261218) from `overlap_items` of commit 20c8693 (after playlists) and committed in `../data/audio_checks/` (one row per pair). Videos of at least 90 s. `run --sample` runs these 198 videos first, so rates per stratum come early; the full pass then measures every video anyway. In parentheses, the populations the design was written for (the first run, before playlists filled in teachers); the sample is drawn from the current ones:

| Stratum | Rule (`audio_check.py` docstring) | Population now (at design) | Drawn | Candidate pairs | Decoys |
|---|---|---:|---:|---:|---:|
| a | likely_dup, best chasidut | 2,261 (2,276) | 20 | 20 | 15 |
| b | likely_dup, best HM or otzer | 219 (214) | 30 | 61 | 30 |
| c | weak, best chasidut | 2,348 (2,496) | 30 | 30 | 18 |
| d | weak, best HM with a same-speaker HM match | 393 (636) | 30 | 90 | 30 |
| e | new, R' Deitch, Yoel Kahn, Wechter, Shlomo Kaplan, Gopin, Leima Wilhelm, 8 each | 736 (723) | 48 | 69 | 0 |
| f | new, uniform (e's videos excluded) | 7,168 (7,012) | 40 | 70 | 0 |

d's rule reads "best HM (same speaker)" literally: weak videos whose best stratum is HM and that have an HM match of the same speaker (393). Weak videos with any same-speaker HM match, whatever their best stratum, would be 655; the rest of weak (400 videos, 178 h) is the group `W_rest`. e: 29 of the 48 videos have no HM recording of their speaker within ±10 s of +3 s and so no candidate (`none_found`), so e as designed tests HM re-trims of up to about 10 s only; the pass's wider HM search (above) covers those videos too. f: 17 of 40 have no candidate.

### Results

*Pending run.* When batches are in, this section gets: verdicts per stratum with Wilson intervals (`sample_strata`); the full pass by estimate group (`full_pass.groups`: A–E as the strata, `B_rest`, `W_rest`, `F_rest` the rest of likely, weak and new) with the corrected held / new hours (`full_pass.estimate`, measured videos as measured, the rest at their group's rate) against the metadata estimate (held 3,317 h, 2,662–3,728); which source each confirmed copy is of (`same_by_source`); how HM, otzer and chasidut copies differ from the YouTube audio (`copies_vs_youtube`); and what is in R2 (`full_pass.r2`).

## Columns

### overlap_items/ (key `n`, one row per video)

| Column | Meaning |
|---|---|
| `n`, `video_id`, `duration_s`, `speaker_id`, `new_speaker` | From `items` |
| `band` | `short` < 300 s, `mid` < 1,800 s, `long` |
| `status`, `p_dup` | `likely_dup` / `possible` / `weak` / `new`; residual precision of the video's best stratum |
| `best` | `<source>:<test>_<mode>` of that stratum, null for new |
| `sources` | Sources with a used match |
| `matches` | Up to 3 candidates per source (1 when its p < 0.5): `src`, `id` (otzer/HM: unified `rid`; chasidut: items `key`; gurari, baras, mgourarie: catalog `key`; zichronos: recordings `key`), `delta` (source − YouTube, s), `same_speaker` (true, or null when one side has no speaker), `title_sim` (Dice of title words), `in_run`, `test`, `p`. Ordered: run partners, title agreement, same speaker, nearest delta |
| `chasidut_in_archive` | The matched chasidut item's own overlap method when otzer/HM hold it (`audio_hm`, `size_otzer_A`, `size_otzer_B`) |
| `yt_window` | [earliest, latest] upload day from the relative listing date: a year back for "N years ago", a month for months, a week for weeks |
| `source_first_date` | [source, date, method] of the earliest dated matched copy (method `chasidut_added`, `otzer_upload`, `id3_date`, `hm_file_modified`, `drive_modified`, `telegram_posted_at`, `feed_date`) |
| `direction` | `archive_earlier`, `youtube_earlier`, `undecidable`; null for new |
| `repeat_of` | `n` of an earlier video with the same title words and length within 1 s |
| `method` | `duration_window+control` |

### audio_pass/ (key `n`, one row per video; `scripts/audio_pass.py`)

| Column | Meaning |
|---|---|
| `n`, `video_id`, `duration_s` | From `items` |
| `state` | `pending` (not reached), `downloaded` (in a batch now), `compared` (verdict, no upload yet: `--no-upload` or an upload to retry), `uploaded`, `skipped_copy` (audio-confirmed copy of a chasidut.net item: not uploaded), `gone` (YouTube no longer serves it), `failed` (download failed; retried) |
| `batch` | Batch number of the run that last handled it |
| `yt_format`, `yt_bytes`, `yt_sha256` | The downloaded YouTube stream: `<format_id> <codec> <kbps>k <container>`, size, sha256. The stream itself is deleted |
| `yt_upload_date` | YouTube's exact upload date (from the download; `items.upload_date` is only approximate) |
| `verdict` | `same`, `unclear`, `different`, `no_candidate`, or `archive_error` (an archive file could not be read and nothing else matched; counted as unchecked) |
| `same_as` | `[src, id, score]` of the best-scoring candidate (the match when `same`) |
| `cands` | Every pair compared: `[src, id, role (c candidate, d decoy), delta (archive − YouTube duration, s), s1 (stage 1 r), s2 (stage 2 score or null), window scores, window offsets (archive − YouTube time, s), (error)]`; ids as `overlap_items.matches` |
| `r2_key`, `bytes`, `sha256`, `md5` | The uploaded object, verified by a HEAD after the PUT, and again after its move from `ytchassidus/staging/<video_id>.mp3` to its readable key ([r2-layout.md](r2-layout.md)); a move updates `updated` |
| `method`, `audio_format` | `derived_from_youtube_audio`; `mp3 64k mono 44100 Hz (libmp3lame) from youtube <yt_format>` |
| `out_duration_s`, `uploaded_at` | Length of the mp3 (ffprobe; within 2 s or 1% of the listing, else held back as `compared`), upload time |
| `duration_note` | Empty when the mp3 matches the listing. `stream_shorter_than_listing`: the owner approved uploading it although YouTube's own audio stream is shorter than the listed length (seen twice on separate downloads: the video runs on after the sound ends); the mp3 is as long as that stream (`audio_pass.py --accept-short`, owner 2026-12-21). Also in the R2 object's metadata (`duration-note`) |
| `error`, `updated` | Last error, if any; when the row last changed |

### audio_checks/ (key `n`, one row per sample pair; `scripts/audio_check.py`)

`stratum`, `vn` (the video's `n`), `video_id`, `duration_s`, `speaker_id`, `role` (candidate / decoy), `picked_by` (listed, nearest_hm, nearest_same_speaker, nearest_any, decoy, none_found), `mode` (full: stage 2 always; mid_first: stage 2 when stage 1 ≥ 0.4), `src`, `id`, `delta`, `url`, `size`, `adur` (the archive file read by Range requests); filled by `build` from `audio_pass`: `yt_status`, `score`, `win_scores`, `win_offsets`, `verdict` (same / unclear / different / unavailable), `item_verdict` (the video's), `head_s`, `tail_s`, `mid_shift_s`.

`audio_checks.json`: `seed`, `sample` (drawn per stratum, pool sizes), `populations` (estimate groups at the draw), `status` (pending run / partial run / complete), `sample_strata`, `full_pass` (`states`, `groups`, `same_by_source`, `estimate`, `r2`), `calibration`, `copies_vs_youtube`.

### overlap.json

`params`, `status` (counts and hours by status), `estimate` (held and new, [point, low, high], with the HM/otzer correction and the per-speaker floor), `total`, `by_speaker_known` (archive speaker / new teacher / none), `by_band`, `by_upload_year`, `by_source` (with `excluding_other_sources` for HM and otzer), `archive_sites` (otzer ∪ HM alone, and likely/possible videos by route), `channel_repeats`, `title_exact` (videos whose title words equal a source item's, any duration), `sensitivity`, `direction`, `delta_hist`, `by_speaker`. `overlap_strata.json`: one row per (source, test, band) with real, control mean/min/max, precision, residual precision and `used`.
