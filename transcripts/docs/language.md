# Pass 1: the primary spoken language of every recording

The owner's first priority (2026-12-21): the spoken language of every recording in every source, recorded next to the language the source already gives, with the places they disagree. Table: [../data/lang/](../data/README.md#lang-key-key-the-spoken-language-of-each-recording-pass-1); summary: [../data/lang_summary.json](../data/lang_summary.json); rule: `scripts/rule_lang.py` (`decide`), tests in `scripts/test_rules.py`.

**Owner's decision, 2026-12-21: audio wins.** When the audio labels a recording, its label is the recording's language, even where the catalog's tag (`otzer_lang`, `hm_library_en`, `otzer_match`, `speaker_majority`, `text_language_word`, a folder name …) says otherwise. The overridden value and its method stay beside it (`spoken_lang_catalog`, `spoken_lang_catalog_method`; the row is flagged `override`). Applied to every project on 2026-12-22 ([apply.md](apply.md)); an owner's decision for one recording still wins, and the source's own Yiddish against audio Hebrew is held. Rows the audio leaves open keep the catalog's value. The overrides below apply without waiting for review; they are listed so the owner can see them. In the owner's words, catalog language tags are "the biggest weak point of the metadata".

## Method

Every recording with audio of its own is read at **three 30-second windows** centred at 15%, 50% and 85% of its length (past HM's spoken announcement and the niggunim that open farbrengens). Only the bytes of each window are fetched (HTTP Range); on HM's server and R2 the three windows come in one multi-range request. No audio is stored.

1. **`audio_lid`**: each window is heard by SpeechBrain VoxLingua107 (ECAPA) and by Whisper large-v3-turbo's language detector, and votes by the rule calibrated in the bake-off ([bakeoff.md](bakeoff.md#language-id)): English when Whisper gives English ≥ 0.9; Hebrew when Whisper gives Hebrew ≥ 0.7; Yiddish when ECAPA's Yiddish (German, Dutch, Luxembourgish and Afrikaans folded in) ≥ 0.6 while Whisper's Hebrew < 0.5; Hebrew when ECAPA's Hebrew ≥ 0.6 while Whisper's Hebrew ≥ 0.3; otherwise no vote. The row is labelled when at least 2 windows vote and every vote agrees (`high` with 3 votes, `medium` with 2). Two windows voting different languages set `mixed` and leave the row to step 2.
2. **`audio_tiebreak`**: where step 1 leaves the row open, 60 s around the middle are transcribed by both ivrit.ai models (Hebrew and Yiddish) and the transcripts decide: English when either has ≥ 10 English function words per 100; Hebrew when the Hebrew model's mean log-probability is higher by ≥ 0.05 and the Yiddish transcript has < 20 Yiddish function words per 100; Yiddish when the Yiddish model is higher by ≥ 0.04 and its transcript has ≥ 20.
3. **The third vote, Whisper large-v3** (added 2026-12-22, `audio_lid_v3`): stock `large-v3`'s detector on the same windows (a window votes its top language at p ≥ 0.5; 2 agreeing votes label the row). It runs on every HM and otzer row and, for the channel, chasidut and the smaller sources, on the rows that steps 1–2 left open, that overrode a catalog value, or that were labelled Yiddish or Hebrew while Whisper turbo heard English in a window. It can:
   - **veto** an `audio_lid` label when it labels the row otherwise and the tie-break does not back `audio_lid` (the row then takes the tie-break's label when that equals large-v3's, else stays open);
   - **block** a tie-break label it contradicts (open);
   - **label** a row the windows and the tie-break left open (`audio_lid_v3`).

`lid_models` names the detectors that read each row; `windows` and `windows_v3` keep every window's vote and probabilities, `tiebreak` the tie-break's numbers.

## Calibration: why this rule, and large-v3's place in it

A benchmark on the owner's PC ([../../unified/docs/transcripts-local-benchmark.md](../../unified/docs/transcripts-local-benchmark.md)) found large-v3's detector right on all 6 of its clips where ECAPA got 2 and turbo 3. Six clips cannot calibrate, so the run `cal2` (2026-12-22) read **409 recordings with a stated language** (232 otzer, 60 gurari, 19 baras, 32 zichronos, 40 chasidut `audio_check`, 20 channel `playlist_map`, and the benchmark's 6) with all three detectors on the same windows, plus the tie-break on every row:

| Detector or rule (409 rows) | agrees with catalog | differs | open |
|---|---|---|---|
| ECAPA alone (any p) | 250 | 51 | 108 |
| Whisper turbo alone (p ≥ 0.5) | 260 | 44 | 105 |
| **Whisper large-v3 alone** (p ≥ 0.5) | 349 | 13 | 47 |
| `audio_lid` (ECAPA + turbo, step 1) | 343 | **6** | 60 |
| `audio_lid` with large-v3 in turbo's place | 313 | 20 | 76 |
| tie-break alone | 345 | 7 | 57 |
| steps 1 + 2 (before 2026-12-22) | 389 | 7 | 13 |
| **steps 1 + 2 + 3 (the rule now)** | **395** | **6** | **8** |

So large-v3 is much the best single detector (its errors: English heard as Yiddish, Hebrew as Yiddish and the reverse), but the bake-off's combined rule is more precise, and large-v3 does not fit into that rule in turbo's place (its probabilities are spread differently). As a third vote it closes 5 of the 13 rows left open and removes one disagreement, adding none. On the 60 rows step 1 left open, large-v3 alone labelled 44, 40 of them as the catalog does.

Whisper large-v3 costs what turbo's detector costs (the same encoder; 0.36 s a window on a T4), so it was added to every later run.

The CPU lane (ECAPA + Whisper `small`, no GPU quota) was tried in run `lid-b01`: 2,275 rows in 11 hours, and on the 1,703 rows both lanes labelled, 67 (3.9%) disagreed with the GPU lane. Its labels are not used where a GPU run read the same row.

## Results

Written by `scripts/apply_counts.py` after the last run (counts are recordings, hours in brackets):

| Source | Recordings read (h) | Labelled (h) | he / yi / en | Open (h) | Audio overrides catalog (h) |
|---|---|---|---|---|---|
| `hm` | 26,077 (12,801) | 23,028 (11,720) | 357 / 16,974 / 5,697 | 3,049 (1,081) | 156 (70) |
| `otzer` | 8,955 (6,015) | 8,270 (5,531) | 4,907 / 3,339 / 24 | 685 (484) | 120 (86) |
| `yt` | 8,864 (7,169) | 8,603 (6,627) | 2,872 / 3,897 / 1,834 | 261 (541) | 238 (137) |
| `cn` | 10,647 (6,710) | 10,040 (6,237) | 7,983 / 1,905 / 152 | 607 (473) | 192 (178) |
| `gu` | 669 (487) | 666 (485) | 0 / 236 / 430 | 3 (2) | 7 (6) |
| `ba` | 199 (103) | 198 (103) | 0 / 4 / 194 | 1 (0) | 4 (2) |
| `mg` | 10 (5) | 9 (5) | 0 / 0 / 9 | 1 (0) | 0 (0) |
| `zi` | 490 (175) | 488 (175) | 29 / 10 / 449 | 2 (0) | 11 (2) |
| **all** | 55,911 (33,465) | 51,302 (30,883) | 16,148 / 26,365 / 8,789 | 4,609 (2,582) | 728 (482) |

This table is what the windows heard, niggunim included (HM's 1,835 niggunim in `data/lang/`: their label is kept here, but no source carries it, [below](#niggunim-no-spoken-language)).

As of 2026-12-23, after runs `bakeoff`, `lid-g01`, `cal2`, `third-g01`, `lid-g02`, `lid-g03`, `lid-g04`, `lid-c01` (and `lid-b01` on CPU). **HM**: `lid-g03` read the 17,451 HM recordings with no language (8.07 GPU-hours) and `lid-g04` the 8,563 with one (3.34 GPU-hours). 101 HM files are gone from HM's host (404, as in `chassidus/data/hosting/media_head`; queues now skip them) and 71 did not decode in the kernel (one of them since gone, 404). The other 70 were retried on the CPU lane with whole-range fetches (`lid-c01`, 2.27 h of CPU, [runbook.md](runbook.md)): all 70 decoded, the 15 MP4 files named .mp3 among them; 42 are niggunim, and the 28 talks all got a label (en 19, he 6, yi 3). The 'overrides' column counts the windows' label against the projects' current catalog values; the channel's and chasidut's `speaker_majority` now mostly lapses, because HM's audio shows those speakers teaching in more than one language (Reb Zalman Gopin, speaker 40: 676 Yiddish, 520 Hebrew), so those rows count as new rather than overridden. **Niggunim** have no spoken language (owner, 2026-12-22; [below](#niggunim-no-spoken-language)): `data/lang/` keeps what the detectors heard in them, but no source carries it.

By method: `audio_lid` the large majority, `audio_tiebreak` and `audio_lid_v3` for the rest ([../data/lang_summary.json](../data/lang_summary.json) `methods`, `confs`). 2,468 rows are `mixed` (two windows heard different languages); most of them were then labelled by the tie-break or large-v3, the rest are open.

## Where the audio overrides the catalog

After `lid-c01` (2026-12-23) the windows' label differs from the projects' current catalog value on 728 recordings (482 hours; table above). **529 are applied overrides** (583 before niggunim lost their language: 60 of the differences are niggunim, now `none_niggun`); 41 are **held** (3 otzer, 38 HM: [below](#held-the-sources-own-yiddish-against-audio-hebrew)); and 98 of the 102 otzer rows held earlier are settled by full transcripts as Yiddish, so they agree with the catalog. (The count was 775 before the audio was applied: the channel's and chasidut's `speaker_majority` and `series_majority` now draw on languages the audio set, so many rows they used to mislabel have no catalog value or one that already agrees. Every row is in `data/lang/`.) Per source and catalog method (catalog → audio):

| Source | Overrides |
|---|---|
| HM | `hm_library_en` en→yi 39, en→he 15 (the windows also put 52 en→yi and 8 en→he niggunim against the library: those have no language now); `otzer_match` he→yi 4 (and 38 he against `otzer_match` yi, held: below) |
| otzer | `otzer_lang` yi→he 102 (by the windows; settled by transcripts: 98 yi, 1 he, 3 held), he→yi 15, he→en 1, yi→en 1, en→he 1 |
| channel | `series_majority` yi→he 127, yi→en 5; `youtube_de_nl` yi→en 16, yi→he 15; `speaker_majority` yi→he 11, he→yi 8, en→yi 8, yi→en 7, en→he 4; `text_language_word` yi→he 11, yi→en 5; `youtube_en_latin_title` en→yi 10; and a few more in pairs of 1–2 |
| chasidut | `series_majority` yi→he 66, he→yi 2; `text_language_word` yi→he 60, yi→en 5; `audio_check` he→yi 18, yi→he 14, he→en 6, yi→en 4; `speaker_majority` yi→he 7, en→he 3, en→yi 2, he→yi 2 |
| gurari | `folder_name` en→yi 6, yi→en 1 |
| baras | `inferred` en→yi 4 |
| zichronos | `default_en` en→yi 9; `source` he→yi 1, he→en 1 |

All applied overrides by pair: yi→he 312, en→yi 84, he→yi 52, yi→en 46, en→he 27, he→en 8. By method: `audio_lid` 419, `audio_tiebreak` 98, `audio_lid_v3` 11, `transcript_he_yi` 1. Every applied override is in `data/lang/` with `override: true`, every held row with `held: true`; `python -P transcripts/scripts/apply_counts.py` lists the window-level counts.

What they look like:
- **Rules that spread a language over a speaker or a series** (`speaker_majority`, `series_majority`) account for most: a speaker who teaches in two languages gets one. Channel speaker 73 and 12 (labelled English by majority) have Yiddish classes: on 195 of the 202 channel en→yi rows checked on 2026-12-22, the Yiddish model's transcript of the middle minute had 20–50 Yiddish function words per 100 and no English (`yt:12273`, `yt:5429`, `yt:8742`).
- **Title words** (`text_language_word`, `youtube_de_nl`): a Yiddish word in a title of a Hebrew class (yi→he, `cn` 61, `yt` 27).
- **otzer's own language term** (`otzer_lang`): the audio labels 102 classes Hebrew that otzer files under אידיש, 63 of them by speaker 8 and 30 by speaker 77, mostly maamarim (המשך תרס"ו, ספר המאמרים מלוקט) where the teacher may read long passages in Lashon Kodesh. The evidence is thinner than a clean override (corrected 2026-12-22; an earlier version said "Hebrew at all three windows", which the data does not show): 74 were labelled by the windows (`audio_lid`), 14 by the tie-break, 14 by large-v3 alone; only 21 have three Hebrew window votes, only 9 of those also have large-v3 hearing Hebrew in all three, large-v3 heard Yiddish in at least one window of 48 (`rid:1000254`: windows Hebrew, Hebrew, none; large-v3 Yiddish, Hebrew, Yiddish), and 73 never had the tie-break. These are **held** (below). And the bake-off's `rid:2412`–`2414` (מחיית עמלק, filed לשון הקודש, Yiddish throughout).
- **The earlier audio check** (`audio_check`, chasidut's own 3-window check with large-v3-turbo and ECAPA): 42 differ, both ways; these are the rows where two audio methods disagree, the weakest overrides.

## Held: the source's own Yiddish against audio Hebrew

Decided 2026-12-22 (coordinator, for the owner): where the catalog's Yiddish is the source's own statement (otzer's language term `otzer_lang`; an HM item's `otzer_match`; a Drive folder name; zichronos' `source`) and the audio says Hebrew, the catalog's value stays and the row is flagged `held` (`data/lang/` `held`; in the projects `spoken_lang_held`, `language_held`, `lang_held`), until a transcript of several stretches of the recording shows whether the teacher explains in Yiddish between passages read in Lashon Kodesh (then the class is Yiddish). The rule is `scripts/lang_apply.py` `decide`. As of 2026-12-22: **102 rows, all otzer** (`otzer_lang` yi, audio he).

**Settled by full transcripts** (2026-12-22, [vast.md](vast.md#quality-of-the-held-rows-102-otzer-recordings), table `data/held_language.jsonl`): 98 Yiddish (the teacher explains in Yiddish throughout; the windows were misled by the Lashon Kodesh), 1 Hebrew (`rid:1004867`), 3 open. The verdicts are in `data/lang/` `transcript_lang` and win over the windows (`lang_apply.py`), so 98 rows keep otzer's Yiddish with method `transcript_he_yi`, `rid:1004867` becomes Hebrew, and only the 3 open rows stay held. **HM rows held** (2026-12-23, after `lid-g04`): 38 HM items (36.8 h) whose matched otzer files say Yiddish (`otzer_match`) and the windows say Hebrew; they keep the source's Yiddish (decided 2026-12-23, since the transcripts confirmed the source in 98 of 99 otzer rows). 28 are Reb Yoel Kahn's (speaker 8). Windows / large-v3 votes per window (`h` Hebrew, `y` Yiddish, `-` none):

| Item | Speaker | Title | Method | Votes |
|---|---|---|---|---|
| `rid:38` | Reb Yoel Kahn | ת"ר מצות נר חנוכה - לב: - #1 | `audio_tiebreak` | -h- / yhy |
| `rid:41` | Reb Yoel Kahn | ת"ר מצות נר חנוכה - לב: - #4 | `audio_lid` | hh- / hhy |
| `rid:59` | Reb Yoel Kahn | ויגש אליו יהודה - מג:. - #1 | `audio_lid` | -hh / yh- |
| `rid:60` | Reb Yoel Kahn | ויגש אליו יהודה - מג:. - #2 | `audio_lid` | hhh / hhh |
| `rid:351` | Reb Yoel Kahn | ויגש אליו יהודה - מג:. - #6 | `audio_lid` | h-h / yyh |
| `rid:362` | Reb Shmuel Heber | הים ראה - טז: - #1 | `audio_lid` | -hh / -hh |
| `rid:373` | Reb Yoel Kahn | תגלחת המצורע - #1 | `audio_lid_v3` | y-- / h-h |
| `rid:379` | Reb Yoel Kahn | שרש מצות התפלה - #26 | `audio_lid_v3` | -y- / hh- |
| `rid:408` | Reb Yoel Kahn | שרש מצות התפלה - #54 | `audio_tiebreak` | -y- / yhh |
| `rid:424` | Reb Yoel Kahn | זכירת ומחיית עמלק - #7 | `audio_tiebreak` | --- / yhy |
| `rid:492` | Reb Yoel Kahn | זכירת ומחיית עמלק - #1 | `audio_lid` | h-h / hhh |
| `rid:680` | Reb Yoel Kahn | משכני אחריך נרוצה - 2 | `audio_lid` | h-h / yhh |
| `rid:681` | Reb Yoel Kahn | משכני אחריך נרוצה - 3 | `audio_lid` | h-h / hyh |
| `rid:778` | Reb Yoel Kahn | יו"ט של ר"ה - 1 | `audio_lid` | h-h / hyy |
| `rid:1042` | Reb Yoel Kahn | ארבעה ראשי שנים הם - תשל"א - #2 | `audio_lid` | hh- / hh- |
| `rid:1043` | Reb Yoel Kahn | ארבעה ראשי שנים הם - תשל"א - #3 | `audio_lid_v3` | --h / hhh |
| `rid:1083` | Reb Yoel Kahn | שיר המעלות הנה מה טוב - תשכ"ב - #1 | `audio_lid` | hhh / hhy |
| `rid:1171` | Reb Yoel Kahn | קדש ישראל לה' - תרס"ח - 1 | `audio_lid` | hhh / hhh |
| `rid:1341` | Reb Yoel Kahn | אבינו מלכנו בעבור שמך - 1 | `audio_lid` | h-h / hhh |
| `rid:1342` | Reb Yoel Kahn | אבינו מלכנו בעבור שמך - 2 | `audio_lid` | -hh / yhh |
| `rid:2278` | Reb Yoel Kahn | שיר המעלות הנה מה טוב - תשכ"ב - #2 | `audio_lid` | hhh / hhh |
| `rid:2808` | Reb Yoel Kahn | בקשת אסתר כתבוני לדורות הו"ע עיקרי בהנס דפורים | `audio_lid` | h-h / h-- |
| `rid:3668` | Reb Yoel Kahn | אתם נצבים - 1 | `audio_tiebreak` | y-- / yhy |
| `rid:5289` | Reb Meilich Zwiebel | באתי לגני - תשל"א - #7 | `audio_lid` | hh- / hhh |
| `rid:5342` | Reb Meilich Zwiebel | ויאמר ה' לך לך  - 2 | `audio_lid` | hhh / hhh |
| `rid:5366` | Reb Meilich Zwiebel | ושבתה הארץ  - 2 | `audio_lid` | hhh / hh- |
| `rid:5621` | Reb Yoel Kahn | אתה אחד - תשכ"ט - #1 | `audio_lid_v3` | --- / hhh |
| `rid:5628` | Reb Yoel Kahn | באתי לגני - תשל"א - #3 | `audio_lid` | -hh / yhh |
| `rid:5659` | Reb Yoel Kahn | הדרן על מסכתות ברכות ומועד קטן - #1 | `audio_tiebreak` | h-- / hhh |
| `rid:5701` | Reb Yoel Kahn | ויגש אליו יהודה - תשכ"ה - #1 | `audio_lid_v3` | --- / hhh |
| `rid:6039` | Reb Zalman Gopin | פרק יט - #6 | `audio_tiebreak` | yhy / yhy |
| `rid:6082` | Reb Zalman Gopin | פרק לז - #4 | `audio_tiebreak` | --- / yh- |
| `rid:6540` | Reb Naftali Greenfeld | להבין ענין יפה שעה אחת - טז. - #1 | `audio_lid` | -hh / -hh |
| `rid:6550` | Reb Yosef Yitzchok Ofen | ויקח המן - הוספות - קיט:. - #1 | `audio_tiebreak` | yhy / yhy |
| `rid:6709` | Reb Zalman Gopin | החודש הזה - 2 | `audio_tiebreak` | y-- / yey |
| `rid:6714` | Reb Zalman Gopin | החודש הזה - 6 | `audio_tiebreak` | --y / --y |
| `rid:10034` | Reb Yoel Kahn | פרק יא - #2 | `audio_lid_v3` | --- / hhh |
| `rid:10145` | Reb Yoel Kahn | פרק כז - #1 | `audio_lid_v3` | hyy / hh- |


## Niggunim: no spoken language

**Owner's decision, 2026-12-22: a niggun has no spoken language.** What the detectors "hear" in singing is noise: 68 of the 112 HM overrides after `lid-g04` were niggunim in HM's English library heard as Yiddish or Hebrew, and local transcripts of the songs whose three windows all heard one language (2026-12-22, Whisper small on the CPU, below) are vocables and hallucinations ("Yama mai yama mai", "Thank you for watching!", Croatian, Hungarian). So `scripts/lang_apply.py` rule 5: a row whose genres include `genre:niggun` and no genre of speech (`SPEECH_GENRES`: sicha, maamar, drasha, farbrengen, story, daily, yechidus, ideas; `genre:rebbe_voice` is not one, so the Rebbe singing is a song) gets `spoken_lang` null with method **`none_niggun`**, whatever the audio or the catalog says, `hm_library_en` included. That method tells "a song" from "not known" (null method). An owner's decision for the recording (`override`) still wins. The catalog's value stays in `spoken_lang_catalog`; the audio's reading stays in `data/lang/` `spoken_lang` (`applied_lang` null, `applied_lang_method` `none_niggun`, `override` false).

**Where it applies.** All 1,875 `genre:niggun` rows are HM's (no other source has the genre). 1,837 are songs; before the rule 1,047 of them carried a language (en 846: 606 `hm_library_en`, 240 from the audio; yi 182; he 19), now none. They are not "open": `unified/data/summary.json` counts them as `spoken_lang_audio_hm_niggun` (1,837), apart from `..._hm_open` (1,762, was 3,186); `data/lang_summary.json` `niggun` counts the 1,835 of them the audio read. 141 hours.

**Talks filed as niggunim keep a language.** Some `genre:niggun` rows are speech; the genre was fixed upstream in unified's genre rule, so that the language rule reads only the genre:

| Rows | What they are | Why they had `genre:niggun` | Fix |
|---|---|---|---|
| 8705 (a sicha of the Rebbe on whistling in a niggun), 9313 (a story), 11703 and 11707 (Reb Mendel Wechter, ניגונים #19, #20: Yiddish talk with singing) | speech | HM's **topic** ניגונים (450), which says what the item is about | `unified/scripts/subjects.py`: a topic gives no `genre:niggun` |
| 19619, 19620 (weekly shiurim at Heichal Menachem, hemshechim and Likkutei Torah), 19628 and 19648 (one audio: a Project Likutei Sichos shiur) | shiurim | HM filed them in Reb Yoel's niggun folder ניגונים שונים (26167); 19648 got it from its duplicate 19628 | `unified/data/overrides/recordings.json`: genre:maamar (19619, 19620, as their siblings in HM's folder 29149) and genre:sicha (19628, 19648) |
| 10 Heichal Negina מקורות … lectures (10480–10483, 10496, 10512, 10549, 10580, 10594, 10797) and Nichoach #10's six `SPEACH n` tracks | lectures about niggunim | their album folder | `subjects.py`: a niggun whose title says it is a talk (`text_fields.is_talk`) also gets **`genre:drasha`** (Lecture), flag `from_title:genre`; 16 rows |
| 22 narrated tracks of Nichoach #9 and #10 (both of HM's copies, English and Hebrew: 19050, 19052, 19055, 19057, 19059, 19062, 19064, 19065, 19255, 19257, 19260, 19262, 19264, 19267, 19269, 19270, 19272, 19276, 19278, 19281, 19283, 19285) | a Hebrew narrator introduces the next niggun (20–209 s); the title names the niggun | their album folder; no title rule can tell | `overrides/recordings.json`: genre:drasha beside genre:niggun, each checked by a local transcript |

A talk keeps `genre:niggun` (it is about niggunim and stays on the niggunim mini-site) and has `audio_kind` `talk` (method `title`, or `override` for the 22), 38 rows. 8705 and 9313 already had a speech genre (sicha, story), so the rule alone would have kept their language; they lost the topic's genre anyway, being no niggun.

**Checked by hand** (2026-12-22): the 184 `genre:niggun` rows over 10 minutes or with another genre or a talk-like title, and the 118 whose three windows all heard speech. 51 were transcribed locally (Whisper small, int8, on the CPU; 45 s at 20/50/80% of a long file, the first 90 s of a short one; no GPU quota): the narrations above, and songs. 47453 (Yossi Cohen Kapelle, שמחת בית השואבה, 76 min, speaker 219) is music throughout (no words at any stretch). Some of Heichal Negina's English tracks open with 15–30 s of spoken English (the niggun's name and where it comes from: 3145, 10089) and are songs. The long albums (Nonstop Chabad 75 min, the Zalman Goldstein instrumentals) are music.

**Unsure** (left as songs, no language): 19091 and 19296 (Nichoach, אדון הסליחות: the piyut's words, sung or chanted, Whisper heard them at p 0.37); the rest were not checked one by one (of all 1,883 rows before the fixes, no window gave a language on 1,093, one on 422, two on 200, three on 118; 50 were not read). 19080 (Nichoach #10 `SPEACH 6`, 37 s), a talk filed in HM's English library, was one of the decode failures; `lid-c01` heard Hebrew, as its local transcript did, so it is now `he`.

**Effects.** The queues leave niggunim out (`sources.py` `niggun`, `queue_build.live`): pass 2 and 3 (`gaps.open_rows`, `gaps.full_rows`), the LID, third-vote and tie-break queues. Before the rule the full-transcription queue held 1,881 niggunim (147.8 hours: 1,714 from unified's `transcript_priority`, as HM author-0 items under `speaker_unknown`, and 167 more as archive rows); the first-2-minutes queue 296 (23.6 h); the LID queue 48 (1.4 h). unified's `transcript_priority` no longer asks `speaker_unknown` of a niggun (a transcript of a song names no speaker): 8,839 rows before, 7,168 after. chasidut's and the channel's `speaker_majority` read unified's `spoken_lang`, now null on niggunim, so they no longer count them; their `series_majority` and `rows_majority` run on their own rows, none of them niggunim. One channel row, `yt:10821` (a copy of HM 7836, Reb Yoel's ניגון התוועדות, the channel's genre farbrengen), took its language from the HM row by `archive_match` and now has none.

## Settled

**Owner's request, 2026-12-30: every class has a language; only a niggun has none.** In the app a recording with no language shows under every language, so a listener who asked for English still got Hebrew classes. 1,150 recordings were open: the source said nothing, the detectors disagreed, and no two-model rule applied. `scripts/settle_open.py` answers each with the first of these that can, and writes [`../data/settled_language.jsonl`](../data/README.md#settled_languagejsonl-the-recordings-nothing-else-gave-a-language); `lang_apply.py` rule 6 applies it.

| Step | Method | Rows | What it rests on |
|---|---|---|---|
| By hand | `transcript_excerpts` | 113 | a model read three excerpts of the full transcript (`settled_hand.json`); nobody listened |
| Song | `none_niggun` | 184 | a farbrengen's track, not of the Rebbe, whose title says it is singing (ניגון, ריקודים, ברכת המזון); one by its transcript |
| Words | `transcript_words` | 376 | the full transcript: the Hebrew model is sure of itself and writes everyday Hebrew words only when it hears Hebrew. On 488 recordings settled another way: 234 of 270 Hebrew ones found and 36 left open; none of 218 Yiddish ones called Hebrew; 2 called English. Since 2026-12-31 a recording heard by the Hebrew model alone can also settle as Yiddish: unsure (mean log-prob −0.33 or less) with Yiddish words among its Hebrew. On random recordings of known language: 389 of 1,710 Yiddish ones found, none of 1,954 Hebrew and 2,000 English ones called Yiddish. It turned two classes of Reb Chaim Shalom Deitch, estimated Hebrew from his other classes, into Yiddish |
| Copy | `same_recording` | 41 | the recording it is a copy of |
| **Estimate** | `audio_and_teacher` | 310 | the detectors' votes, weighed against the language of the rest of its series, else of the teacher's other recordings |
| **Estimate** | `teacher_language` | 133 | the series or teacher alone |

**The last two are guesses, and marked as such.** `settle_open.py --check` against 1,276 recordings that full transcripts settled: with votes, 93% right (`conf` `medium` about 98%, `low` about 81%); the teacher alone, 94%. They are for a recording with no transcript that can be read, and only there. Any reading replaces them, `data/lang/` does not carry them, and the transcription queue still counts those recordings as open. After new transcripts, run `settle_open.py`, then `build.py --verdicts`, then the builds in [apply.md](apply.md) (or `apply_committed.py`).

**2026-12-31: the teacher's own library first.** A teacher with classes in both of HM's libraries was weighed by all his recordings, so a class of Reb Fishel Oster in HM's Yiddish library was guessed English (his recordings: 324 Yiddish, 450 English), though every one of his 305 there with a known language is Yiddish. `prior_of` now weighs an HM class by the teacher's others in the same library, when there are 3. It changed 5 of the 1,162 rows, all from English to Yiddish: `rid:19354`, `19357`, `19583`, `47631`, `47638`.

**Labels corrected.** A row of `settled_hand.json` with `replace` corrects a label the detectors gave. Rabbi Deitch had 5 recordings labelled English: `cn:59` and `yt:6159` are spoken Hebrew by their transcripts, `cn:49` and `cn:15013` have no transcript and are taken as Hebrew, and `cn:10875`, a farbrengen its source calls English, is English. `yt:8003` is wordless singing. The recordings labelled English of 10 other teachers who rarely teach in it were read too, and are English.

**2027-01-01:** seven more, found by reading the transcripts closely: `yt:5207` and `yt:6028` are Hebrew (were English), `yt:6442`, `rid:21780`, `rid:21815`, `rid:21892` and `rid:22562` are English (were Yiddish). [second-pass.md](second-pass.md). A `replace` row now also wins over the two-model rule in `data/lang/` (`build.py` `verdicts_all`), as it already did in the projects' tables.

**Rabbi Deitch does teach in Yiddish**: about 700 of his classes are Yiddish by their own titles or their transcripts.

**Dubbed files.** Six videos had YouTube's machine dub in place of the teacher: `yt:11359` (Indonesian), `yt:11366` (Ukrainian), `yt:11367` and `yt:11370` (Malayalam), `yt:11369` (Japanese), `yt:11371` (Indonesian). They are filed `en`, the language taught. All have the original track since 2026-12-30; their transcripts were made from the dub and have to be made again. Sixteen of Rabbi Dalfin's were dubs too (15 Indonesian, `dr:259858985157` Japanese), replaced the same day; the detectors' answers for them in `data/lang/` are of the dub, so `settled_hand.json` files them `en` ([../../ytchassidus/docs/archive-ingest.md](../../ytchassidus/docs/archive-ingest.md#dubbed-tracks)).

**The check.** `sites/packages/data/src/verify.ts` fails the sites' build when a recording that can be played has neither a language nor `none_niggun`, so a new source cannot bring the gap back. Left open, none of them playable: `rid:17890` (a test entry), `cn:1000035`, `cn:1000050`, `cn:1000055`, `cn:1000060` (audio lost).

## Doubts

- **Mixed-language classes.** "Primary language" is the language of most of three 30-second windows. A Yiddish class that reads a maamar in Lashon Kodesh can be heard as Hebrew if the windows land in the reading (the otzer speaker 8 rows above). Large-v3 alone is not allowed to call such a row Hebrew when the tie-break's Yiddish transcript reads as Yiddish (≥ 20 Yiddish function words per 100); that leaves 546 rows open that large-v3 alone would have called Hebrew (catalog: 343 he, 160 yi, 43 none), and they keep the catalog's value.
- **The Yiddish function-word rate is not clean**: the Yiddish model writes Yiddish-looking text for some Hebrew audio, so it backs a label but does not decide one by itself.
- **Catalog errors or model errors?** On the 409 calibration rows the rule differs from the catalog on 6 (1.5%); of the 5 bake-off disagreements, the tie-break later sided with the catalog on `rid:1008706` (Likkutei Torah, filed Yiddish; the windows and large-v3 say Hebrew, the transcripts Yiddish). The owner decided that audio wins.
- **Not yet read**: HM (26,014 recordings, ~12,700 hours) and 16 otzer files that failed to download; the open rows (1,584) keep their catalog value.
- **Candidates for later**: transcribing a longer stretch (pass 2's first 2 minutes, or a full transcript) settles the open and mixed rows better than any detector.
