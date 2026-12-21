# klyne — ר' יוסף קליין

Spec for the mini-site at `/klyne/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/klyne/](../../minisites/sites/klyne/README.md). Considered under the AGENTS.md rule "Speaker mini-sites" (355.9 counted hours); the owner approved a site on 2026-12-21 ("Paltiel, Klyne, Noson Gurary: get own").

## Audience
Bochurim, yungeleit and baalei batim who listen to Reb Yosef (Yossi) Klyne, mostly in Yiddish: his long farbrengens on the days of the Chassidic year (three to six hours each, many of them every year), the maamarim he learns in depth part by part, and his current weekly class in Derech Mitzvosecha. Nearly all of it is new to the archive: 159 of his 194 rows came from the @chassidus YouTube channel (`ytchassidus`, ingested 2026-12-21).

## Purpose
The archive's speaker page shows 194 rows by facet. It cannot show how he teaches: the same days return every year (Yud-Tes Kislev 9 times, Sukkos 9, Motzei Yom Kippur 4), a maamar is a short course of 3–9 classes, and Derech Mitzvosecha is an ongoing course with a newest class. The site is built on those three shapes: **the year** (farbrengens and shiurim by the day, the visitor's month marked), **courses** (one page per maamar or sugya, played in order, with progress), and **the ongoing class**.

## Data selection
`{"sources": ["hm", "otzer", "chasidut", "ytchassidus"], "speaker": 66}`, canonical rows. `ytchassidus` is listed beside the three default sources until another branch makes it a default (then the explicit list goes). Name from `speakers.json` (`name_from: speaker`). Counts measured on data build `595614dc9215e87c` **[V]**.

| Slice | Rule (fields) | Count |
|---|---|---|
| All | `speaker(66)` | **[V]** 194 rec / 355.9 h; ytchassidus 159, HM 21, chasidut 14 (the 31 copies are clusters of these) |
| Farbrengens | `genre:farbrengen` | **[V]** 60 / 224 h: 53 on 20 occasions, 7 with none |
| Maamarim | `genre:maamar`, not farbrengen, not Derech Mitzvosecha | **[V]** 58 / 57 h: Alter Rebbe 10, Rebbe Rashab 9, the Rebbe 25, no `rebbe` 14; 11 maamarim of 2+ classes (pages), 4 single classes |
| Derech Mitzvosecha | `work:derech_mitzvosecha`, not farbrengen | **[V]** 29 / 24 h: playlist `y-8iogqf87` 28 (5786–5787, ongoing), 1 Pesach class in another playlist |
| Shiurim | the rest | **[V]** 47 / 52 h |
| — for the times of year | an occasion (`cal` role occasion) | **[V]** 19 on 9 occasions |
| — sugyos | a course (`piece_sid` else `series_id`) of 2+ of the rest | **[V]** 13 in 4 courses (pages) |
| — topics | a `topics` sid | **[V]** 9 |
| — more | the rest, newest first | **[V]** 6 |

Every row is on exactly one of the four list pages; the build fails otherwise (`modules/lib.ts` `partition`).

## Pages and navigation
| Route | Module | Content | Fields |
|---|---|---|---|
| `/` | `site:home` | hero; four doors (counts = their page's rows); newest 4 uploads; **Through the year**: the months as cards, each occasion with links to its farbrengens and its shiurim, the visitor's month lit (`local_date`) | `ytchassidus.upload_date`, `cal`, `cal_role` |
| `/farbrengens/` | `site:farbrengens` | 20 occasions in the order of the year (index, closed groups), newest year first in each, "this month" stamp; "His shiurim for this day" where the shiurim page has the occasion; "Other farbrengens" | `cal`, `class_date.taught_year`, `part_no` |
| `/maamarim/` | `site:maamarim` | four groups by Rebbe, open: one line per maamar (name, classes, hours, years given) linking to its page; single classes listed | `rebbe`, `piece_sid`, `series_id`, `pieces.year` |
| `/maamarim/:course/` | `site:coursepage` | 11 pages (Basi LeGani 5722–5726, Hemshech 5666 *or* and *shefa*, Zachor 5665, HaOmnam 5643, Lachen Emor, Siddur Lag BaOmer, Ani LeDodi): course order, hours progress, mark heard, prev / next, "Every class on this maamar" in the Maamarim collection for the 5 with a piece | `series_pos`, `part_no`, `piece_sid` |
| `/derech-mitzvosecha/` | `site:course` | the playlist in order in two runs of 14, hours progress, mark heard, "The newest class: number 28"; the Pesach class below | `series_id`, `series_pos`, `part_no` |
| `/shiurim/` | `site:shiurim` | four groups (first match wins): for the times of year (by occasion, anchors the home and farbrengens pages link to), sugyos (open: course lines), topics, more | `cal`, `series_id`, `topics` |
| `/shiurim/:course/` | `site:coursepage` | 4 sugya pages (the three souls, Yetzias Mitzrayim in avoda, Birchas Hashem Hi Ta'ashir, the four worlds) | as above |
| `/about/` | `prose` | short text, **draft for owner review** | |

21 pages **[V]**, 0.7 MB; largest `/farbrengens/` 136 KB. No list over 60 rows, nothing paged (`find dist/mini/klyne -type d -name page` empty). Breadcrumbs on every page (Reb Yosef Klyne → Maamarim in depth → באתי לגני - י' שבט תשכ"ג).

## Visual theme: a long table at night under one lamp
`dir_default: "rtl"` (the titles are Hebrew and Yiddish), English chrome by default with the Hebrew toggle.
- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-pink wa-light`; `brand_key` `#6e1f43` (mulberry).
- **Fonts:** Fraunces (Latin headings), David Libre (Hebrew headings), IBM Plex Sans Hebrew (body).
- A night-plum header (`#24141e`) with a lamp-gold rule (`#d6a54a`); gold marks the playing row, progress and the visitor's month; warm paper surfaces. Signature: the home page's month cards, the current one lit like the lamp.

