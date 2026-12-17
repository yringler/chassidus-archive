# chasidut.net: what it is and what is on it

Survey of 2026-12-16/17. Numbers come from [`../data/summary.json`](../data/summary.json), [`../data/categories.json`](../data/categories.json), [`../data/teachers.json`](../data/teachers.json) and [`../data/overlap.json`](../data/overlap.json); how they were captured is in [`../raw/README.md`](../raw/README.md).

## Contents

1. [Two sites](#two-sites)
2. [The archive: video.chasidut.net](#the-archive-videochasidutnet)
3. [How to enumerate everything](#how-to-enumerate-everything)
4. [Counts](#counts)
5. [Speakers](#speakers)
6. [Media files, size and hours](#media-files-size-and-hours)
7. [What the archive already has](#what-the-archive-already-has)
   - [Audio check of the overlap](#audio-check-of-the-overlap)
8. [Quirks](#quirks)
9. [Gaps](#gaps)

## Two sites

- **chasidut.net** (`https://chasidut.net/`) is a small WordPress front page (WordPress REST API open): 2 posts ("חדשות האתר!", 2022-01-01; "התוועדות י"ט כסלו ה'תשפ"ו", 2025-12-04), 3 pages (sign-up for alerts, and two live-stream pages, "שידור חי – צמח צדק" and "שידור חי – מעייני ישראל"), one category. It holds no recordings of its own; its banner links to the archive. Recorded in [`../data/wordpress.json`](../data/wordpress.json).
- The old Joomla download area the archive's menu still links as "מערכת קבצי שמע" (`http://chasidut.net/index.php?option=com_remository&Itemid=34`) is **dead**: it redirects to the WordPress home page.
- **video.chasidut.net** is the archive: a **PHPmotion V3** video CMS (Apache 2.2.15 on CentOS, PHP 5.3.3), plain HTTP, no sign-in needed to read or download. Everything below is about it.

## The archive: video.chasidut.net

- **Item pages.** `videos/<id>/<slug>` (video) and `audio/<id>/<slug>` (audio). The slug is ignored: `videos/<id>/` serves the same page. A video page names three files built on one random 20-character token: the video `uploads/<token>.mp4`, its audio `uploads/audio/<token>.mp3`, and a "דף מקורות" (source sheet) `uploads/mekorot/<token>.zip`. It gives the title (`<title>`), Description, Tags, Added (`dd-mm-yy`), Views and the uploader ("Connect with <member>"). It does **not** give the category or the duration.
- **Listings** give what the item page lacks. Every listing shows 12 items per page with title, description, Views, **Duration** (`hh:mm:ss`), Uploaded date and tags. The lists are: `videos/load/recent` (all videos, newest first), one list per teacher `videos/load/<key>` (really one per uploader account, see [Speakers](#speakers)), `videos/load/special`, `category/<slug>` (29 categories, each item in exactly one), `subcategory/<id>/<slug>` (697 subcategories under the 29 categories: Tanya chapters, Torah Or and Likkutei Torah parshiyos, Tehillim chapters, years of maamarim …) and `audios/load/recent` (the 36 audio items). Pages are `<list>/<n>`.
- **Audio section.** 36 audio items (ids 31–68), uploaded 2010-08-06 to 2012-01-06, mostly by the member `vais`, 19.3 hours. Their pages give no date or play count; the audio listing does (`Played`, `Duration`, `Uploaded`).
- **Other endpoints seen.** `download.php?vid=<id>&ext=mp3|mp4` (a PHP download that sends `Content-Disposition` with the slug as file name; not used: the static `uploads/` files are HEADed instead), `make_player.php?vid=<id>&player_token=…` (the player iframe), `members/<name>` (member pages: 6 videos each), `rss.php` (broken, see [Quirks](#quirks)). No sitemap; `robots.txt` is empty.

## How to enumerate everything

Three independent routes, all captured:

1. **The `recent` list**: 1,006 pages, **12,068 videos**.
2. **Categories** (sidebar counts sum to 12,066) and their 697 subcategories (1,319 pages); the 29 category lists hold 12,066 distinct videos, every one also on `recent`. Two videos are on `recent` but in no category (312 "לא ידוע", 3137 "קשה לך ?"). 11,397 items sit in exactly one subcategory, 707 in none; every subcategory holds at least one item.
3. **Every id**: `videos/1` … `videos/15794` and `audio/1` … `audio/368` (the highest listed id plus 300). 12,068 video pages are live, exactly the `recent` set; 3,723 answer "The item could not be found or has been removed" (3,423 inside 1–15,494, the 300 probed past the end) and 3 (12757, 12814, 12923) answer a blank page template with no item (probably unapproved or private uploads). 36 audio pages are live (ids 31–68), exactly the audio list.

So the three routes agree: **12,068 videos + 36 audio items = 12,104 items**, no live item missing from a listing and no listed item without a live page. The id space has gaps (deleted uploads), none of them live.

## Counts

**By kind.** 12,068 video, 36 audio. Total **7,772.5 hours**: 7,756.9 from the listings (12,077 items) and 15.7 estimated for the 25 of 27 items whose listing says `00:00` (24 videos, 3 audio); see Media.

**By year added** (items, hours):

| Year | Items | Hours | | Year | Items | Hours |
|---|---:|---:|---|---|---:|---:|
| 2009 | 528 | 313.4 | | 2018 | 932 | 711.7 |
| 2010 | 994 | 500.9 | | 2019 | 808 | 693.1 |
| 2011 | 892 | 489.3 | | 2020 | 1,009 | 867.2 |
| 2012 | 922 | 615.1 | | 2021 | 422 | 262.5 |
| 2013 | 1,009 | 569.4 | | 2022 | 249 | 169.2 |
| 2014 | 1,028 | 570.5 | | 2023 | 46 | 22.9 |
| 2015 | 1,048 | 665.0 | | 2024 | 46 | 22.4 |
| 2016 | 908 | 548.4 | | 2025 | 55 | 27.5 |
| 2017 | 1,129 | 693.5 | | 2026 | 79 | 28.7 |

First upload 2009-06-24, latest 2026-11-23: the site is still updated (weekly halacha classes of R' Sholom Ber Levin in 2026).

**By category** (items; hours; subcategories):

| Category | Items | Hours | Subcats |
|---|---:|---:|---:|
| תניא - ספר של בינונים | 1,624 | 898.7 | 57 |
| הלכה | 1,553 | 1,164.6 | 27 |
| התוועדויות | 1,137 | 1,814.4 | 29 |
| תהילים עם רשי | 955 | 209.1 | 149 |
| מאמרי חסידות | 910 | 528.2 | 46 |
| תניא - אגרת הקודש | 866 | 404.8 | 32 |
| מאמרי הרבי | 636 | 404.1 | 88 |
| מיוחדים | 537 | 195.3 | 0 |
| תורה אור | 529 | 296.5 | 35 |
| פרשת השבוע | 417 | 288.8 | 56 |
| ליקוטי תורה | 413 | 244.1 | 38 |
| היום יום | 379 | 16.4 | 14 |
| תניא - שער היחוד והאמונה | 342 | 196.8 | 13 |
| מועדי השנה | 281 | 236.2 | 13 |
| תניא - אגרת התשובה | 255 | 119.9 | 12 |
| סידור עם דאח | 212 | 126.0 | 16 |
| תניא - קונטרס אחרון | 194 | 113.7 | 9 |
| נושאים שונים | 191 | 127.9 | 25 |
| ספר דרך מצוותיך | 183 | 127.3 | 13 |
| קונטרס העבודה | 167 | 95.6 | 7 |
| קונטרוס התפילה | 62 | 21.4 | 0 |
| נר מצוה ותורה אור | 52 | 23.6 | 2 |
| תפילה | 51 | 31.1 | 2 |
| נושאים בחסידות | 40 | 20.7 | 11 |
| קונטרס ומעין | 37 | 14.7 | 0 |
| הדרנים על הרמבם | 19 | 16.1 | 2 |
| שונות | 12 | 5.1 | 0 |
| כתבי מהרל מפראג | 6 | 4.5 | 1 |
| קונטרוס עץ החיים | 6 | 4.7 | 0 |

## Speakers

The site has a "teachers" menu (`videos/load/<key>`), but each list is exactly one **uploader account**: every item on `deutch` was uploaded by member `chasidut1`, `levin` by `sdbl`, and each other list by the member of the same name (`hachozer`, `gopin`, `vechter`, `ofen`, `grarey`, `segal`, `slavitizky`, `general` = "רבנים שונים"). The account `chasidut` (2,203 items, 2017–2022) and five small accounts are on no list. [`../data/teachers.json`](../data/teachers.json):

| List (account) | Site name | Unified speaker | Items | Hours |
|---|---|---|---:|---:|
| deutch (chasidut1) | הרב חיים שלום דייטש | 58 | 7,885 | 4,153.2 |
| levin (sdbl) | הרב שלום בער לוין | 74 | 828 | 452.2 |
| hachozer | הרב יואל כהן | 8 | 364 | 285.7 |
| general | רבנים שונים | – | 306 | 370.4 |
| gopin | הרב שניאור זלמן גופין | 40 | 170 | 179.5 |
| vechter | הרב מענדל וועכטר | 82 | 161 | 89.2 |
| ofen | הרב יוסף יצחק אופן | 36 | 49 | 54.0 |
| grarey | הרב נתן גור אריה | 47 | 35 | 40.0 |
| segal | הרב יוסף צבי סגל | 167 (probable) | 21 | 20.6 |
| slavitizky | הרב שבתי סלויטיצקי | 45 | 12 | 13.9 |

The lists are not reliable speaker labels: the `deutch` account also uploaded other speakers' classes and farbrengens that name their speaker in the title or description ("שיעור יומי מהרב מנדל ווכטר", "התוועדות … הרב שלמה קפלן"). So `items.speaker_he` is decided by two steps, each recorded in `speaker_method`:

1. **`text_name`**: the title + description name exactly one speaker of the archive's speaker list (`unified/data/speakers`), by the rule in [`../scripts/rules.py`](../scripts/rules.py) `speaker_from_text` (titles stripped, Yiddish spelling folded, full name or first + last name, spellings in `ALIASES`; tests: `python3 -I chasidut/scripts/rules.py`). **3,653 items.** The text wins over the list: on 350 items the list's teacher differs from the named speaker (`list_speaker_differs`), 234 of them `deutch` items that are R' Mendel Wechter's daily shiur, 41 R' Shlomo Kaplan's farbrengens, 16 R' Yosef Segal's halacha.
2. **`site_teacher_list`**: otherwise, the item's teacher list (7,686 items); `site_teacher_list_various` for the `general` list (109 items, speaker "רבנים שונים", no unified id).
3. 656 items have no speaker (`speaker_method` ""), 51 name two or more speakers (panels, joint farbrengens; `speaker_text_ids` lists them).

What the rule gets wrong: a speaker mentioned rather than speaking ("מאמר … שאמר הרב X") is taken as the speaker; a name spelled outside the folding (a nickname, initials) is missed; a speaker who is not in the archive's speaker list is never found (the rule only knows those 207 names plus the aliases). 75 unified speakers appear here; the largest are R' Chaim Shalom Deitsch (7,611 items, 4,004 h), R' Sholom Ber Levin (829, 453 h), R' Yoel Kahn (539, 431 h), R' Mendel Wechter (836, 392 h), R' Zalman Gopin (271, 299 h), R' Shlomo Kaplan (254, 258 h), R' Yekusiel Farkash (107, 103 h), R' Noson Gurary (94, 91 h). Full table: [`../data/overlap.json`](../data/overlap.json) `speakers`.

## Media files, size and hours

Every video page names an mp4 and an mp3; every audio page an mp3 (`../data/items` `mp4_*`, `mp3_*`; HEAD on 2026-12-17, no bodies downloaded):

| File | URLs | 200 | 404 | Size |
|---|---:|---:|---:|---:|
| video `uploads/<token>.mp4` | 12,063 | 12,059 | 4 | **2,915.3 GB** |
| audio `uploads/audio/<token>.mp3` | 12,104 | 12,064 | 40 | **187.7 GB** |
| source sheet `uploads/mekorot/<token>.zip` (HEADed for every 10th video id, 1,557 URLs) | 1,557 | 25 | 1,532 | 0.75 MB |

- Five videos (2284, 2317, 2365, 2431, 2783) name no mp4; 36 videos and 4 audio items have a dead mp3 (ids in `mp3_status`). The "דף מקורות" link is on every video page, but only 25 of 1,557 sampled zips exist (about 1.6%, so perhaps ~190 over all videos).
- Last-Modified: 6,387 mp4s say December 2015 (a server move or re-encode), the rest their upload month.
- **Bitrate.** mp3 bytes × 8 / listing duration gives the bitrate of 12,036 files: 32 kbps for uploads 2009–2013, 64 kbps from 2014 on (median 64). The probe of 120 file heads agrees (78 at 32 kbps, 41 at 64, one 128; 28 of the 64s carry a LAME Info header, CBR). The ratio is exact to the kbps, so the listing durations are the files' real lengths.
- **Hours.** 7,756.9 h from listing durations (12,077 items) plus 15.7 h estimated for 25 items whose listing says `00:00` (`hours_method` `mp3_bytes_at_year_median_kbps`: their mp3 bytes at the median kbps of items added the same year); 2 items have neither. **Total 7,772.5 hours.**

## What the archive already has

[`../data/overlap.json`](../data/overlap.json), [`../data/overlap_speakers.json`](../data/overlap_speakers.json) and [`../data/overlap_items/`](../data/README.md#overlap_items-one-row-per-item-the-archive-has-or-probably-has), built by [`../scripts/overlap.py`](../scripts/overlap.py) from committed data only (`unified/data/recordings`, `otzer/data/catalog/media` and `media_id3`).

**How.** otzer took many of these files from the site: 1,100 otzer files carry ID3 `encoded_by` "video chasidut.net" (another 559 "chasidut.tv", "chasidut tv" and variants), and otzer credits "חסידות.נט" on most of R' Deitsch's classes. otzer re-tags the file but keeps the audio frames, so **its file size is the site's mp3 Content-Length plus about 4.3 KB** (the commonest difference is 4,304 bytes). Three tests, strongest first:

1. **File size (in_archive).** otzer `filesize` − site `mp3_bytes` in 4,100–4,400 bytes, otzer `length_s` − listing duration in −1…8 s, and the same unified speaker or an otzer `encoded_by` naming chasidut. **936 items (538.9 h)** match, 805 of them in the tight band 4,250–4,360 (tier A). The same test in four other 300-byte bands finds 85–107, so about **95 are chance and ~840 are true**. Four matched otzer recordings also have an HM copy in the same unified cluster.
2. **Duration runs (probably), HM only.** HM re-encodes, so sizes cannot match; but HM's copy of a site recording is the site audio with HM's own ~3.8 s spoken intro in front ([audio check](#audio-check-of-the-overlap)), so its whole-second duration is the listing's + 3 or 4 s. An item is a run match when it and an item at most 2 places later (same speaker, id order) both have an HM recording of the speaker 3–4 s longer, and those two recordings are 1–2 rids apart (consecutive parts; method in `overlap.py`). **56 items (45.9 h)**, against 12–20 for shifted durations: about 42 true. Until 2026-12-17 the rule took otzer and HM recordings 1–4 s longer and found 336 run-only items (208 h); the audio check showed the otzer runs were chance (1 of 25 real) and the HM ones mostly real (17 of 25), so the rule was narrowed.
3. **Single durations** prove nothing at this density (same counts as shifted durations; `duration_test`).

**Result of the tests** (`overlap.json` `total`): of 12,104 items / 7,772.5 h, **936 items / 539 h match an otzer file by size** (in_archive), 56 items / 46 h probably have an HM copy, and 11,112 items / 7,188 h match nothing. The tables below are these test results. They are not the final estimate: about 10% of the tight-band and 40% of the wide-band size matches are chance, and some HM copies match no test. **Corrected by audio, about 6,640 hours are new (range 5,600–7,130)**; see [the audio check](#audio-check-of-the-overlap).

By teacher list (uploader account), items / hours (test results, before the audio correction):

| List | All | In archive | Probably | New |
|---|---|---|---|---|
| deutch (R' Deitsch's account) | 7,885 / 4,155.3 | 903 / 512.5 | 5 / 4.3 | 6,977 / 3,638.5 |
| (account chasidut, no list) | 2,203 / 2,077.5 | 2 / 0.7 | 38 / 29.1 | 2,163 / 2,047.7 |
| levin | 828 / 452.2 | 9 / 6.0 | 0 | 819 / 446.2 |
| general | 306 / 370.4 | 1 / 1.0 | 7 / 6.8 | 298 / 362.6 |
| hachozer (R' Yoel Kahn) | 364 / 285.7 | 4 / 3.1 | 6 / 5.7 | 354 / 276.9 |
| gopin | 170 / 179.5 | 8 / 8.1 | 0 | 162 / 171.3 |
| vechter | 161 / 89.2 | 0 | 0 | 161 / 89.2 |
| ofen | 49 / 54.0 | 3 / 3.9 | 0 | 46 / 50.2 |
| grarey | 35 / 40.0 | 1 / 1.1 | 0 | 34 / 38.9 |
| segal, slavitizky | 33 / 34.5 | 0 | 0 | 33 / 34.5 |
| other accounts (vais, chasidut2, …) | 70 / 34.3 | 5 / 2.5 | 0 | 65 / 31.8 |

By speaker (`overlap_speakers.json` `by_speaker`): R' Chaim Shalom Deitsch 7,611 items / 4,010 h, of which 903 / 513 h match otzer by size, 6 / 5 h probably on HM, **6,702 / 3,492 h match nothing**; R' Sholom Ber Levin 820 / 447 h of 829 match nothing; R' Mendel Wechter all 836 / 392 h; R' Yoel Kahn 522 / 420 h; R' Zalman Gopin 263 / 291 h; R' Shlomo Kaplan 248 / 252 h; R' Yekusiel Farkash, R' Shlomo Zarchi, R' Zushe Alperovitz, R' Leima Wilhelm, R' Shabtai Slavaticki all; 649 items (587 h) without a speaker.

By category, items / hours (test results):

| Category | All | In archive | Probably | New |
|---|---|---|---|---|
| התוועדויות | 1,137 / 1,814.7 | 3 / 2.3 | 2 / 2.0 | 1,132 / 1,810.3 |
| הלכה | 1,553 / 1,165.0 | 15 / 9.4 | 0 | 1,538 / 1,155.6 |
| תניא - ספר של בינונים | 1,624 / 898.7 | 161 / 97.0 | 3 / 2.8 | 1,460 / 799.0 |
| מאמרי חסידות | 910 / 528.2 | 81 / 46.6 | 0 | 829 / 481.6 |
| תניא - אגרת הקודש | 866 / 405.2 | 108 / 59.7 | 0 | 758 / 345.5 |
| מאמרי הרבי | 636 / 404.1 | 120 / 65.8 | 2 / 1.8 | 514 / 336.5 |
| תורה אור | 529 / 296.5 | 97 / 51.8 | 9 / 7.8 | 423 / 236.9 |
| פרשת השבוע | 417 / 288.8 | 0 | 10 / 3.6 | 407 / 285.2 |
| ליקוטי תורה | 413 / 244.1 | 59 / 38.7 | 10 / 10.1 | 344 / 195.3 |
| מועדי השנה | 281 / 236.2 | 13 / 12.6 | 5 / 4.5 | 263 / 219.2 |
| תהילים עם רשי | 955 / 209.1 | 4 / 1.5 | 0 | 951 / 207.6 |
| תניא - שער היחוד והאמונה | 342 / 196.8 | 10 / 6.2 | 5 / 4.5 | 327 / 186.1 |
| מיוחדים | 537 / 196.0 | 3 / 0.4 | 0 | 534 / 195.6 |
| נושאים שונים | 191 / 127.9 | 4 / 2.5 | 0 | 187 / 125.4 |
| ספר דרך מצוותיך | 183 / 127.3 | 13 / 7.5 | 7 / 6.3 | 163 / 113.5 |
| סידור עם דאח | 212 / 126.0 | 135 / 75.2 | 0 | 77 / 50.8 |
| תניא - אגרת התשובה | 255 / 120.1 | 27 / 15.9 | 0 | 228 / 104.2 |
| תניא - קונטרס אחרון | 194 / 113.7 | 24 / 14.7 | 0 | 170 / 99.0 |
| קונטרס העבודה | 167 / 95.6 | 58 / 30.7 | 2 / 1.8 | 107 / 63.1 |
| 10 smaller categories, and none | 702 / 178.4 | 1 / 0.3 | 1 / 0.8 | 700 / 177.3 |

**The other direction.** 838 of otzer's 1,659 chasidut-tagged files match nothing on the site today: 460 are R' Yosef Yitzchok Ofen (many at 96 kbps, so another source, probably the "chasidut.tv" tag; the site has only 56 Ofen items) and 287 R' Deitsch 32 kbps files whose site copies are gone (the site has 3,423 deleted ids). So the archive holds some chasidut.net material the site itself no longer has.

**Per-speaker floor** (an older, weaker bound kept in `overlap_speakers.json` `floor_by_unified_speaker`): hours here minus all archive hours of the speaker, summed over speakers: 3,792 h, consistent with the file-size result.

### Audio check of the overlap

The tests above use metadata only. [`../scripts/audio_check.py`](../scripts/audio_check.py) compared the actual audio of a stratified random sample (seed `20261217`, drawn 2026-12-17 from the `overlap_items` of that day, before the duration-run rule was narrowed) with the archive files the tests matched, and with the nearest candidates for items the tests called new. Rows: [`../data/audio_checks/`](../data/README.md#audio_checks-one-row-per-compared-pair) (one per compared pair); rates, estimate and calibration: [`../data/audio_checks.json`](../data/audio_checks.json).

**Method** (mgourarie's crosswalk check, `../../mgourarie/docs/crosswalk.md`, adapted). Only stretches of each file were fetched, with HTTP Range requests (at most 2 a second): about 3 minutes of the site mp3 and the same stretch of the archive file with 60 s either side. Both are decoded to 8 kHz mono, turned into loudness envelopes (250 ms frames, dB) and cross-correlated at every lag; the score is the best Pearson r, and the lag at that point is the offset. HM files got a three-window profile instead (the site's first 90 s, a window at 45% and one near the end, each searched from 180 s earlier to 120 s later in the HM file), because HM may add an intro or trim the recording; their score is the second-best window, so two windows must agree, and HM's opening seconds are never compared with the site's opening on their own. The 60 size matches were also checked byte for byte: 4 KB from the middle of the site mp3 searched for in the otzer file at the same offset plus the size difference.

**Threshold.** same r ≥ 0.7, different r < 0.4 (mgourarie's values). Calibration in this run: 92 decoys (the same speaker's archive recording nearest in duration that is no candidate: known different) scored at most 0.29 (window method 0.27, HM profile 0.29); every pair called the same scored at least 0.79 (HM profile 0.81). The mid-window-only HM checks of the new items (223 pairs) scored at most 0.40 when different. One candidate pair fell between 0.4 and 0.7. The byte check agrees with the audio verdict on 59 of the 60 size matches: every audio "same" had the site's bytes inside the otzer file except item 6202 (r 0.999, a re-encoded copy), and every audio "different" did not.

**Per stratum** (items; 95% Wilson interval):

| Stratum | Population | Sampled | Same | Different | Unclear | Same rate |
|---|---|---:|---:|---:|---:|---|
| a: size match, tight band 4,250–4,360 B | 805 / 465.9 h | 40 | 36 | 4 | 0 | 90% (77–96%) |
| b: size match, wide band only | 131 / 73.0 h | 20 | 12 | 8 | 0 | 60% (39–78%) |
| c_otzer: duration run, otzer recordings only | 230 / 117.1 h | 25 | 1 | 24 | 0 | 4% (1–20%) |
| c_hm: duration run with an HM recording | 106 / 91.3 h | 25 | 17 | 8 | 0 | 68% (48–83%) |
| d_random: "new", uniform | 10,832 / 7,025.2 h | 35 | 3 | 31 | 1 | 9% (3–22%) |
| d_focus: "new", R' Deitsch's Tanya (ספר של בינונים), Siddur im Dach, Torah Or, 10 each | (part of the above) | 30 | 0 | 30 | 0 | 0% (0–11%) |

- **a.** The 4 misses are other classes of the same speaker that happen to be within the size band and a second: 857 "באתי לגני תשי 2" against otzer's באתי לגני תשי"ב חלק ח', 4527 Iggeres HaKodesh 7 part 2 against siman 17 part 1, 3744 Kuntres Acharon against Ohr HaTorah Shir HaShirim, 5142 Tanya 22 against Tanya 35. 10% chance hits is what the shifted-band control predicted (95 of 936).
- **b.** Outside the tight band, 8 of 20 are chance; with the byte check that is exact for this sample, but for the population the wide band is a coin toss weighted 60/40.
- **c_otzer.** Duration runs against otzer were almost all chance: otzer's copies of site files are already caught by size, and the runs found other parts of the same series. The one real one (4232, otzer 1 s longer) was not a size match.
- **c_hm.** 17 of 25 real. The 8 misses are at +1…+4 s (4 of them at +3 or +4), so the duration window alone does not separate them; but of the 20 same HM pairs in the whole sample, 16 are HM = site + 3 or 4 s, which is why the rule is now HM-only at +3…+4 s (56 items against a chance level of 14.5, so ~42 true, ~75%).
- **d.** Candidates: the speaker's archive recordings within ±10 s, plus his HM recordings from 180 s shorter to 120 s longer (nearest to +3 s, up to 6); for an item with no speaker, any speaker's within ±3 s. 25 of the 35 random items and all 30 focus items had a candidate. The 3 found are all HM copies of other speakers: 13731 (R' Yoel Kahn, Tanya perek 34: the HM file is the site file + intro, +4 s, missed only because it is not in a run), 14081 (R' Mendel Wechter, HM 8 s shorter) and 8700 (R' Shlomo Kaplan, HM 12 s shorter, head trimmed). The unclear one (14989, titled "נמחק") scored 0.41 with offsets that disagree between windows: probably different. R' Deitsch's new items: 0 of 49 sampled (19 random + 30 focus) in the archive.

**How HM's copies differ from the site's** (`audio_checks.json` `hm_vs_site`, the 20 same HM pairs). 15 had the start window found: HM's audio is the site's shifted by **3.5–4.2 s** (median 3.8 s), HM's spoken intro; 2 more show the same 3.8–4.5 s offset in the other windows, and 10568 (R' Shlomo Kaplan, Derech Mitzvosecha) 1.8 s throughout. The end of the file is the same within ±0.5 s on 13 of 20 (tail −6.8 to +2.8 s), and the offset is the same at the start and the end within 0.7 s on all 15 with both (no mid-file cuts). So **HM's copy is normally the site file with a ~3.8 s intro added**, not re-trimmed. Two are exceptions, both of other speakers: 8700 (R' Kaplan) has about 15 s less at the start, and 14081 (R' Wechter) about 1 s less at the start and 7 s less at the end. Where both exist the site copy is the untrimmed one; HM's is no better a source.

**Corrected estimate** (`audio_checks.json` `estimate`; each group's rate applied to its population, ranges from the 95% intervals):

| Group | Items / hours | Held (point) | Held (range) |
|---|---|---|---|
| a | 805 / 465.9 h | 724 / 419 h | 358–447 h |
| b | 131 / 73.0 h | 79 / 44 h | 28–57 h |
| c_otzer | 230 / 117.1 h | 9 / 5 h | 1–23 h |
| c_hm | 106 / 91.3 h | 72 / 62 h | 44–76 h |
| new, R' Deitsch | 6,523 / 3,410.2 h | 0 | 0–249 h |
| new, other speakers | 3,551 / 2,886.9 h | 3 of 14 sampled: 619 h | 219–1,374 h |
| new, no speaker | 758 / 728.2 h | 0 of 2 sampled | not estimated |

**About 1,130 hours (650–2,180) of the site are already in the archive, and about 6,640 hours are new (5,600–7,130)**: roughly 840 + 70 items held by otzer and HM through the size and run tests, plus perhaps 600 h of other speakers' classes that HM holds under durations no test catches. R' Deitsch's own classes (3,410 h with no match) are new: no sampled one was found. The range is wide mainly because of the other speakers' 14 sampled items; a full audio pass of those speakers' unmatched items against their HM recordings would settle it (about 3,550 items).

**Not covered.** A copy whose duration differs by more than the windows (±10 s otzer, −180…+120 s HM), or that is filed under another speaker, is not found; items with no speaker were only compared within ±3 s. So the "new" estimate is an upper bound on what is new in that respect.

## Quirks

- **Out-of-range listing pages return page 1** instead of an empty page or 404: a crawler that stops on "no items" never stops. `fetch.py` stops when a page repeats page 1 or the previous page.
- **Slugs hold raw `"`** (`videos/15351/עבודת-ר'-ליפא-דובראווסקי-ע"ה-בספריה`), which breaks `href="…"` attribute parsing; the parser reads up to `">`.
- **Category template typo**: Duration closes with `}` (`(00:53:13}`); recent/teacher lists use `)`.
- **Invalid UTF-8**: subcategory names cut mid-character (`מגילת אסתר דה וקיבל היהו�…`); pages are decoded with replacement characters.
- **Not-found pages differ by kind**: audio says "Error - The item could not be found or has been removed", video only "The item could not be found or has been removed".
- **`rss.php` leaks its PHP source** (short open tags are off, so the server sends the code, including its SQL, as text). Not used; nothing in it is executed.
- **Every video page shows a "דף מקורות" zip link**, but the files almost never exist (see Media).
- Dates are `dd-mm-yy`; all years are 2009–2026, read as 20yy.
- Teacher names on the site differ between the header menu ("הרב יוסף סגל", "הרב מענדל ווכטר") and the list sidebar ("הרב יוסף צבי סגל", "הרב מענדל וועכטר"); teachers.json uses the sidebar.

## Gaps

- No per-item category on item pages: categories come from listing membership (complete: every item is on exactly one category list).
- Speakers for 656 items, and the "various" 109, are unknown; the 350 list/text disagreements and 51 multi-speaker items want a look by a person.
- Overlap with the archive is by file size and HM duration runs; the audio check is a sample (190 items), so the per-item status is a test result, not a confirmed one. Other speakers' HM copies outside any run (perhaps 600 h) are found only by audio; a full audio pass of those speakers' unmatched items against their HM recordings is the next step.
- Recording dates are not given; `added` is the upload date (often the class's week, not always).