## Data gaps (open)
Fields the pages need that the data lacks. The site shows what the data has and parses nothing.
1. **Rows of his that have no speaker.** chasidut `c-b7b` (Yud-Tes Kislev farbrengen 5781) and `c-b8n`, `c-b8u`, `c-b8w`, `c-b9e` (Basi LeGani 5721, 4 parts, 3.4 h) are canonical with `speaker_id` null ("Rabbi Yosef klyan" in the title); their ytchassidus copies (`y-2da` …) carry speaker 66 but are copies, so the site misses them. Also to review: `y-3fg`, `y-3lm` ("Yosef Klein"), `y-8w8` (with Reb Leibel Altein), `y-6eq` (a panel). Fix: carry a cluster member's speaker to a canonical that has none, or add "klyan" to chasidut's name rule.
2. **Maamar classes without `genre:maamar`:** `y-3s7` (on ביום עשתי עשר תשל"א), `y-610` (חלצו תרנ"ט), `y-774` (ואתה תצוה תשמ"א). They sit on `/shiurim/`.
3. **No `rebbe` on maamarim with no `work`:** Zachor 5665 (9), HaOmnam 5643 (4), Basi LeGani 5745 (1): the "Other maamarim" group.
4. **No `piece_sid` on most ytchassidus maamar rows** (Zachor 5665, HaOmnam 5643, the Hemshech 5666 sugya, Lachen Emor, Siddur, Ani LeDodi, Basi LeGani 5745, and `y-37l`, which is the same Torah Or maamar as HM `3944` but shows as a separate single class). Courses fall back to the playlist, and these get no Maamarim-collection link.
5. **Playlist names carry his name** ("…, הרב יוסף קליין"; `name_method` `playlist_title`): course titles show it. A `name` less the speaker, as HM series have (`hm_path_less_speaker`), would fix the titles.
6. **No mitzva on Derech Mitzvosecha rows:** `part_no` restarts with each mitzva (tzitzis, ahavas Yisrael, vidui …) but nothing names the mitzva, so the course is shown in runs of 14, not by mitzva.
7. **Upload dates:** 76 of 159 ytchassidus rows have `upload_date_method` `listing_relative` (month precision), so "Newest uploads" is ordered approximately.
8. **Possible duplicate:** HM `12259`–`12263` (Yud-Beis Tammuz 5781, 5 parts, 4.3 h) and `y-433`, `y-434` (the same occasion and year, 2 parts, 3.8 h) are not clustered; check by audio.
9. **Farbrengens with no occasion:** `y-8e8` (Pesach Sheni 5785; its 5780 one has `cal:08-14`), `y-4aw`, `y-5xl` (Motzei Tzom Gedalia), `y-1je`, `y-2zr`, `c-ab1`, `c-ab6`: "Other farbrengens".
10. **Spoken language** null on 99 of 194 rows (no documented fallback for ytchassidus).
11. **No `taught_year`** on 8 rows (HM files with no year; two Derech Mitzvosecha titles without one).
12. **No speaker bio field.** `/about/` is hand content, marked draft.

## Acceptance
- Build prints 194 recordings, 356 h, 21 pages. **[V]**
- 60 + 58 + 29 + 47 = 194, each row on one page (the build checks it). **[V]**
- Every count on the home page's "Through the year" opens a group holding exactly those rows (`/farbrengens/#o-<key>`, `/shiurim/#o-<key>`). **[V]**
- No `page/` directory; `check:consumable --only mini` 0 failures; `check:pages --dir dist/mini` 0 lists over 2 pages. **[V]**
