# Shared data layer

One build step reads the committed `data/` folders of the archive projects and writes a versioned set of JSON files, `dist/data/v1/`. The three main sites and the mini-site build consume those files and nothing else. No site reads `../unified/data` or any other project folder directly.

Markers and path conventions as in [concept-static.md](concept-static.md).

## Where it lives

`sites/` is a new top-level project of the monorepo. It is tooling plus design docs, like `../drive-sync/`: it has `docs/`, a `README.md` and an `index.json`, but no `data/` and no `raw/`, because it captures nothing and commits no data. Its code is an npm workspace, so it uses `packages/` and `apps/` where the Python projects use `scripts/`.

```
sites/
  README.md  index.json  docs/
  package.json            npm workspaces; scripts: build:data, build:archive, build:explore, build:home, build:mini, verify, test
  tsconfig.base.json      strict
  config/
    audio-policy.json     per-source playback switch (hand-edited)
    site.json             the four hostnames, site names (hand-edited)
  packages/
    data/                 @tlt/data: readers, normalizer, emitters, types, verify
    data-client/          @tlt/data-client: browser loader, Hebrew normalizer, search, facet bitsets
    ui/                   @tlt/ui: token CSS per site, <tlt-player>, language switch
  apps/
    archive/  explore/  home/            one Worker each (see stack.md)
  minisites/              the fourth Worker: the mini-site collection (concept-minisites.md)
  dist/                   GITIGNORED: data/v1/, archive/, explore/, home/, mini/
```

## Inputs

Only committed files, read through each dataset's `manifest.json` (the shard list and its `sha256` values are checked before use).

| Input | Used for |
|---|---|
| `../unified/data/{recordings,speakers,subjects,series,series_links,clusters,class_matches,flags}/` | the core model |
| `../unified/data/vocab/*.json` | work order, rebbe order, parsha order and chumash, month names |
| `../unified/data/recording_facts/` | data gaps 3, 9, 13, 15, 16, 17: `class_ord` for otzer `units[].ord`, and the per-recording facts carried into `RecordingDetail` ([Recording facts](#recording-facts)) |
| `../unified/data/subject_sources/` | HM categories only: `label_script`, `label_no` (pipeline d1-6; `HmCategory.script`, `no`) |
| `../unified/data/summary.json` | the counts `verify` must reproduce |
| `../otzer/data/catalog/media/` | `url`, `mime`, `bitrate_kbps`, `filesize` of each otzer file |
| `../otzer/data/catalog/shiurim/` | class title, `part_ids`, `pdf`, `courtesy` |
| `../otzer/data/taxonomy/terms.json`, `../unified/data/otzer_term_tree.json` | the otzer source tree |
| `../chassidus/data/catalog/items/` | `audio_url`, `category_ids`, `category_positions`, `subtitle`, `is_allow_download` |
| `../chassidus/data/catalog/categories/` | the HM source tree and class titles |
| `../chassidus/data/hosting/media_head/` | `status` (to mark the 101 dead files **[V]**) |
| `../gurari/data/{catalog/files,catalog/series,audio/files,crosswalk/hm}/`, `../baras/data/{catalog/files,catalog/series,audio/files}/` | the teacher archives, their `public_url`, and gurari's HM crosswalk |
| `../mgourarie/data/{catalog/files,catalog/series,catalog/gurari_place,audio/files}/`, `../mgourarie/sync.json` | R' Gourarie's Telegram channel (pipeline d1-14), keyed by `source_id`: the recordings gurari does not have ([mgourarie](#mgourarie)) |
| `../chasidut/data/{items,archive_ids,series,pieces}/` | video.chasidut.net (pipeline d1-15), keyed by `key`: every item with its archive ids, the site's series, and the maamarim and sichos its items name that unified has no piece for ([chasidut](#chasidut)) |
| `../yoelchazara/data/{items,archive_ids,series,links}/` | R' Yoel Kahn's chazaras (pipeline d1-17), keyed by the file's number: every file with its archive ids, a series a year, and what the archive's other copies of them review ([yoelchazara](#yoelchazara)) |
| `../{mayonei,heichalmonsey,alperowitz,klyne,greenwald,kaplan,dalfin}/data/{archive_ids,series,pieces,hemshech_maamarim,r2,youtube/playlists}/`, `…/sync.json` | six copied Google Drives (pipeline d1-20), the channels of two of them and Rabbi Chaim Dalfin's channel (2026-12-26), keyed by the hash of the Drive id or video id: every file and video with its archive ids, a series a folder or playlist, the maamarim unified has no piece for, and where each recording's audio is in R2 ([drives](#drives)) |
| `../gurari/sync.json`, `../baras/sync.json` | `unified_speaker_id` (gurari is speaker 73), the artist name |
| `../zichronos/data/{recordings,installments,subjects,subject_refs,archive_ids}/` | zichronos.app (pipeline d1-11): the recordings, their installments, Rabbi Seligson's subject index, and the archive's ids for each recording (unified speaker, `cal:`/`year:`/`genre:` sids; [zichronos](#zichronos)) |

Not read: `review/`, `overrides/`, `transcript_priority/`, `matches/`, `mappings/`, and of `subject_sources/` everything but the two HM-category title fields. They are maintainers' data (the build's effects of them are already in `recordings/`). Everything read is third-party text, so every string is HTML-escaped at render time and never evaluated.

## Why TypeScript, when the repo's build scripts are Python

- The Python scripts **produce** `data/`. This step only **consumes** it, and its consumers are four TypeScript code bases. With the pipeline in TypeScript, the output types (`Recording`, `Subject`, …) are one file that the emitter, the static generator, the Svelte app and the mini-sites all import, so a renamed field is a compile error in every site rather than a blank on a page.
- Two functions must behave identically at build time and in the browser: the Hebrew search normalizer and the slug rule. One implementation in `@tlt/data-client`, imported by the pipeline, guarantees it. A Python copy would drift.
- Node is needed anyway for Wrangler and Vite, so TypeScript adds no toolchain; **[V]** Node 22 is on the build machine.
- The cost is small: reading the shard format is about 40 lines (read `manifest.json`, check each shard's `sha256`, split lines, `JSON.parse`).
- The boundary stays clean: Python remains the only writer of any `*/data/` folder, and nothing under `sites/` is imported by a Python script.

Settings: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. Runtime dependencies of the pipeline: `@hebcal/core` (for the luach) and nothing else. Scripts run with `tsx`.

## The normalized model

- **Recording id.** A string: the unified `rid` in decimal (`"5411"`, `"1004280"`), or `g-<k>` / `b-<k>` / `m-<k>` for a gurari, baras or mgourarie file, `k` = the row's shard `key` in base 36, or `z-<site id>` for a zichronos.app recording (`z-35780854-2212`, `z-en-1101`, `z-join-3-tamuz`; the site's own stable `id`, all `[a-z0-9-]`). Stable because `rid`, `drive_id` and the zichronos `id` are.
- **Row ordinal.** Recordings are sorted by id (unified numerically, then `b-`, then `g-`, then `m-`, then `z-` by the zichronos shard key) and numbered from 0, so the 916 zichronos rows are the last ordinals. Columnar files and bitsets use the ordinal; it is valid only within one build (`manifest.json` `build`), so nothing stores an ordinal across builds.
- **Subject index.** Subjects are numbered in `sid` order; recordings refer to them by that number in columnar files and by `sid` in detail files.
- **Speakers.** The 208 unified speakers keep `speaker_id`. A unified row's `speaker_method` is unified's own: `author` (HM author), `term` (otzer presenter), `none`, or `override` (a hand decision in `../unified/data/overrides/attributions.json`; since 2026-12-18 HM items 48310–48319 and 48411–48415 are Reb Shlomo Kaplan's, [../../unified/docs/speakers.md](../../unified/docs/speakers.md)). Rabbi Baras is unified speaker `9001` (since 2026-12-21 a unified row, method `source_teacher`, `source_ids` `baras:1`; before, this build made the row itself); his slug stays `rabbi-baras` from `../baras/sync.json`. The @chassidus channel's and video.chasidut.net's teachers the archive lacked are unified speakers too (10,000 + n, 20,000 + n; `../../unified/docs/speakers.md` "Source teachers"), and their rows carry them through each source's `unified_speaker_id`. gurari files take speaker 73 from `sync.json`. zichronos rows take `unified_speaker_id` from `../zichronos/data/archive_ids/` (a hand table in `../zichronos/scripts/rules.py`): Reb Michoel Seligson is unified **98** (`Reb Michoel Seligson`, who also has 416 HM items and 1 otzer class), the site's 7 clips of the Rebbe's own voice are **87**; `speaker_method` `source`. This build adds no speaker of its own.
- **Teacher-archive facets.** The `u_*` columns (sids joined with `;`) become the same facet lists as unified rows. Each `u_piece` not already in `subjects.json` is added as a piece subject with its label taken from `book`.
- **Canonical recording.** For a tier-A cluster, `canonical_rid` from `../unified/data/clusters/`. A gurari file with a tier-A HM crosswalk row joins the cluster of its `unified_rid` (240 files **[V]**); the HM row stays canonical and gains the R2 URL as its play source. Tier B and C clusters are ignored.
- **Unit (class).** otzer: `otzer_shiur_id` + 1,000,000 with `part_ids` order. HM: each leaf category the item is in, ordered by `category_positions`, then `part_no`, then id. A unit with one recording is kept in the data and gets no page.
- **Unit count.** **[V]** `units.json` has 5,949 rows: 1,372 otzer classes and 4,577 HM categories with two or more **recordings**. concept-static.md's 5,976 counted HM categories with two or more **catalog items** (4,604). The 27 categories between them reach two only through HM link items that have no audio of their own (`link_type` `SOUNDTRACK` or `CATEGORY`, `audio_url` null; 881 such items in the catalog, none of them in `../unified/data/recordings/`), so they hold at most one recording. The rule is the data's, not a bug: a class page lists recordings, and an item with no audio is not one.

<a id="totals"></a>
### Headline totals (pipeline d1-3)

Every site shows the same number for a work, rebbe, section, month, chumash or speaker: the `total` (`Totals`) on its row of `subjects.json` or `speakers.json`, and `manifest.counts.headline` for the whole archive. The rule:

1. **Counted rows.** A recording counts when it is canonical (index `c` null: one row per tier-A cluster, so an HM item, its otzer twin and its gurari R2 copy count once) and is not a duplicate (index `dup` 0: no teacher-file duplicate, `teacher.duplicate_of` null, and no zichronos copy, `zichronos.same_as` null). A zichronos piece (index `pc` set) is inside its full recording, so it counts only where that recording does not: never in the archive's headline, for a speaker only when the full recording is another speaker's (a Rebbe-voice clip inside one of Rabbi Seligson's recordings counts for speaker 87), for a subject (and a `by_role` day) only when the full recording does not carry it ([zichronos](#zichronos)).
2. **Belonging.** A recording belongs to a subject when it carries the subject **or any subject under it** by the parent chain: a Tanya chapter tag counts for Likkutei Amarim, Tanya and the Alter Rebbe even when the row has no work tag; a piece counts for its owner work or rebbe; a day (`cal:03-30`) counts for its month (`cal:03`). A row counts once per subject, however many of its tags fall under it.
3. **Hours** are the counted rows' `duration_s`, summed, one decimal; **speakers** the distinct `speaker_id`s of the counted rows, the Rebbe left out (`isRebbe`: him and Sicha Yomi; [owner decision 23](owner-decisions.md)). `manifest.counts.speakers` leaves him out too.

This is exactly the canonical, non-duplicate rows of the subject's work slice (`slices/work/`), so a site that loads the slice and counts gets the same number. **[V]** (d1-11) Archive: 33,051 recordings, 17,589.6 h (32,558 before zichronos + its 493 counted rows). **[V]** Tanya: 5,540 recordings, 3,280.8 h, 31 speakers (the explore map's 5,543 included three gurari duplicates; the tanya mini-site's 4,041 and the docs' 5,242 were other selections; `recordings`/`canonical`/`hours` on the subject row still count the `work:tanya` tag alone, 5,528 / 3,272.3 h). Archive: 32,558 recordings, 17,413.7 h.

<a id="series-order"></a>
### Series member order (pipeline d1-3)

`series.json` `r` follows `order`. In HM `part_no` is the part **within a chapter** (every row of Reb Yoel's phone-class Tanya series 717, 690, 664 and 651 has part 1 for its chapter's first class), so ordering by `part_no` put chapter 10 before 6. An HM series where more than half the members carry a section is ordered `section`: by the row's first section in book order (front matter such as `בלאט_הקדמה` or `הקדמה_פרק` first, then numbered sections ascending, so 6 before 10), rows on that section alone before rows spanning it and the next, then `part_no`, then id; rows with no section go last. **[V]** 358 HM series are `section`, 76 HM series and every otzer series (194) and teacher folder (111) stay `part` (`part_no`, then id). Checked: 717 runs הקדמה, 1 #1–#3, 2 #1–#4 … 53 #6; 690, 664 and 651 likewise.

**Pipeline d1-4** applies the same rule to otzer series, where `part_no` is also the part within a class (a chapter): otzer 1004847 (Shaar HaYichud) had chapter 12 before chapter 7 part 2. **[V]** 358 HM and 143 otzer series are `section`; 76 HM series, 51 otzer series and every teacher folder (111) stay `part`. 1004847 now runs 1–5, a four-part class on 5, 6, 7 #1–#3, 8 #1–#2, 10 #1–#2, 11, 12; 1006718 (Likkutei Amarim) starts with its class on the title page and introduction, then chapters ascending.

<a id="sites-read-fields"></a>
### Sites read fields, never text (pipeline d1-5)

No site code (browser or page build) derives structure from a title, a label or a date string (`../../AGENTS.md` "Data first"). Pipeline d1-5 adds the fields the sites had been parsing out of text:

| Field | Was parsed from | Where it comes from now |
|---|---|---|
| `Subject.n` | `label_en` matched against `chapter N` and `label_he` stripped of `פרק` / `סימן` (archive grid cells) | unified `subjects.n`: the number the classifier parsed when it built the numbered section's sid. **[V]** 1,221 sections; the label regex found 1,182 (it missed Igeres HaKodesh simanim, which have no English label) |
| `Series.lang` | `label_parts[0]` / `[1]` looked up in a table of language words | unified `series.lang`: the HM category's own library (`en` / `yi`), the otzer classes' `lang`; teacher folders `teacher.language` |
| `Series.segments` | `label_parts` and a search for the speaker's name in them | unified `series.path`: the HM category path with each category's `seg_type` (`structural`, `rebbe`, `work`, `section`, `piece`, `speaker`, `series`, …) |
| `Series.series_no`, `series_note` | `/^Series\s*#\s*(\d+)/` on a label part | unified `series.series_no` / `series_note`, parsed once from the `series`-typed category (`../../unified/data/README.md` "series"). It also catches a category spelled `SerIes #3`, which the case-sensitive site regex missed |
| `LuachDay.dm`, `month` | `hd` with its last word dropped, or its middle words kept | `@hebcal/core`: the same date's day and month (`gematriya(day)` and the month name), checked against `hd` on 1,500 days |
| `Subject.cal_kind` (d1-6) | `/^\d/` on a `cal:` subject's `label_en`, to tell a named day from a date (moadim month grid, explore Today and its month grid) | unified `subjects.cal_kind`, from the calendar vocabulary ([calendar facts](#calendar-facts)) |
| `RecordingDetail.tanya_cycle` (d1-6) | `מעוברת` / `leap`, `פשוטה` / `regular` in the HM category titles, in the mini-site build (`derive.ts` `deriveCycle`) | unified `recordings.tanya_cycle` |
| `RecordingDetail.tanya_portion`, `DailyReading.portion` (d1-10) | nothing: no site knew which chapter a daily-Tanya row is in (its `section` is empty); the luach mapped only where hebcal's portion starts to one sid | unified `recordings.tanya_portion` and `tanya_yomi/`: the Tanya Yomi schedule keyed by (cycle, `cal` day), never the title ([Tanya Yomi portions](#tanya-yomi)) |
| `RecordingDetail.hm_event` (d1-6) | the `התוועדות חסידים` path, month names and the parent title split on ` - ` (`derive.ts` `catLabel`); the year and date labels cut out of that label (farbrengen `labelRest`) | unified `recordings.hm_event` `label` and `name` |
| `LuachEvent.name`, `base`, `kinds` (d1-6) | a trailing year cut from an event's name; `desc` tested for Chanukah, Yom Kippur Katan, BeHaB, `Chanukah: N Candles`, `1 Candle`, yom tov prefixes; `cat` + `desc` tested for `modern` / `Banot` | `@hebcal/core`'s objects: `RoshHashanaEvent`'s `basename()`, `basename()`, `getFlags()` by flag name; the Chanukah day is the existing `day` (`chanukahDay`) |

`label` and `label_parts` stay, for display only.

### Hemshech maamarim (pipeline d1-6)

The hemshechim mini-site used to place each recording on a maamar itself, by matching titles, HM category titles and piece sids against patterns in its own `data/order.json`, and to group gurari's folders into courses by the first three parts of the folder path. Both are now in the committed data and carried through:

| Field | Was parsed from | Where it comes from now |
|---|---|---|
| `RecordingDetail.hemshech` (`{ hemshech, maamar, method }`, rows of a hemshech's work only) | the title's opening words (class number, `המשך תרס"ו`, `ד"ה` stripped), the HM category leaf titles and the title, against the site's regexes | unified `hemshech_maamarim/` (the `recordings` stage, rule `../../unified/scripts/hemshech.py`) and, for gurari files, `../../gurari/data/hemshech_maamarim.json` (same rule, imported). `method` is `opening`, `opening_other_year`, `piece`, `hm_category`, `opening_unquoted`, `title` or `none`; for chasidut rows `../../chasidut/data/archive_ids` `hemshech_*` (same rule, 2026-12-17) ([../../unified/data/README.md](../../unified/data/README.md), `hemshech_maamarim/`) |
| `basi-legani.json` (`BasiLegani`) | new 2026-12-23 | the Rebbe's Basi LeGani maamarim by chapter, hand-made in `../../unified/data/vocab/basi_legani.json` |
| `guides.json` (`Guide[]`) | new 2026-12-23 | the published study guides, from `../../annotations/data/public/guides/` (absent when the build has no class notes) ([transcript-features.md](transcript-features.md#study-guides)) |
| `line-guides.json` (`LineGuide[]`) | new 2026-12-30 | the study guides of a linked source (Shaar HaYichud, by Rabbi Walters and Rabbi Markel) on the lines of the text: which lines each passage and phrase is on, and when each phrase is said. Only the phone app's data is made from it; the sites read the same guides in `guides.json` |
| `hemshechim.json` (`Hemshech[]`) | the site's `data/order.json` | the hand-made list, moved to `../../unified/data/vocab/hemshechim.json`; the data layer writes it without its matching patterns |
| `TeacherFolder.course` (`{ path, name }`, gurari hemshech folders only) | `label_parts.slice(0, 3)` and its last part | `../../gurari/data/hemshech_maamarim.json` `folders`: the folder's ancestor at depth 3 in `folders.csv` |

**[V]** Unified: Samach-Vav 995 `opening`, 6 `opening_other_year`, 35 `piece`, 41 `title`; Ayin-Beis 410 `opening`, 21 `opening_other_year`. gurari: 44 `opening`, 30 `title`, 9 `piece`, 1 `none`. All 1,344 rows the mini-site shows sit on the same maamar, in the same order and the same 24 courses as before. The site also dropped its title-number tiebreak (`titleNum`, a number at the start or end of the title, after `part_no`): it decided no pair of rows in either hemshech or in likkutei-torah, so removing it changed no page. A course's own label is now the folder's `course.name`, or the series' `lang` (and `series_no`), instead of `label_parts[1]` / the last label part (R' Shlomo Kaplan's English series read "Reb Shlomo Kaplan Reb Shlomo Kaplan"; it now reads "Reb Shlomo Kaplan English").

<a id="teacher-catalog-fields"></a>
### Teacher catalog fields (pipeline d1-6)

The gurari and baras mini-sites had parsed four facts out of catalog text: a Hebrew date string into a day (`hebrewToIso`), the hh:mm out of a title or file name, the `N.` sort number off a folder name, and a maamar's opening words and year off `book` (`splitYear`, and an `includes` test of the book against the folder name). They are now columns of the teacher catalogs, written by their own builds (`../../gurari/scripts/build_catalog.py`, `../../baras/scripts/build_catalog.py`, through `../../drive-sync/scripts/derived_fields.py`; rules, reasons and counts in `../../gurari/data/README.md` "Derived columns"), committed with the catalog, and this build only carries them through. Each records its method.

| Field | Was parsed from (site) | Where it comes from now |
|---|---|---|
| `teacher.class_date`, `class_time`, `class_date_method` | `hebrew_date` matched and searched day by day with `Intl` (`lib.ts` `hebrewToIso`); `/\d{4}-\d\d-\d\d[ _T]\d\d[:.]\d\d/` on the title and file name (`recDate`) | catalog `class_date` / `class_time` / `class_date_method`: `file_name` (a recorder's time stamp: gurari `SoundRecord-…`, baras `MIC-…`) or `hebrew_date` (the arithmetic Hebrew calendar; agrees with ICU on every day of 5600–5900). **[V]** gurari 97 `file_name` + 8 `hebrew_date`, baras 113 `file_name` |
| `Series.teacher.series_name`, `series_no`, `series_no_method` | `/^\d+\.\s*/` on `teacher.series` (`seriesName`, `seriesNo`) | catalog series `series_name`, `series_no`. **[V]** 12 gurari folders numbered |
| `Series.teacher.book_dibur`, `book_year`, `book_year_he`, `book_year_method` | a trailing `ת…"X` year cut off `book` and counted by a letter table (`maamarim.ts` `splitYear`; it counted final letters as 0) | catalog series columns of the same names. **[V]** 64 gurari folders with a year |
| `Series.teacher.series_has_book`, `series_is_book` | `normName(name).includes(normName(book) − ד"ה)` (`collection.ts`), `!==` (`maamarim.ts`) | catalog series columns of the same names |
| chapter of a Tanya row | the digits at the end of a `sec:tanya/<part>:N` sid (gurari `tanya.ts`); `teacher.perek` matched against `^\d+$` (baras `log.ts`) | no new field: `section` sids whose subject's `parent` is the part's work, read as `Subject.n` (`lib.ts` `chaptersIn`; baras keeps rows on exactly one chapter, as before) |
| the book of a baras page | `teacher.book === 'לקוטי אמרים'` (raw catalog value) | no new field: the rows' `work` sid (`work:tanya/likkutei_amarim`, from catalog `u_work`), a route param; the heading is the work subject's label |

The gurari and baras pages built from these are byte-identical to the ones built by parsing. A build older than d1-6 lacks the keys; the sites then show `recorded_date` alone and the folder name as is, and parse nothing.

### Short labels, title parts, mitzvos, track numbers (pipeline d1-6)

More fields the sites had been reading out of text. Each text parse is now a column of committed data with its method (`../../unified/data/README.md`; the rules are `../../unified/scripts/text_fields.py`, tested by `test_text_fields.py`); this build only carries them through.

| Field | Was parsed from | Where it comes from now |
|---|---|---|
| `Subject.short` (`he`, `en`, `method`) | rambam `bookColumn` stripped `ספר ` / `Sefer ` / `Ha`; reb-yoel `toc` split the rendered HTML on `{work label} - ` | unified `subjects.short_he` / `short_en` / `short_method`: `vocab`, curated in `vocab/works.json` (**[V]** the 14 Rambam books: `מדע` / `Madda`); `work_prefix`, a section label that repeated its work's name loses it (**[V]** 4, Sefer HaMaamarim Melukat's volumes: `חלק א - תשרי-חשון`). `year_section` (added in pipeline d1-8), the Sefer HaMaamarim sections: a year section's short label is its year (`תרנ"ט` / `5659`), a Rebbe section's the Rebbe's label (**[V]** 63). Either language may be null: show the label there. Present only when there is one |
| `DailyReading.brief` (Tanya) | home `todayMonths` stripped `תניא:` / `Tanya:` from `label` | hebcal's own `renderBrief('he' / 'en')`, the portion without the cycle's name. The luach is computed here from `@hebcal/learning`, so this stays in this build: it is hebcal's field, not a parse |
| `RecordingDetail.mitzvos` (`p`, `n`, `method`) | rambam `parseMitzvos`: `P159, N323` in the title | unified `recordings.mitzvos` / `mitzvos_method` (`title`), Sefer HaMitzvos rows only. **[V]** 333 of 339 |
| `RecordingDetail.title_part` (`stem`, `n`, `method`) | sippurim `seriesPart` (`… #N`) and `/part\s*[2-9]/` | unified `recordings.title_stem` / `title_part` / `title_part_method` (`hash`: `… #N`, **[V]** 6,967; `part_word`: `… - Part N`, **[V]** 122). Rows of one unit with the same `stem` are the parts of one story |
| `RecordingDetail.audio_kind` (`kind: 'talk'`, `method`) | niggunim home dropped titles matching `מקורות` / `speech` from the mix | unified `recordings.audio_kind` / `audio_kind_method` (`title`), niggun rows only. **[V]** 16 |
| `RecordingDetail.class_date` (`taught_year`, `recorded_date`, `recorded_cal`, `precision`, `method`, `ceiling`, `ceiling_method`; gap 1) | nothing: no site could show a "latest", a current course or a by-year page; `year` is the text's year, not the class's | unified `recordings.taught_year` / `recorded_date` / `recorded_cal` / `date_precision` / `date_method` (a date a source states: HM file names by position, Hebrew years after 5752 in titles and file names, otzer ID3, tier-A duplicates) and `date_ceiling` / `date_ceiling_method` (an upload or file time: an upper bound, never the class date), as they are ([`../../unified/docs/class-dates.md`](../../unified/docs/class-dates.md)). **[V]** 10,947 rows with `taught_year` (7,775 to the day); the 12 speaker sites 1,940 of 9,205. Absent on teacher rows (their dates are in `teacher`) |
| `HmCategory.script` | niggunim: Hebrew letters in an album title chose the collection's Hebrew or English name | unified `subject_sources.label_script` (`hebr` / `latn`), joined by category id. The script of the title, not the library (17 Yiddish-library albums have English titles) |
| `HmCategory.no` | sippurim `byLeaf`: a leading `N -` in a category title, for shelf order | unified `subject_sources.label_no`. **[V]** 42 categories. HM serves no order for sibling categories, only titles |
| `UnitRef.pos` | niggunim `leadNum`: the track number from the start of a title | not a parse: HM's `category_positions` (`currentTrackPosition`) of the item in that category, carried from `../chassidus/data` (HM units only; absent when HM gave none). **[V]** on niggun albums it equals the title's leading number on all 632 numbered tracks; `ord` is the rank (1, 2, 3 …) where `pos` can skip |

Rambam chapters and halachos are now told apart by `Subject.n` and the parent (a halachos is a section under a book, a chapter a numbered section under a halachos), not a regex on the sid.

### Series names and piece years (pipeline d1-6)

| Field | Was parsed from | Where it comes from now |
|---|---|---|
| `Series.name`, `name_method` | `label_parts.slice(-2)` or `.at(-1)` as a short name (archive `seriesTitle` and series page, minisites `seriesTitle` / `seriesName`, explore Rail, browse chip, Voices, continue shelf, search entities); `label_parts[1]` as the otzer language | One rule per source, computed once. `hm_path` and `otzer_work_lang`: unified `series.name` (`../../unified/data/README.md` "series"): an HM series' own category title after its parent's (`ונחה עליו - תשכ"ה / Series #1`), an otzer group's work label and language (`תניא (אידיש)`). `teacher_folder`: the folder's own name after its parent folder's (`Likutei Amarim / Perek 29`), the last two levels of the teacher catalog's `folder_path`, made in `build.ts` (`teacherFolderName`) because the teacher catalogs cannot be rebuilt without their uncommitted Drive crawl. **[V]** 739 series: 434 `hm_path` (each equal to the old `label_parts.slice(-2)`), 194 `otzer_work_lang`, 110 `teacher_folder`, 1 null (a teacher's root folder) |
| `Series.lang` read where `label_parts[1]` was | archive and minisites otzer titles, explore speaker page | the code, shown through each site's language names (`LANG_NAMES`, `STRINGS.he/yi/en`) |
| `Series.segments` read by `seg` | archive `seriesTitle` within a work or a speaker (the path cut where a part's text contained the work's name; a part equal to the speaker's name dropped); explore speaker page (parts equal to the speaker's name or `ספרים` dropped) | the typed path: below the last `work` segment, without `speaker` (and on the speaker page `structural`) segments |
| `Piece.label_year` | `labelHasYear`: the piece's Hebrew year as a substring of the label (maamarim year marks) | unified subjects `label_year` (`norm.find_year` on the label, or the year's letters in it). It also catches reordered spellings (`תשד"מ`, `תנש"א`) the substring missed. Absent on the 11 pieces only a teacher file names: no year mark is shown there |
| `Piece.kind` read by maamarim `courseLike` | `/Series\s*#\s*\d/` on a piece label, or the label containing the speaker's name | `kind === 'label'` (already the data's verdict that a piece is a series name; `pieces()` leaves such pieces out, so it never matched) |
| `RecordingDetail.l` read by the select DSL's `lang_en` | `lang === 'en' \|\| lang === 'אנגלית'`, a raw source value | `l === 'en'`, the code (the same rows: `spoken_lang` is null everywhere) |

A site whose page already sits under a teacher (minisites teacher-folder titles) may show `teacher.series`, the folder's own name alone; everywhere else a series shows `name`, falling back to the plain `label` when the key is absent.
<a id="calendar-facts"></a>
### Calendar subjects, hebcal events, daily-Tanya cycle and event labels (pipeline d1-6)

- **`Subject.cal_kind`** on `cal:` subjects: `month`, `date` (labelled with its date, `5 Kislev`), `named_date` (a fixed date the vocabulary names, labelled with the name: `cal:03-25` Chanuka; `cal:03-19` is labelled `19 Kislev`, so it is a `date`) or `named` (no fixed date: `cal:shabbos_shuva`). It is unified `subjects.cal_kind` (`../../unified/data/README.md` "subjects"), from `vocab/calendar.json`: a date is `named_date` when the vocabulary has a named day on it. No label is read. **[V]** 13 / 366 / 20 / 16; it agrees with the old "label starts with a digit" test on every dated subject, and the moadim and explore month grids are unchanged.
- **`LuachEvent.name`**, **`base`**, **`kinds`** (`luach.ts`, from hebcal's objects, never its strings): `name` is the event's name without the year: hebcal renders one event with its year, `RoshHashanaEvent` (`Rosh Hashana 5787`), whose name is its `basename()` and that name's Hebrew; every other event's name is `desc` / `he`. `base` is `basename()` (`Chanukah` for each day and the eve). `kinds` is the names of the `flags` set (`CHAG`, `EREV`, `CHANUKAH_CANDLES`, `MODERN_HOLIDAY`, `YOM_KIPPUR_KATAN`, `BEHAB` …; the diaspora event's flags for an event in both schedules). The Chanukah day was already `day` (hebcal's `chanukahDay`: `2 Candles` is day 1, `8th Day` day 8, the first candle on the eve has none). Sites skip Israeli modern days, Yom Kippur Katan and BeHaB by `kinds`, label Chanukah by `day`, and tell the first-candle eve by `CHANUKAH_CANDLES` without a `day`. The luach is generated for a rolling three years at build time, so these live here, not in `../unified`.
- **`RecordingDetail.tanya_cycle`** (HM daily-Tanya rows: `{cycle, method, hm_category_id}`, `cycle` `regular` / `leap`) and **`RecordingDetail.hm_event`** (HM rows: `{label, label_method, name, hm_category_id}`) are unified `recordings.tanya_cycle` and `hm_event` as they are. Both are parsed from HM category titles in `../../unified/scripts/hm_category_facts.py` (tested), which documents the rules and counts in `../../unified/data/README.md` "recordings": 714 `regular` and 773 `leap` rows; event labels `leaf` 22,831, `month_parent` 594, `parent_tail` 2,752, with a `name` on 19,670. The mini-site build had parsed these itself (`derive.ts` `deriveCycle` and `catLabel`, farbrengen `labelRest`); the unified rule gives the same value as that code on all 36,017 rows, and every mini-site page is byte-identical.

<a id="class-titles"></a>
### Class titles (pipeline d1-5)

Which recordings are the parts of one class is source data, not parsed: an otzer class is its `shiur_id` with the site's own parts list (`part_ids`, `../otzer/data/README.md`), an HM class is a category; `units.json` `r` lists the parts in class order and the index column `u` gives each row its first class. The explore site folds a class's parts into one row from `u` alone.

The class **title** is the one thing derived from text here, and it is derived in the unified pipeline, not in this build: `../unified/data/classes/` has every class with `title`, `title_method` and `source_title` (`../unified/data/README.md` "classes", rule and self-tests in `../unified/scripts/class_titles.py`). This build copies `title` and `title_method` into `units.json`. Otzer names a class after its part 1 (`display_title` `המשך תרס"ו ד"ה החודש - חלק א'` for class 1006067), so the rule drops that marker: `parts_prefix` (what every part's title shares) or `part1_marker` (only an explicit part-1 marker, when the parts' titles disagree). **[V]** 1,354 `parts_prefix`, 15 `part1_marker`, the other 4,580 classes `source`; no class title ends in `חלק א'`.

<a id="pieces"></a>
### Classes, series order and courses (pipeline d1-12, team 4)

Carried from unified `classes/`, `series/`, the new `placements/` (per recording) and `courses/` ([../../unified/docs/classes-courses.md](../../unified/docs/classes-courses.md)); `inputs.ts` reads `placements` and `courses` as optional datasets (empty when absent). Nothing here is derived in this build.

- **`units.json`**: 6,046 units (was 5,949: 97 otzer `חלק` runs, `class_method` `chelek_run`, `title_method` `chelek_stem`, whose members are separate single-part shiurim joined by the pipeline). New optional keys: `class_method`, `l`, `work` / `work_method`, `piece_sid`, `primary_parts`, `run` (`{no, of, method}` when the speaker taught the maamar more than once in this source). `title_method` `speaker_parent`: an HM class named after its teacher is named by its parent category (Gopin's 19166 `סדר השתלשלות`).
- **`RecordingDetail.units[].primary`**: `true` on the row's primary class (an HM item in an album and a class, or under a year and a date, has one). Otzer rows of a `chelek_run` get that unit in `units`.
- **`RecordingDetail.series_ids`** (`[{id, method: own | cluster}]`): the canonical row of a tier-A cluster also lists the series of its copies on the other site (Gopin's Yiddish Samach-Vav 1007594 gains 101 rows). `series_pos`: the row's place in its `series_id`. `course`: `{id, method}`. `title_part.method` `chelek`.
- **`Series.r`** follows `series_pos` when every member has one, and `order_method` says how (`section_class_part`, `parsha_class_part`, `class_part`): section or parsha in book order, then class, then part, so two classes on one chapter no longer interleave (reb-chaim-shalom 1004111 had 118 breaks, now 0). `order` stays (`section` for the first two, `part` for `class_part`). `series_method` says how the series was gathered; three kinds are new: `hm_class` (189 HM classes that are a speaker's course: Kuntres uMaayan 30612, Reb Leibel's curriculum), `hm_shelf` (4, one speaker on a shared shelf), `otzer_subject` (21). `name_method` gains `hm_path_work` (716 `תניא - לקוטי אמרים / Series #1`), `hm_shelf_speaker`, `otzer_subject_lang`. `series.json` has 842 series (was 628).
- **`courses.json`** (`Course[]`, new, in `ord` order): 3,847 courses: `id`, `speaker_id`, `method`, `name`, `work`, `r` (ordinals), `missing_parts`, `ord`. It reproduces reb-shlomo-kaplan's 120 courses; a speaker site can read it instead of joining in `lib.ts`. Since the upstream-gaps round (2026-12-14, integration-todo row 21) also `key` (unified `course_key`, opaque), `subject` and `year` (the piece, section or work and year sid the course is keyed on; null for the other rules) and `name_en` / `name_en_method` (`subject_label`, `work_year_label`: an English name where the data has a `label_en` for that subject; unified `courses.py` `course_names`).

**[V]** `courses.json` 746 KB (168 KB gzip); `units.json` 2.5 MB (263 KB gzip), of which the new keys are about 370 KB of characters; `series.json` 1.3 MB (111 KB gzip).

### Piece kinds (pipeline d1-3)

`pieces.json` `kind` (`PieceKind`) says which pieces are maamarim. **[V]** 1,308 `maamar`; 17 `sicha` (owner `work:likkutei_sichos`); 1,032 `category`, every `piece:none:…` sid: HM leaf-category names that unified's `hm_label` rule parsed as pieces (sicha topics, 712 niggun-album rows, farbrengen dates, stories); 4 `label`, mis-parsed labels: a speaker's series name (`ר' יואל כהן - Series #1`, `ר' ליבל אלטיין - Series #1`, matched by `Series #`) and two chapter ranges (`כמה פרקים`, `תניא פרקים א-יז`, listed by sid in `build.ts`). Rows whose piece is not a `maamar` carry the flag `piece_not_maamar`, so a mini-site `where` can test `flags` instead of a sid prefix. A maamarim list shows `kind === 'maamar'` only. From pipeline d1-4 the piece's row in `subjects.json` carries the same `kind`, so a view that draws pieces from `subjects.json` alone (explore's Seforim map) can leave out `category` and `label` pieces without loading `pieces.json`. From pipeline d1-6 unified mints no `category` or `label` pieces (its `pieces/` dataset holds one canonical piece per maamar; [../../unified/docs/maamarim.md](../../unified/docs/maamarim.md)): **[V]** 1,036 `maamar`, 16 `sicha`, and a teacher file's `u_piece` is mapped through `pieces/` `alias_sids` to the canonical sid in `build.ts`.

<a id="teacher-files"></a>
### Teacher duplicates and Drive dates (pipeline d1-3)

- **Duplicates.** Uploaded files of one teacher whose originals have the same `source_sha256` (`../<teacher>/data/audio/files/`) are one recording filed twice. The one kept is the file not named `… - Copy`, then the one with fewer catalog `flags`, then the earlier `drive_modified`, then the smaller `drive_id`; the others get `teacher.duplicate_of` = the kept id and the flag `teacher_duplicate`. **[V]** gurari 3 (the same `SoundRecord-2025-…` file uploaded twice into `פרקים יח ואילך - עוד לא מסודר`), baras 3 (two `- Copy` files in `Ve'ateh Tetzaveh`, and `can we actually bring Moshiach?` in `אמונה ומס'נ`, byte-identical to `35 VTZ answering questions.m4a`). The catalog's `same_size_duplicate` pairs whose bytes differ (gurari `Shiur 2`/`Shiur 4` of באתי לגני, `MG Pesach 1`/`Shiur 1`) are not flagged. Duplicates stay in the data (the 669 / 199 counts are unchanged) and are left out of every `total`. From pipeline d1-4 `recordings/index.json` has a `dup` column (1 on these 6 rows), so a client that works from the index alone hides them where it hides copies (the data client's `canonical` group, explore's map, Voices, Speaker and Timeline).
- **Drive dates.** Drive gives no upload or creation time. What the data has: `teacher.drive_modified`, the "last modified" date Drive showed when the folder was crawled (catalog `drive_modified`, every file), and `teacher.drive_modified_at`, the same to the second from the `Last-Modified` header Drive served when the sync fetched the original (audio `source_drive_last_modified`; all 669 gurari files, no baras file). For a file not edited after upload it is the upload time. **[V]** 98 gurari files share 2026-03-09/10 (a re-upload or reorganization of the Drive), so "new this month" by this date overstates those days.

<a id="zichronos"></a>
### zichronos.app (pipeline d1-11)

[zichronos.app](../../zichronos/README.md), *Zichronos of the Rebbe*: stories and insights of the Rebbe told by Reb Michoel Seligson, 916 recordings, 250.1 h. The data layer reads the committed `../zichronos/data/` and carries it through; every derived fact (place in the year, the archive's sids, the speaker) is a column there with its method (`../zichronos/docs/derived-fields.md` §1, §2, §5), so nothing here reads a title.

- **Rows.** Every recording of `recordings/` is a row with `src` `zichronos`, id `z-<site id>`, `l` and `lang` from `lang` (863 `en`, 53 `he`), `duration_s` = `dur_sec`, no series, no units, no cluster. Facets: `cal` = archive_ids `year_cal_sid` (the site's month/day of the year as a sid) then `subject_cal_sids` (Rabbi Seligson's index), without repeats; `year` = `subject_year_sids`; `genre` = `genre_sids` (`genre:story` on all 916, the archive owner's statement that the collection is all stories, 2026-12-14; also `genre:rebbe_voice` on the 7 clips of the Rebbe's voice); `topics` / `persons` / `work` / `parsha` = `subject_topic_sids` (pipeline d1-12, the archive subjects of the recording's index topics, filed by sid prefix: `topic:` and `tag:` → `topics`, `person:` → `persons`, `work:` → `work`, `parsha:` → `parsha`; 106 rows); every `cal` has role `occasion`. A `work:` sid on a zichronos row means the stories are about the work (an overview, its history), not a class on its text, so such a row has no `hemshech` place and no warning is raised for it. Title years stay in `zichronos.title_heb_years`, not in the year facet (a year in a title is what a story is about, sometimes when it was retold).
- **`RecordingDetail.zichronos`** (`ZichronosFields`, every zichronos row, no other): `site_id`, `n` (Rabbi Seligson's number), `listing` (`full` 228, `short` 233, `hebrew` 31, `in_full` 405, `same_as` 19), `desc`, `is_full`, `rebbe_voice`, `spotify_url`, `feed_date` (a re-post date, not a recording date), `feed_order`, `parts`, `installments` (`ZichronosInstallment`: `i`, `title`, `at_sec`, `end_sec`, the piece ids that are this installment and `piece_method`; 301 recordings, 1,506 installments), `piece_of`, `same_as`, `year_place` (the site's month key, name, order, day, `day_order`, method, and its `cal` sid), `subjects` (index subject keys), `subject_cal`, `subject_year`, `subject_topics` (archive sids of its index topics, also in the facets), `subject_speakers` (unified speakers its index topics are about: speaker 8 Rabbi Yoel Kahan on 1 row; not the row's speaker), `title_heb_years`, `title_greg_years`, `shelf`.
- **Pieces.** 405 rows (`listing` `in_full`) are also inside a full recording: `zichronos.piece_of` = `{id, at_sec, installment, method}` (402 matched to an installment), index **`pc`** = the full recording's ordinal, flag `zichronos_piece`; the full recording's `installments[].pieces` point back. They keep their own audio and pages. Counting: [totals](#totals). A list that shows each recording once leaves out a piece whose full recording it also shows (the archive's `canonical()` in `apps/archive/src/pages/a2/list.ts`), so a speaker page lists the full recording, and a day page still lists a piece whose full recording is not on that day (39 pieces carry a subject their full recording lacks).
- **Copies.** 19 rows have `zichronos.same_as` (the recording with the same content): index `dup` 1 and flag `zichronos_copy`, exactly as a teacher-file duplicate, so they are out of every total and every list that hides copies. One of them is also a piece. One unlisted row has source `same` null; it is not a copy and counts. **[V]** zichronos counted rows: 493 = the 492 the site lists + that one.
- **Audio and link.** `play` is the row's own file, source `zichronos` (`AudioSource`): `audio_url` on `anchor.fm` (497, redirects to cloudfront), `audio.zichronos.app` (418) or `traffic.megaphone.fm` (1); `mime` from the HEAD (`audio/mpeg` 676, `audio/mp4` 240); `kbps` from `audio_bytes`. `link` is the site's page `https://zichronos.app/<n>` when the number opens a page (`page_opens_id`), else the original's page for a copy, else the Spotify episode; 3 rows have none. Policy entry `zichronos` (`play`, no download; [audio policy](#audio-policy)).
- **Rabbi Seligson's index** is `sources/zichronos-subjects.json` (`ZichronosSubject[]`, 237, index order): name, `kind` (`date` 26, `occasion` 21, `month` 8, `year` 17, `topic` 165), month/day/span/years as `../zichronos/data/subjects`, the archive's `cal` and `year` sids with their methods, a topic's archive sids `topics`, `topic_speakers` and `topic_method` (`derived_exact_name` 13, `hand_topic_table` 57, `hand_no_match` 95; null for non-topics), and `refs` (each reference's number, label, the label's parsed parts/minutes/years, and the recording `id` and ordinal). 57 subjects map to calendar sids (`Chanukah` → `cal:03-25`, `Purim Katan` → `cal:13-14`, `Three Weeks` → `cal:bein_hametzarim`), 22 to year sids. Of the 165 topics (people, places, books, themes), 70 map to archive subjects or speakers in the zichronos pipeline (`Rashi` → `person:rashi`, `Hayom Yom` → `work:hayom_yom`, `Lubavitch (the town)` → `tag:עיריית_ליובאוויטש`; rule and hand table in `../../zichronos/docs/derived-fields.md` §6); the other 95 were read and have no archive subject that is the same thing (`770`, `Chess`, `Tzivos Hashem`).
- **Same audio on chassidus.com.** Checked in the zichronos pipeline (`../../zichronos/docs/derived-fields.md` §8): none of the 916 is the same recording as Rabbi Seligson's 416 HM items (Yiddish daily luach readings and a farbrengen) or his otzer class, so no zichronos row joins a cluster.
- **Stories for a Hebrew day.** The luach day's `cal` (`cal:03-19`) is a subject; its zichronos recordings are the index rows with `src` `zichronos` whose `f` holds that subject (or, from detail rows, `cal` includes the sid); `calendar/counts.json` counts them with the rest. A month page uses the month sid (`cal:03`), whose `total` includes its days. Named days with no fixed date (`cal:bein_hametzarim`, `cal:shabbos_chazon`, `cal:aseres_yemei_teshuva`) come through the luach's `named`. Adar: the site has one `adar` key, so a title's Adar is `cal:06` (Adar, Adar II); only the index's Purim Katan is Adar I (`cal:13-14`). **[V]** 408 zichronos rows carry a calendar sid (240 of the listed 492); e.g. `cal:03-19` has zichronos rows.

<a id="chasidut"></a>
### video.chasidut.net (pipeline d1-15)

[video.chasidut.net](../../chasidut/README.md), R' Chaim Shalom Deitsch's site and its other teachers: 12,104 items. Every archive field is computed in `../chasidut/data/archive_ids/` (with its method) and carried through here; why it enters here and not in unified: [../../chasidut/docs/archive-ingest.md](../../chasidut/docs/archive-ingest.md).

- **Rows.** Every item whose audio is not lost (12,096) is a row with `src` `chasidut`, id `c-<key in base 36>`, after the zichronos rows. Speaker, facets, `piece_sid`, `part_no` (+ `part_no_method` `title_chelek`), `spoken_lang` (+ method), `l`, `duration_s` and `class_date` (methods `desc_gregorian_weekday` … `desc_bare_year`, `ceiling_method` `site_added`) are archive_ids' columns. `speaker_method` (2026-12-18; before, every chasidut row read `source`) follows archive_ids `speaker_method`: `source` (the site's teacher list, `site_teacher_list`), `text_name`, `title_full_name` (`title_speaker_name`), `title_surname_unique` (`title_speaker_surname`, and archive_ids' own `title_surname_unique`: the surname in another spelling), `title_name_normalised`, `title_first_name_alias`, `title_name_hand` (the 2026-12-18 name rules, ../../chasidut/docs/archive-ingest.md "Speaker names: one person, several spellings"), else `none`.
- **Series.** `../chasidut/data/series/` (the site's subcategory, else category, per speaker): `kind` `series`, `src` `chasidut`, id `c-<key b36>`, `name` "category / subcategory" (`name_method` `site_category_subcategory` / `site_category`), members in `series_pos` order (upload order), `order` `part`. Series without a row are left out. verify counts them apart from unified's.
- **Clusters.** An item the same as an otzer or HM recording at tier A (`same_as_tier` `A`) joins that recording's cluster, or makes one with it (`ClusterKind` `chasidut_match`, id = the rid); the archive recording stays canonical. Tier B is in `chasidut.same_as` only.
- **Uncounted rows.** Stubs (under 2 minutes) and items titled נמחק keep their rows with flag `chasidut_stub` / `chasidut_deleted` and index `dup` 1: out of every total and every list that hides copies.
- **Audio and link.** `play` is the R2 copy (`src` `r2`) at `audio_url`, which is `../chasidut/data/r2` `public_url` of an `ok` copy; a pending copy gives no `play` of its own. `link` is the item page on `http://video.chasidut.net/` (the site has no https; verify allows http for this source only), none for an item the site has removed (`chasidut.status` `removed`, flag `chasidut_removed`).
- **Passes, events and twin dates (2026-12-18).** `RecordingDetail.pass` (`PassFields`: `key`, `year`, `pos`, `method`) is archive_ids' `pass_*` (which pass through its work a class is: `../chasidut/scripts/archive_rules.py` `passes`); `RecordingDetail.event` (`EventFields`) is `event_*` (a farbrengen's occasion and year). A canonical otzer or HM recording with a tier-A chasidut copy in its cluster gets the copy's pass, and its class date when unified states no `taught_year` (`class_date.method`, `pass.method`, `event.method` `from_chasidut_copy`; the copy with a day first; the recording's own ceiling is kept): a join, no derivation. **[V]** 683 class dates (625 otzer, 58 HM), 364 passes carried. The event was carried too until 2026-12-18 (10 events), and is no longer: one copy's key put a single HM part of an evening on another event than its sibling parts, which have no copy (farbrengen site), so only chasidut rows carry `event`. `chasidut.subject_methods` gains `title_day` (Hayom Yom days).
- **What the sites read, traced (2026-12-18).** On the 10,944 canonical chasidut rows, archive_ids' class date, language and event already reach the row: `class_date.taught_year` 8,016 (`recorded_date` 5,219), `l` = `spoken_lang` 8,305 (the other 2,639 have none in the data: no language word, no tier-A archive copy, and a speaker under the 90% rule), `event` 842. The `year` facet (547 rows) is the year of the **text**, as in unified, so chasidut's class year never belonged there, except for farbrengens: a farbrengen's year is when it was held (unified gives every HM farbrengen that year), and the mini-sites file farbrengens by `year[0]` (the `timeline` module and `derive.ts` events), so chasidut's 1,127 canonical farbrengens had no year and reached no year page. Fixed upstream in `../chasidut/scripts/archive_ids.py`: a farbrengen with a class year and no year sid gets `year:<taught_year>`, `chasidut.subject_methods` `farbrengen_class_year` (902 rows; canonical `year` 547 → 1,439, farbrengens 0 → 892). The event key is carried as `RecordingDetail.event` (no change was needed in unified: chasidut enters here); its two faults found by the farbrengen replan were fixed in archive_ids too: `event.method` `occasion_year_upload_day` (no speaker: the upload day joins the key, 122 rows) and `occasion_year_part_split` (a repeated part number starts the next evening, 77 rows in 25 events). [../../chasidut/docs/archive-ingest.md](../../chasidut/docs/archive-ingest.md) "Event", "Farbrengen year".
- **Maamarim, courses, shapes (2026-12-17).** A chasidut row's `piece_sid` and `piece_method` are archive_ids' (`dibur_subcategory`, `dibur_title`, `dibur_title_new`, `ls_title`, `hemshech`, or the subject method; before, every chasidut piece said `teacher`); a piece from `../chasidut/data/pieces/` is added as a piece subject under its `parent_sid`. `RecordingDetail.hemshech` comes from archive_ids `hemshech_*` (the unified rule). `RecordingDetail.course` is archive_ids `course` (`method` `piece`, `section`, `work_year`, `event`; joined to the speaker's HM/otzer course where the key is the same), and for a row with a pass the pass (`method` `pass`, id `pass_course`); `courses.json` adds the 67 passes (`method` `pass`, `key` `pass:<pass key>`, `r` in `pass.pos` order, `cycle`) and the chasidut courses no HM/otzer row is in (name, key and subject from archive_ids). `PassFields` gains `work` and `cycle`. Chasidut `Series` carry `shape` / `shape_method`, `work` (the members' most specific work) and `lang` (the rows' majority) from `../chasidut/data/series`, and `order` `section` for the two hemshech series ordered by maamar (`order_method` `section_ord`). `ChasidutFields.speaker_title` is a speaker-less row's title-derived speaker name (`title_speaker`, `title_speaker_name`, `title_speaker_surname`; from 2026-12-18 every speaker-less row, and also `title_name_normalised`, `title_surname_unique`, `title_first_name_alias`, `title_name_hand`); `ChasidutFields.speaker_name` (2026-12-18) is that name where no archive speaker obviously has it (archive_ids `speaker_name`, method `title_speaker`, or `title_name_grouped` where one person's spellings are shown as one; 140 rows, 66 names): the speaker to show while `speaker_id` is null; `piece_method` and `subject_methods` gain `dibur_subcategory_variant`, `dibur_title_variant`, `dibur_title_other_section` and (subjects) `title_section` (../../chasidut/docs/archive-ingest.md, 2026-12-18); quality `duplicate` (an override) is flagged `chasidut_duplicate` and uncounted like a stub.
- **Classes refiled by their transcripts (2026-12-24).** `piece_method` `transcript`: the class reads this maamar and its source names another. `RecordingDetail.refiled` keeps what the source said (`source_piece_sid`, and `source_title` where the title was changed, `title_method` `transcript`), from unified `piece_raw_sid` and `recording_facts`, or `refiled.json` in `chasidut/data/` and `ytchassidus/data/`. `source_section` is there only where the section was refiled (Derech Mitzvosecha's mitzvos are sections), null when the source named none; for unified's recordings it is from `sections_refiled.json` (2026-12-28, chapters of Tanya). No page shows it yet.
- **Names of repeated series (2026-12-27).** Where a teacher taught one thing more than once, `title` (and the index's `t`) is unified `class_names/`'s, `title_method` `class_name`, and `RecordingDetail.class_name` keeps the source's title, the series label and the methods. `part_no` (index `p`) follows the name where the source's number counted the classes of the series (`source_part_no` keeps it), and `series_pos` where the parts of a chapter stood in another order. The build stops when a source's title is no longer the one the name was made from: rerun `unified/scripts/class_names.py`. [../../unified/docs/class-names.md](../../unified/docs/class-names.md)
- **Rounds (2026-12-28).** `RecordingDetail.round` (`ClassRound`): which of the times its teacher taught `about` the class is from, on every class of a thing he taught more than once (unified `class_rounds/`). A list with many of one teacher's classes shows a line per `key`, in `ord` order, with `he`/`en` as they are.
- **`RecordingDetail.chasidut`** (`ChasidutFields`): `site_id`, `kind`, `status`, `last_seen`, `page_url`, `description`, `added`, `views`, `category`, `subcategory_id`, `speaker_method`, `subject_methods`, `quality`, `audio_status`, `audio_url_method`, `same_as`.

<a id="yoelchazara"></a>
### R' Yoel Kahn's chazaras (pipeline d1-17, the genre d1-18)

[yoelchazara](../../yoelchazara/README.md): 719 files of his reviews of the Rebbe's farbrengens. Every archive field is computed in `../yoelchazara/data/archive_ids/` with its method ([columns](../../yoelchazara/data/README.md)) and carried through here.

- **Rows.** `src` `yoelchazara`, id `k-<n in base 36>`. Series: one a year, id `k-<key b36>`.
- **Clusters.** A file the same as another recording by audio joins its cluster, or makes one (`ClusterKind` `yoelchazara_match`; id the rid, or 6,000,000 + n between files of this source). The archive's recording stays canonical unless the row has `main_method` `event_audio_longer`: then it holds the other whole, and is.
- **`genre:chazara`** (d1-18, [owner decision 20](owner-decisions.md)): on every row, on Heichal Menachem's 279 and on 11 of the channel's. It comes from each project's data, not from this build. A chazara has no `event`.
- **`RecordingDetail.farbrengen`** (`Farbrengen`): the farbrengen a chazara reviews: `key` (one for every chazara of that farbrengen), `label` and `label_he`, `method`, its `days` and `days_method`. `class_date` is the farbrengen's year only: no source gives the day of the chazara.
- **Other rows filled.** HM's chazaras and the channel's get the parsha and days of the farbrengen they review where they have none (`../yoelchazara/data/links/`): `fills` `yoelchazara_match` from the episode the audio matched (133 rows), `hm_file_name` from HM's file name (57).
- **Uncounted rows.** `yoelchazara_stub` (15 files: 14 blank tapes, also `yoelchazara_blank`, and one with a minute of speech) has index `dup` 1.
- **Audio and link.** `play` is the R2 copy, byte for byte; one is `audio/mp4`. `link` is the file's page at its origin.
- **`RecordingDetail.yoelchazara`** (`YoelchazaraFields`): `origin`, the title at the source, the tape, `quality`, `speech_s`, `same_as` with `own_audio_s`.

<a id="drives"></a>

### The copied Google Drives and channels (pipeline d1-20; videos 2026-12-26)

Seven projects of one shape: [mayonei](../../mayonei/README.md), [heichalmonsey](../../heichalmonsey/README.md), [alperowitz](../../alperowitz/README.md), [klyne](../../klyne/README.md), [greenwald](../../greenwald/README.md), [kaplan](../../kaplan/README.md), and [dalfin](../../dalfin/README.md) (Rabbi Chaim Dalfin's YouTube channel, no Drive). Every archive field is computed in `../<project>/data/archive_ids/` with its method ([rules](../../drive-sync/docs/source-fields.md)) and carried through here.

- **Rows.** `src` the project, id `d-<key in base 36>` (one id space: the key is a hash of the Drive id or video id). A row is a file on the Drive (items `drive:<id>`) or, since 2026-12-26, a video of the project's channel (items `yt:<id>`; `RecordingDetail.drive.video_id`, `ids.drive_id` null, `drive.path` `''`): mayonei 18 videos, heichalmonsey 383, dalfin 1,478 (all of it). 5,331 rows. Only recordings in R2 are rows; plain copies were never uploaded. A video's title counts as its file name and its smallest playlist as its folder, so its methods say `video_title`, `playlist_name`, `playlist_and_title`, `series_and_title` (and `youtube_upload_date` for the date ceiling, `playlist` for a series' name). All the playlists a video is in are `drive.playlists` (`pn` and the channel's own title, from `data/youtube/playlists/`; pipeline d1-21, 2026-12-27), so a page can keep a gathering playlist such as "Tributes" that is no series.
- **Series.** One a folder and teacher, id `d-<key b36>`; courses and passes come from the project's fields.
- **Clusters.** `same_as` tier A (the file holds the whole of another recording) joins that recording's cluster, or makes one of kind `drive_match`. The Drive's file is canonical only with `main_method`, which the pipeline sets when it has a minute more sound. Tier B (part of it, or unclear) joins nothing: it is in `RecordingDetail.drive.same_as` to look at.
- **Flags.** `drive_stub`: under two minutes (11).
- **Audio and link.** `play` is the R2 copy, its address read by key from `../<project>/data/r2/` (`public_url`; archive_ids has no address since 2026-12-26, so a move in R2 changes only that table). `link` is the file on the Drive, except where `sync.json` has `drive_public: false` (kaplan): then there is none; a video's `link` is its watch page on YouTube.
- **Mini-sites.** All seven are default sources: [minisites/drives-default.md](minisites/drives-default.md).

<a id="speaker-records"></a>
### Speaker names and spoken language (data-gaps team 1)

Carried through from `unified/data/`, no derivation here:

- **`Speaker.name_en_method`** (`NameEnMethod`): how `name_en` is known, from unified `speakers.name_en_method` ([unified/docs/speakers.md](../../unified/docs/speakers.md)): `hm_author` (HM's English name, styled "Reb …"; 191), `id3_artist` (an otzer-only speaker named by its files' ID3 artist tags, styled "Rabbi …" as otzer's הרב; 14), `override` (a hand decision; 2), `source` for Rabbi Baras (his feed's artist). Every speaker now has a `name_en`, so a `slug` and a `/speakers/<id>-<slug>` path; 1587 is `/speakers/1587-rabbi-boruch-wilhelm`. Reb Chaim Wolosow is one speaker, 217 (HM authors 217 and 218 merged); there is no speaker 218.
- **`RecordingDetail.spoken_lang`, `spoken_lang_method`** (`SpokenLangMethod`), from unified `recordings` ([unified/docs/spoken-lang.md](../../unified/docs/spoken-lang.md)): `otzer_lang` (the otzer class's language term; 8,796), `hm_library_en` (an HM item in the English Library; 6,180), `otzer_match` (an HM item matched at tier A to otzer files whose terms agree; 2,067), `override`; both null on the rest (18,106 unified rows, mostly HM items in its Yiddish library, which also holds Hebrew classes) and on teacher and zichronos rows. `l` is `spoken_lang` where set, else the label as before, so it changed only on 4 HM rows (`yi` → `he`).
- **The collection's `speaker_pages`** (`RegistryEntry.speaker_pages`, `SpeakerPage`): written by the mini-site build into `dist/mini/sites.json`, read by the archive (see the mini-site contract, item 6).

<a id="audio-policy"></a>
<a id="recording-facts"></a>
### Recording facts (data gaps 3, 9, 13, 15, 16, 17)

From unified `recording_facts/` (`../../unified/docs/recording-facts.md`, `../../unified/data/README.md` "recording_facts"). Every key is optional and present only where set; the fixture has none of them.

- **`units[].ord` on otzer classes** is now unified `class_ord`: the parts in `part_no` order. otzer's own parts list (`part_ids`) is in the string order of the titles (ט"ו and ט"ז before י), which is how reb-meilich 1005792, reb-leibel 1001944 and farkash's ולקחתם played 15, 16 before 10. Falls back to the list position when `class_ord` is null. The corrected `part_no` itself comes in `recordings/`.
- **`RecordingDetail.part_no_method`**: `otzer_title_chelek`, `otzer_parts_list` or `hm_title`.
- **`RecordingDetail.class_kind`** `{kind, method}`: `summary` (a סיכום / Summation row), `supplement` (השלמות), `course_part` (a part of a multi-part class). Use it to label a summary instead of testing the title.
- **`RecordingDetail.occasion`** `{label, cal, method}` on farbrengens: the occasion to show beside a farbrengen's title (`סוכות`, `יט כסלו`, `מוצ״ש פרשת נח`). `cal` links the day's subject when there is one.
- **`RecordingDetail.lesson`** `{key, no, side, method}`: rows with the same `key` are side a and side b of one lesson (jacobson's 165 Tanya and Igeres HaTeshuva lessons). `no` is the lesson number.
- **`RecordingDetail.audio_status`** `{status, method}`: `dead` (HM serves 404 and no copy plays; also `dead: true`) or `dead_has_copy`.
- **`RecordingDetail.fills`** `{sid: method}`: the sids unified added to `work`, `section`, `parsha` or `genre` (they are already in those lists and in `f`), and the rule that added each.
- **`RecordingDetail.title_method`** (`strip_bidi`, `strip_bidi_rlo_part`): `title` had bidi control characters, removed upstream. **`rebbe_method`** (`piece_owner`): `rebbe` was cut to its piece's owner.
- Sefer HaMaamarim Melukat and the Rebbe's Sefer HaMaamarim (`work:sefer_hamaamarim_rebbe`) on one row is right: `../../unified/data/vocab/work_relations.json` records them as `same_maamarim` (Melukat collects the Rebbe's maamarim that are also in his yearly volumes). Neither is a part of the other. Since 2026-12-14 (integration-todo row 22) `subjects.json` carries it on the work: `Subject.also_in` `{sid, relation: 'same_maamarim', section}` (Melukat → Sefer HaMaamarim, `sec:sefer_hamaamarim:rebbe`); a site may show the work beside or under `also_in.sid`, never as a part of it.

<a id="sections-sichos"></a>
### Sections, sichos and sibling order (team 5, 2026-12-14)

Unified now decides each subject's place among its siblings: subjects `ord` and `ord_method`, with front matter before chapter 1, volumes by number, Torah Or sections in parsha order, and pieces by occasion. The sort key that `build.ts` used to compute for `Subject.ord` now takes that `ord` when the row has one, and keeps its own key for pieces that only a teacher file names.

The rest is carried through additively. In `inputs.ts`, `USubject` gains `label_method`, `level`, `ord` and `ord_method`, and `UPiece` gains:

- `label_method`, `label_en`, `label_en_method`;
- `rebbe`, `rebbe_method`;
- `section`, `section_method`;
- `ord`, `ord_method`.

There are two new enum values:

- `Subject.short.method` `volume`: `חלק ט"ז` / `Vol. 16`;
- `PieceMethod` `ls_sicha`: a Likkutei Sichos sicha, `piece:likkutei_sichos:0:v<vol>_<occasion>[_<n>]`.

A sicha now hangs under its volume section, so `Subject.kind` and the `piece_not_maamar` flag follow `sec:` parents up to the work, as `Piece.owner` already did. Rules and counts are in [../../unified/docs/sections.md](../../unified/docs/sections.md).

<a id="mgourarie"></a>
### d1-14: R' Gourarie's Telegram channel (2026-12-16)

[mgourarie/](../../mgourarie/README.md) catalogs the Telegram channel of R' Moshe Eliyohu Gourarie, gurari's teacher (speaker 73). Of its 186 messages, 173 are the same recordings as gurari Drive files (its crosswalk) and 10 were uploaded to R2. The data layer reads it with `channelAsTeacher` (`src/build.ts`), a reader keyed by `source_id` instead of a Drive id, and carries it through as a teacher archive:

- **Rows.** Only messages with audio `uploaded` and a `public_url`, not excluded, and with no `same_as_gurari_drive_id`: **[V]** 10 rows, `src` `mgourarie`, id `m-<k>` (`k` = the catalog shard key in base 36), speaker 73. The 173 matched messages are not rows: their recording is the gurari row. Facets from the catalog's `u_*` columns, `play` from `public_url` (source `r2`), `link` the message (`source_url`, `link.src` `mgourarie`), `teacher.source_id` and `teacher.posted_at` set, `ids.drive_id` null. A recorder or messenger time stamp's `class_date_method` reads as `file_name`.
- **Folders.** A message is filed where `catalog/gurari_place/` puts it: in the gurari folder its series continues (`gurari_folder_key`), numbered as that folder numbers it (`gurari_part_number`), so it sits between gurari's own files; the folder's `part_min`/`part_max`/`missing_parts` take it in. **[V]** Basi LeGani 5722 parts 4–5 after gurari's 1–3; Tanya perek 17 part B as no. 47 of `תניא - אנגלית/1. Likkutei Amorim`, after gurari's 46 (17 part A), on `sec:tanya/likkutei_amarim:17`. A series gurari has none of becomes a folder of its own, `Series.src` `mgourarie`, path `/teachers/mgourarie/<k>`, only where it holds a row: **[V]** 3 (Padah Vesholom 5739, Basi LeGani 5740 Sikum, Moadim; 7 rows).
- **The crosswalk as a link.** Each of the 173 gurari rows that is a channel message has `teacher.telegram_url` (the message); the archive's recording page shows it beside the Drive link.
- **Sites.** Every mini-site that takes `gurari` takes `mgourarie` too (the gurari site, tanya, english, hemshechim, likkutei-torah, moadim, parsha); the archive lists the new folders at `/teachers/mgourarie`.

### d1-13: the merge of the six data teams (2026-12-14)

`PIPELINE_VERSION` `d1-13` is the merged pipeline of teams 1–6 (speaker names and spoken language; class dates; recording facts; classes, series order and courses; sections and sichos; pairing and clusters), rebuilt together. What changed for a consumer:

- **Class dates come from their own dataset.** The date columns (`taught_year`, `recorded_date`, `recorded_cal`, `date_precision`, `date_method`, `date_ceiling`, `date_ceiling_method`) moved out of the unified `recordings/` into `recording_dates/` (key `rid`; one row per recording with a date or a ceiling, 35,126 of 35,149), so a `recordings/` shard of 200 rows stays under 256 KB with every team's columns (`dates.py` `split`). The data build joins them back (`inputs.recordingDates`): `RecordingDetail.class_date` is unchanged.
- **`Subject.level`** (`SectionLevel`: `volume`, `rebbe`, `year`, `book`, `parsha`, `hilchos`, `maamar`, `front_matter`, `named`, `chapter`, `os`, `siman`, `seif`) and **`Subject.ord_method`** are carried from the unified `subjects/` (team 5). The maamarim site reads `level` `maamar` to list a hemshech's maamarim as one ordered list in hemshech order (`sefer.ts`) and to keep a maamar section out of a piece's place.
- **Slices are paged by bytes as well as rows** (`SLICE_PART_BYTES`, above), so `verify --strict` passes without a larger budget.
- **Shards in the unified pipeline close early at 256 KB** (`shards.py` `_cut`, one copy in each of unified, otzer, chassidus and drive-sync): `shard_rows` is a maximum, so a dataset whose rows grow can no longer write a file over the cap; existing datasets are byte-identical.
- **Retired speaker addresses** (2026-12-22; no version bump): `speakers-retired.json` (`RetiredSpeaker[]`: `id`, the old `path`, `to`, `reason` `merged` or `renamed`), from unified `speakers_retired.json`. The archive writes a redirect for each. Same day: a channel video's `hemshech`, `hm_event.adar` on Hayom Yom rows of Adar, and `same_as` methods `class_audio` and `reupload` (a second upload joins the cluster of the first, `src` `yt`).
- **Series agree with the main class** (row 26, 2026-12-14; no version bump): `Series.mirror_of` / `mirror_method` (an HM copy no recording has as its series names the one that lists its recordings), `RecordingDetail.series_ids[].method` `class_primary`, and `series-retired.json` (`RetiredSeries[]`: series ids no build makes any more, each with `to`, the series its recordings are in now; the archive serves `/series/<id>` for each as a redirect). 28 more `hm_class` series (869 series in all); ids 51178, 51179, 51181, 51182, 51184, 34469, 34931, 54315, 54490, 56338 are retired ([../../unified/docs/classes-courses.md](../../unified/docs/classes-courses.md)).
- The hook order inside the unified `recordings` stage is fixed and documented ([../../unified/scripts/README.md](../../unified/scripts/README.md), "The hooks inside `recordings`").

## Audio policy

`config/audio-policy.json`, hand-edited, read by the pipeline:

```json
{
 "sources": {
  "r2":    {"mode": "play", "download": true},
  "hm":    {"mode": "link", "download": false, "link": "https://chassidus-content.com/{lang}/player/{hm_item_id}"},
  "otzer": {"mode": "link", "download": false, "link": "https://otzerhachassidus.com/play/"},
  "zichronos": {"mode": "play", "download": false}
 },
 "prefer": ["r2", "hm", "otzer", "zichronos"]
}
```

(The committed file has `play` for every source, owner decision 6. `zichronos` was added in pipeline d1-11: its link is the row's own page, so it has no `link` template; in `link` mode no anchor.fm, audio.zichronos.app or megaphone URL is written, `AUDIO_MARKERS` in `packages/data/src/audio.ts`.)

`mode` is `play`, `link` or `hide`. The committed default is `link` for HM and otzer until the owner has permission to play their audio ([stack.md](stack.md#owner-decisions)); switching to `play` is a one-word edit. The pipeline resolves, per recording, `play` = `{src, url, mime, kbps}` or `null`, following `prefer` across the recording's tier-A cluster and skipping HM files whose HEAD status is 404. With `mode: "link"` no URL of that source is written to any output file. The sites render whatever `play` and `link` say, so the owner changes policy by editing this file and rebuilding. If the owner later mirrors a source to R2, a `rewrite` entry (`{"from": "https://media.heichalapp.com/", "to": "https://chassidus.torahlearningtools.com/hm/"}`) moves every URL without touching a site.

**Hosts we don't link to.** `NO_LINK_HOSTS` (`packages/data/src/sources.ts`; owner decision 27) overrides the policy's `link`: a row's `link`, a unit's `pdf` and `courtesy_url` and a source's `url` are null when they are on such a host, and a row that plays from one has `download` false. The addresses stay in the committed data. `verify` checks the data and `check:links` the built pages.

## Outputs: `dist/data/v1/`

New keys added after phase 0 are optional in `types.ts` and marked "pipeline d1-3" (or d1-4: the index `dup` column, `Subject.kind` on pieces, `section` order for otzer series; d1-5: `Unit.title_method`, `Subject.n`, `Series.lang` / `segments` / `series_no` / `series_note`, `LuachDay.dm` / `month`; d1-6: `RecordingDetail.hemshech`, `hemshechim.json`, `TeacherFolder.course`, the teacher catalog fields (`class_date`, `class_time`, `series_name`, `book_year` …), `Subject.short`, `RecordingDetail.title_part` / `mitzvos` / `audio_kind`, `HmCategory.script` / `no`, `UnitRef.pos`, `DailyReading.brief`, `Series.name` / `name_method`, `Piece.label_year`, `Subject.cal_kind`, `RecordingDetail.tanya_cycle` / `hm_event`, `LuachEvent.name` / `base` / `kinds`; d1-7: `Piece.ext_url` / `ext_src` / `work_method`, the external-list `piece_method` values and `hm_lehavin`; d1-8: `Subject.short.method` `year_section`, the Sefer HaMaamarim Rebbe and year sections `sec:sefer_hamaamarim:<rebbe>[:<year>]` with a short label of the year; d1-9: `Series.start_section` / `end_section` / `sections_covered` / `span_recordings` / `span_method` and `Series.series_ord` / `series_ord_method` (unified `series/`, `../unified/docs/series-order.md`; null on teacher folders); d1-10: `RecordingDetail.tanya_portion`, `calendar/tanya-yomi.json`, `DailyReading.portion` ([Tanya Yomi portions](#tanya-yomi)); gap 1: `RecordingDetail.class_date`; d1-11: zichronos: `Src` / `AudioSource` `zichronos`, `SpeakerMethod` `source`, `RecordingDetail.zichronos`, the index `pc` column and `dup` on zichronos copies, `by_src.zichronos`, `manifest.audio.zichronos`, `sources/zichronos-subjects.json` ([zichronos](#zichronos)); d1-12 (team 4): `Unit.class_method` / `l` / `work` / `work_method` / `piece_sid` / `primary_parts` / `run`, `UnitRef.primary`, `RecordingDetail.series_ids` / `series_pos` / `course`, `Series.series_method` / `order_method`, `courses.json` ([classes, series order and courses](#classes-series-order-and-courses-pipeline-d1-12-team-4)); team 5 (2026-12-14): `Subject.ord` from the unified `ord`, `Subject.short.method` `volume`, `PieceMethod` `ls_sicha` ([Sections, sichos and sibling order](#sections-sichos)); see [Sites read fields](#sites-read-fields)): every real build has them, the committed fixture (`packages/data/fixtures/v1/`) does not, so a consumer must treat them as possibly absent. d1-13 (the merge of the six data teams): `RecordingDetail.class_date` from the unified `recording_dates/` (no longer columns of `recordings/`), `Subject.level` and `Subject.ord_method`, byte-aware slice parts ([d1-13](#d1-13-the-merge-of-the-six-data-teams-2026-12-14)). d1-23 (2026-12-30): `RecordingDetail.co_speakers`, the other speakers of a joint class, and the `speaker_method`s `title_first_of_several` and `folder`. `PIPELINE_VERSION` in `build.ts` (now `d1-23`) is part of `manifest.build`.

Sizes marked **[V]** were measured by building the file's content in a prototype over the committed data (script in [Measurements](#measurements)); compressed means gzip −9. Cloudflare compresses assets on delivery.

| File | Content | Size |
|---|---|---|
| `manifest.json` | `schema: 1`, `build` (a hash of all input manifests' shard hashes, so the same inputs give the same id), `counts`, and for every file below its path, bytes and `sha256` | under 40 KB (**[V]** 27 KB, 194 files) |
| `recordings/index.json` | **Columnar**, one array per column over all 36,933 rows: `id`, `t` (title), `sp` (speaker id), `d` (seconds), `l` (language code), `src`, `f` (subject indexes of every facet and the piece), `se` (series), `p` (part), `c` (canonical ordinal when it is a copy), `u` (first unit), `pl` (1 when playable), `tr` (1 when a transcript exists; all 0), `dup` (1 on a teacher-file duplicate, and from d1-11 on a zichronos copy; pipeline d1-4, optional), `pc` (the full recording's ordinal on a zichronos piece; d1-11, optional) | **[V]** (d1-11) 4.5 MB, 507 KB compressed over all 36,933 rows (before zichronos: 4.3 MB, 487 KB over 36,017) (budget: 5 MB raw, **700 KB gzip**; the gzip size is what crosses the wire) |
| `recordings/audio.json` | Columnar: per row, the play URL with the per-source base factored out, and the source link; `dl` (2026-12-15, optional): 1 when the row's `download` is true, read by the desktop downloader ([../../downloader/](../../downloader/README.md)) | **[V]** 2.2 MB, 268 KB compressed |
| `recordings/detail/<nnn>.json` | Full rows in chunks of 500 by ordinal: every field of the model, including sids, `cal_role`, cluster members, `units` (each with `uid` and `ord`), flags, source ids, `hm_paths`, `play`, `alts` and `link` | **[V]** 71 files for unified (+2), 16.2 MB in all, 1.3 MB compressed, largest 340 KB |
| `speakers.json` | all speakers: ids, names, counts, hours, `is_person`, `role` (`rebbe`, `rebbe_collection`, `collection`, `teacher`), sources | **[V]** 61 KB |
| `subjects.json` | all subjects: `i`, `sid`, `facet`, `label_he`, `label_en`, `parent`, `aliases`, `slug`, recordings, hours, speakers | **[V]** 1.5 MB, 269 KB compressed with every source column; less without `otzer_sources` / `hm_sources`, which are dropped |
| `series.json` | 628 series + 111 teacher folders: label parts, short display `name`, language, typed HM category path (`segments`), series number, speaker, work, span in the work (`start_section` … `end_section`) and rank (`series_ord`; d1-9), counts, hours, ordered recording ordinals, linked series | **[V]** 722 KB, 66 KB compressed (`segments` is 196 KB of it, 6 KB compressed) |
| `pieces.json` | per piece: `sid`, label, owner (its rebbe or work; a `sec:` parent is followed up to the work), year, whether the label spells the year (`label_year`), canonical recording ordinals, distinct speaker ids; d1-7: the text online (`ext_url`, `ext_src`, from unified pieces `ext_url`) and how the work was decided (`work_method`; `recordings` = inferred); upstream-gaps row 22: the section it sits in (`section`, `section_method` `parent` / `recordings`) and its place among its siblings (`ord`, `ord_method`; the same order as its `Subject.ord`) | **[E]** 250 KB |
| `clusters.json` | tier-A clusters: id, kind, member ids, canonical id; `parts: true` on a cross-site cluster whose otzer members are parts that add up to one HM item (unified `clusters.method` contains `part_sum`, gap 10, [pairing.md](../../unified/docs/pairing.md)); kind `hm_same_name` for an HM second upload (gap 10) | **[V]** 144 KB, 36 KB compressed |
| `units.json` | multi-part units: `uid`, title and `title_method` ([class titles](#class-titles)), speaker, ordered ordinals, `pdf`, `courtesy`, matched unit on the other site | **[E]** 700 KB; **[V]** the otzer half is 602 KB, 83 KB compressed |
| `sources/zichronos-subjects.json` | Rabbi Seligson's subject index of zichronos.app (`ZichronosSubject[]`, 237): kind, place in the year, the archive's `cal`/`year` sids, references to recordings (d1-11, [zichronos](#zichronos)) | **[V]** 136 KB |
| `sources/hm-categories.json`, `sources/otzer-terms.json` | the two source trees: id, title, parent | **[V]** 658 KB, 145 KB compressed; otzer far smaller |
| `search/entities.json` | one row per speaker, subject and series: kind, id, display labels, normalized search strings (labels and aliases, both languages), URL path on the archive, recordings | **[E]** 900 KB, 130 KB compressed |
| `calendar/luach.json` | per civil date for three years from the build date: `cal` sid, `parsha` sid (diaspora and Israel), named days, every `@hebcal/core` event, the daily learning (Rambam with Hebrew halachos names) | **[V]** 1.2 MB, 101 KB compressed |
| `calendar/counts.json` | recordings per `cal` sid and per parsha, by role; per `cal` sid the ordinals with role `delivered` / `both` and the headline about/said counts | **[V]** 106 KB |
| `follow/<work>.<section>.json` | the classes that read from a chapter or maamar, and where its text is; 1,913 (Tanya 119, Torah Or 153, Likkutei Torah 278, Derech Mitzvosecha 133, the Rambam 1,009, Tehillim 150, Derech Chaim 17, Shaar HaYichud 54) with Hebrew, Yiddish and English on, none while no language is open (d1-19, [Follow along](#follow-along)) | |
| `aids.json` | which text page, study guide and teachers side by side belong to a subject, a maamar and a recording ([Study aids](#aids)) | **[V]** 1.0 MB |
| `slices/speaker/<speaker_id>.json` | for each speaker with at least 20 recordings: his detail rows, **paged** (below) | **[V]** 68 speakers, 70 files, the largest part 3.8 MB |
| `slices/work/<slug>.json` | for each top-level work: its detail rows and its subject subtree, **paged** (below) | **[V]** 33 works, 37 files; Tanya is 6,462 rows (with the teacher files) in three parts |
| `transcripts/` | reserved; empty | 0 |

**Paged slices.** A detail row is about 1.25 KB **[V]** (play URL, alts, ids, teacher columns), so the biggest slices (Tanya, the two largest speakers) are 7–8 MB whole. Slices are therefore split into parts in ordinal order: a part closes at `SLICE_PART_ROWS` = 3,000 rows, or earlier, before the row that would take its rows past `SLICE_PART_BYTES` = 4.5 MiB (pipeline d1-13; the 5 MiB budget of `verify --strict` with room for the part's other keys). Before d1-13 parts were cut by rows alone, and five slices passed 5 MiB once the d1-12/13 columns made rows longer (the largest, `sefer_hamaamarim_melukat`, 6.04 MB). Part 1 keeps the plain path (`slices/speaker/<speaker_id>.json`, `slices/work/<slug>.json`); part p ≥ 2 is `slices/speaker/<speaker_id>.<p>.json`, `slices/work/<slug>.<p>.json`. Every part carries `part` (from 1) and `parts`; a work slice repeats `subjects` in each part. `speakerSlicePath(id, part)` and `workSlicePath(slug, part)` in `types.ts` build the paths, and `@tlt/data-client`'s `loadSlice` fetches one part or all of them. (The fixture pages speaker 8 at 5 rows per part, to exercise paging.)

**[V]** 194 files and 124 MiB in all (detail chunks 43 MiB, slices 68 MiB); the largest single file is `recordings/index.json` at 4.1 MiB. The Workers limits are 25 MiB per file and 20,000 (Free) or 100,000 (Paid) files per Worker version **[V]** (developers.cloudflare.com/workers/platform/limits, read 2026-12-10), so the data set fits any plan with room to spare. The file count that matters is the archive's HTML ([stack.md](stack.md#file-count)).

Why columnar for the index: the same rows as an array of objects are several times larger before compression, and the two consumers (search and the facet engine) read whole columns anyway. Why chunks of 500 for detail: a chunk stays near 300 KB, and a client that wants one recording computes `floor(ordinal / 500)` and fetches one file.

## How each Worker gets the files

Each app's build **copies** what it needs from `dist/data/v1/` into its own asset folder under `/data/v1/`. So each site reads data from its own origin, a deploy is atomic (code and data change together), and no site depends on another being up.

| Worker | Copies |
|---|---|
| `archive` | everything (it is also the public home of the open data, with `Access-Control-Allow-Origin: *` on `/data/*`) |
| `explore` | everything but `slices/` and `sources/`, except `sources/zichronos-subjects.json` (the Stories view, d1-11) |
| `home` | `manifest.json`, `calendar/luach.json` |
| `mini` | none wholesale: its build reads `dist/data/v1/` and writes per-site selections under `/<slug>/_/data/` ([concept-minisites.md](concept-minisites.md)) |

Data files are requested by plain path and served with `Cache-Control: public, max-age=300, stale-while-revalidate=86400`. Clients read `manifest.json` first and add `?b=<build>` to every other request, so a new build is picked up within five minutes and a build is never mixed with another.

<a id="search"></a>
## Search

`@tlt/data-client` exports the pieces; the archive and the explorer assemble them.

- `normalize(text)`: NFKD; remove U+0591–U+05C7 (cantillation and nikud); remove `'`, `"`, `׳`, `״`, `` ` `` and typographic quotes; fold final letters (ך→כ, ם→מ, ן→נ, ף→פ, ץ→צ); lower-case Latin; turn maqaf, hyphens, slashes, brackets and commas into spaces; collapse spaces. The pipeline uses the same function for `search/entities.json`. Titles are normalized in the browser when the index loads (36,000 short strings, a few milliseconds), so they are not shipped twice.
- `searchEntities(q)` and `searchRecordings(q, filter)`: query words ANDed; score = word-start match over inside match, then entity size or part order. A linear scan: **[V]** 2 ms for a substring over all titles in CPython.
- `facets(index)`: a bitset per facet value, `count(filter)` for live counts.
- Known gaps **[G]**: Yiddish spelling variants (יי/ײ, וו/װ ligatures are folded by NFKD, but not `ע`/`א` vowel spellings), and transliterated queries ("lekutei amarim") beyond the aliases already in `vocab/`. Both are additions to `normalize` and the alias lists, not to the design.

<a id="calendar"></a>
## Calendar

`calendar/luach.json` is computed at build time with `@hebcal/core`: Hebrew date → the data's `cal:<MM>-<DD>` (Tishrei = 01, Adar and Adar II = 06, Adar I = 13, as `../unified/data/vocab/calendar.json` defines), the week's parsha for both schedules mapped to `parsha:` sids (a double parsha gives two), and the named days the vocabulary knows. `verify` checks that every sid in the file exists in `subjects.json`. The browser never computes a Hebrew date.

Pipeline d1-3 adds:

- **`events`** on every day: each event `HebrewCalendar.getHolidaysOnDate` gives for the date in either schedule, merged by name, with `desc` (hebcal's English), `he` (nikud stripped), `cat` (hebcal categories), `chag` (yom tov), `erev`, `day` (Chanukah day 1–8), `only` (`diaspora` / `israel` / null) and the matching `cal:` named-day sid if any. 30 Kislev 5787 (2026-12-10) has Chag HaBanot, Rosh Chodesh Tevet (`cal:rosh_chodesh`) and Chanukah: 7 Candles (`day` 6). A site that needs "today's named days" or "the next yom tov" reads this, not a hand list: `named` keeps only the days that are subjects.
- **`halachos`** on `rambam1` and `rambam3`: each halachos of the portion with its Hebrew name from hebcal's Hebrew locale (`הלכות שחיטה`), Hebcal's English (`Ritual Slaughter`), the chapters, and `label_he` with gematria chapters (`הלכות נחלות פרק ו–ח`). Sites show `he`/`label_he` in both interface languages.
- **`calendar/counts.json` `roles` and `by_role`.** `roles[sid]` lists the ordinals (copies included) with role `delivered` and with role `both`; every other row tagged with the sid has role `occasion`. A view splits any filtered list into "about the day" (`occasion` or `both`) and "said on the day" (`delivered` or `both`) from this one file, without detail chunks. `by_role[sid]` = `{about, said}` over counted rows (the totals rule), for headline numbers.

<a id="tanya-yomi"></a>
### Tanya Yomi portions (pipeline d1-10)

A day's Tanya Yomi portion is usually part of one chapter (about 92% of days), sometimes a whole chapter, and on one day a cycle crosses a chapter boundary. The yearly schedule has two divisions, regular and leap. Unified works out which chapters each portion covers, from the published schedule (hebcal's, transcribed from Sefaria) keyed by (cycle, Hebrew date). It never reads titles for this; see `../../unified/docs/tanya-yomi.md` (counts, title cross-check 148/149). Three outputs carry it:

- **`RecordingDetail.tanya_portion`** on HM daily-Tanya rows (`work:tanya/daily`, 1,487): `{tyid, chapters: [{sid, unit, part}]}`, unified `recordings.tanya_portion` as is; null on other rows.
  - `part` is `whole`, `start`, `middle` or `end`. Anything but `whole` means the row is a **part** of that chapter, so the chapter's own classes are a **superset** of it.
  - `sid` is null for the Approbation (no subject).
  - The chapters are **not** in `section`, `f`, or any count. A portion is not a class on the chapter, so chapter totals and facet filters are unchanged.
- **`he`** on a portion, there and in the luach: a Hebrew class on it, for a reader in Hebrew, since the daily series are in Yiddish and English. `{o, s, e}`: the recording, and the seconds it is on the portion. It joins the portion's paragraphs (`from`, `until`) with the paragraphs the class is heard reading (`../texts/data/follow`); both number them as Sefaria does. One teacher for the whole cycle, the one whose Hebrew classes read the most portions; the rule is in `packages/data/src/tanya-class.ts`. 736 of 744 portions have one (2027-01-01). The title page, the Approbation and the Foreword have none: their text is not in `texts/`, so nothing says where a class is in them.
- **`classes`** on a portion, there and in the luach (2027-01-01, the owner: people should be able to learn the day's Tanya with Reb Yoel and the other teachers): the other teachers' classes that read at least half of its paragraphs, one a teacher and language, `{o, s, e}` as above; 3,434 on 736 portions, 4 on a usual day and 15 at most, and Reb Yoel Kahn on 345. Yiddish, then Hebrew, then English, and in each the teachers who are on the most portions first. `s` is where the portion's first paragraph is read, `e` where the class goes on to what follows the portion, not the last words read, since the explanation runs past them. A short look ahead or back (under a fifth of the reading) moves neither. Within two minutes of the class's start or end they are its start or end. Left out: the teacher of the day's own classes (`r`) in that language, a class with no named teacher, the Rebbe, and one that is on the portion for less than two minutes. The places are the computer's match and were not checked by ear. `he` is the first Hebrew one.
- **`calendar/tanya-yomi.json`** (`TanyaYomi`) is unified `tanya_yomi/` with rids as ordinals:
  - `portions`: 744, each `{tyid, cycle, ord, cal, from, until, chapters, r}`. That is 355 regular and 385 leap days, plus a 29+30 portion for a 29-day Cheshvan and a 29-day Kislev in each cycle.
  - `by_sid`: chapter sid → the `tyid`s that cover it.
  - A chapter page lists its daily-portion classes from `by_sid[sid]` → `portions[].r`, labelled by `part`. About 150 KB.
- **`DailyReading.portion`** on each luach day's `learning.tanya`: `{cycle, cycle_year, tyid, cal, chapters, r, he, classes}`.
  - `cycle` is the cycle that applies to the date. It is `leap` when the year the current cycle began in (the last 19 Kislev) is a leap year, so 1 Tishrei – 18 Kislev follow the year before. Do not use `isLeapYear(hy)`.
  - `cal` is the day sid(s) the portion is filed under. On the 29th of a 29-day Cheshvan or Kislev it is the 29th and the 30th, because hebcal learns both that day.
  - `r` lists the day's portion classes.
  - Since d1-10, `sids` is every chapter of `chapters` that has a sid. Before, it held only the chapter the portion starts in, which still comes first.
  - The build fails if hebcal's own reading for a day does not start where the data's portion does (the committed schedule is stale; re-export it, `../../unified/raw/README.md`).

With these fields, a view of "today's Tanya" builds its lists as follows:

- **(a) The day's portion classes:** `portion.r`.
- **(b) Whole-chapter classes:** each `portion.chapters[].sid`'s subject, through `f` / the subject's recordings as for any section. Label them as a superset when `part` is not `whole`, and leave out `work:tanya/daily` rows.
- **(c) The other days' portions in the same chapter:** `by_sid`.

No site splits a label to get any of this. **[V]** `real.test.ts`: 30 Kislev 5787 is `leap` (cycle year 5787), LA 4 `middle`; 1 Tishrei 5788 is still `leap`, cycle year 5787.

<a id="follow-along"></a>
### Follow along with the text (pipeline d1-19)

The words are not in the data build. The texts' Worker (`https://texts.shiurim.torahlearningtools.com`, [../apps/texts/README.md](../apps/texts/README.md)) serves one `TextChapter` for each chapter or maamar: its lines, and each class's places in them. A page loads it when it is opened, so there is one copy of a text and it is never of another version than its places (the owner, 2026-12-24).

What the sites need to build their pages is in `follow/<work>.<section>.json`, one `FollowChapter` each, made by `src/follow.ts` from `../texts/data/` ([../../texts/docs/follow.md](../../texts/docs/follow.md)): the address of its page (`page`) and of its text (`file`), its title, parsha and `sids`, the edition with its license and credit, and for each class its stays (`visits`: seconds and paragraph) and when it leaves for another chapter (`away`). A chapter of Tehillim also has `verses`, the paragraph of each verse: those between two verses are Rashi on the first. The lines of its `TextChapter` say it themselves (`verse`, `by`). A chapter whose text was read from a scan and is not Sefaria's has `scan`, which changes the credit under it. A book is one line in `BOOKS` there. What gets in:

- **Only books in `config/follow.json` `served`**, the ones the Worker has.
- **Only languages in its `langs`.** With none, no file is written, and no site shows a page or a link. Each is its own switch; Hebrew, Yiddish and English are on. `FOLLOW_LANGS=he,yi npm run build:data` overrides it for a local preview.
- **Only canonical recordings whose `play.url` is the `audio_url` that was timed.** Another upload of the same class may start at another second.
- **Only `sure` stays.**
- **Only classes on the chapter.** One that merely refers to it (`turns_to`) is left out, by the owner's word of 2026-12-28 ([../../texts/docs/follow-roles.md](../../texts/docs/follow-roles.md)). `role` is `main`, or `runs_on` for a class on the chapter before or after that goes on into this one; `on` is then the chapter it is on, and `stays` when it is in this one. `away` still says when a class leaves for a chapter that doesn't list it.

`verify` checks that every class plays, that times are in order and that every paragraph exists. Consumers: the `site:text` pages of tanya ([minisites/tanya.md](minisites/tanya.md#follow-along)), likkutei-torah ([minisites/likkutei-torah.md](minisites/likkutei-torah.md#follow-along)) rambam ([minisites/rambam.md](minisites/rambam.md#follow-along)) and reb-chaim-shalom ([minisites/reb-chaim-shalom.md](minisites/reb-chaim-shalom.md#follow-along)), which share `framework/modules/follow-text.ts`; and `/_shared/follow.json` on the collections, from which every player there and explore's knows the page a class is on now (`minisites/build/texts.ts`).

<a id="aids"></a>
### Study aids

`src/aids.ts` writes `aids.json` (`Aids`) from the follow files, `guides.json`, the passages and the subjects: links only, never a word of the texts. Consumers: the archive (subject and recording pages), explore (a class's links), the collections (`framework/modules/aids.ts`, `/study-aids/`) and the landing page ([ai-notes-ux.md](ai-notes-ux.md)).

| Field | What |
|---|---|
| `subjects` | sid → its aids. A chapter of Tanya has its text; a mitzvah of Derech Mitzvosecha its text, or its place in the list when that is in several chapters; a maamar its text (Torah Or, Likkutei Torah), its guide and the teachers side by side |
| `pieces` | the same for a maamar by its key on the `maamarim` site (first 10 hex digits of `sha256(piece_sid)`) |
| `recordings` | recording id → the text at the first chapter it reads from (`?with=<id>`), and the guides made from it |
| `Aid.kind` | `text`, `guide` or `side`; a list is in that order |
| `Aid.href` | path on the collections' host |
| `Aid.name`, `Aid.line` | English and Hebrew; `line` of a chapter's text gives its number of classes and their languages, most first |

A maamar has `side` when two teachers or more, the Rebbe not counted, speak on its passages. `verify` checks that every key is a subject or a recording; `npm run check:links` that every address was built, and that the number of classes is the one on the page. `readStudyAids` reads the file with the counts of notes and stories, for the pages that gather them.

<a id="mini-site-contract"></a>
## Mini-site contract

The mini-site collection is designed in [concept-minisites.md](concept-minisites.md): its framework, modules, per-site `site.json`, themes, player and routing are that document's, and its code lives in `minisites/`. This section fixes only the boundary between it and the rest: the data it consumes, how it links and plays audio, and what it gives the landing page.

1. **Data.** The mini-site build reads `dist/data/v1/` at build time, with the field names in `@tlt/data`'s `types.ts`, and writes its own per-site selections (its `select` filter stays its own; the data layer does not implement it). `schema` in `manifest.json` changes only with a breaking change, which also changes the folder (`v2`).
2. **Its stated needs, mapped to outputs.** The list is "Data needs" in concept-minisites.md.

| Need | Where it is |
|---|---|
| 1. recordings with facets | `recordings/detail/*` (all fields), `recordings/index.json` (columns). Canonical = the `c` column is empty |
| 1. `audio_url`, `alt_audio_urls` | `play` (the resolved source) and `alts` (the other tier-A cluster members' sources, in preference order) in detail rows. Both follow the audio policy, so they are absent for a source in `link` mode |
| 1. `order` | `ord` in each of a detail row's `units`: the position within that class (otzer part order; HM `category_positions`, then `part_no`, then id) |
| 1. `hm_path` | `hm_paths` in detail rows: for each HM category, the list of category ids root-first; titles in `sources/hm-categories.json` |
| 2. speakers | `speakers.json`, with canonical counts and hours; headline numbers from `total` ([totals](#totals)) |
| 3. subjects in section order | `subjects.json`; each row has `ord`, its place among its siblings (numeric for numbered sections, `vocab` order for works, parshiyos and months) |
| 4. series with ordered members | `series.json` |
| 5. pieces | `pieces.json`: per `piece_sid`, label, owner, year, canonical recording ids, distinct speaker ids, `kind` (only `maamar` is a maamar; [pieces](#pieces)) |
| 6. clusters | `alts` on each row covers player fallback; `clusters.json` lists tier-A clusters with members |
| 7. gurari and baras | they are ordinary rows (`src` `gurari` / `baras`) with facets from the `u_*` columns, `play` from `public_url`, duration from `output_duration_s`, and the cluster link to their HM twin |
| 8. calendar | `calendar/luach.json` (date → sids), `subjects.json` for labels, `calendar/counts.json` |
| 9. per-site selections | done by the mini-site build |

3. **Shared code.** `@tlt/data-client` (`normalize`, search, facets) and, from `@tlt/ui`, the player core: a class with no markup that drives an `<audio>` element (position store, speed, Media Session, fallback through `alts`, the `?t=` parameter). The archive's `<tlt-player>` and the mini-sites' `<ms-player>` are both shells over it, so saved positions and fallback behave the same everywhere. A mini-site must not reimplement `normalize`.
4. **Links out.** A recording's full page is `<archive host>/r/<id>` (this settles the URL pattern that document left open), and an entity's page is the `path` in `search/entities.json`. Hostnames come from `config/site.json`.
5. **Audio.** Only through `play` and `alts`. A row with `play: null` shows its `link` (the source site) instead of a player. A mini-site never builds an audio URL, so the owner's playback decision applies to every site from one file. `<audio>` needs no CORS, and both source hosts answer range requests **[V]**, so seeking works.
6. **What the landing page reads.** The registry the mini-site build writes, `dist/mini/sites.json`. The landing page needs these fields per site and no others: `slug`, `name.he`, `name.en`, `tagline.he`, `tagline.en`, `group`, `recordings`, `hours`, `card` (the card's token subset), `featured` (a rank or `null`) and `rotate` (optional: `{"when": "before_yom_tov" | "otherwise"}` for the calendar slot). [concept-landing.md](concept-landing.md#the-mini-site-slot) says how they are used. The archive reads `speaker_pages` (data-gaps team 1): each site's pages dedicated to one speaker, `{speaker, path, title}`, from fields alone (`minisites/build/generate.ts` `speakerPages`): the site's home when the site is one voice (`group` `voices` or `rebbe`) and one speaker holds more than half its selected rows; every page whose route variable `:speaker` holds a speaker id (`/rambam/teachers/99/`, `/tanya/teachers/13/`), or that a module marks with `PageSpec.speaker` (a hemshechim course, `/hemshechim/ayin-beis/course/hm-13/`); first pages only, the shallowest per speaker. The archive's speaker page links to each under "On the collections site", so the collection is built before the archive (`npm run build`, CI). **[V]** 2026-12-14: 336 pages in 25 sites, among them the 16 teacher sites and the Rebbe's `kol-rabbeinu`.
7. **File count.** The mini Worker's files count against the same per-Worker limit as the archive's ([stack.md](stack.md#file-count)); that document estimates about 9,000 pages.

## Generated output

- Everything under `sites/dist/` is generated and gitignored (the root `.gitignore` gains `sites/dist/` and `sites/**/.wrangler/`). Nothing generated is committed, which also keeps the repo's 256 KB rule: several output files are larger than that by design.
- `npm run build:data` takes a few seconds **[E]** and is deterministic: same inputs, same bytes, same `build` id.
- It runs locally and in CI. CI builds the data once and the four sites from it, then deploys ([stack.md](stack.md#ci)).

## Verify

`npm run verify` fails the build unless:

- the counts match `../unified/data/summary.json` (35,149 recordings, 208 speakers, 5,261 subjects, 628 series), the teacher archives' `uploaded` counts (669, 199) and the zichronos recordings manifest (916);
- every `sp`, subject index, series, unit and canonical reference resolves;
- every slug is unique within its page type and matches `^[a-z0-9/_-]+$`;
- every `play.url` is `https:` and on a host listed in the audio policy;
- no file exceeds 5 MiB (25 MiB is the Workers limit), `manifest.json` stays under 40 KB, `recordings/index.json` under 5 MB and 700 KB gzip, and the folder has fewer than 3,000 files (1,000 until the Rambam's chapters came to `follow/`, 2026-12-24) (these size budgets are reported as "OVER BUDGET" and fail with `npm run verify -- --strict`);
- every exported type has a runtime check on a sample of each file (the checks are hand-written, no schema library);
- (d1-11) zichronos: a row has `zichronos` fields exactly when its `src` is `zichronos` and its id is `z-<site_id>`; `same_as` agrees with the `zichronos_copy` flag and `dup`, `piece_of` with `zichronos_piece`, `listing` `in_full` and `pc`; every installment's pieces name it as their `piece_of`; `cal` is its year place and its subjects' sids; every index subject's sids are subjects and its references resolve;
- (d1-3, when present) every luach event sid and `roles` row resolves, `duplicate_of` names a kept teacher file and agrees with the `teacher_duplicate` flag, `piece_not_maamar` agrees with the piece's `kind`, and a `section`-ordered series on one book has ascending numbered sections.

<a id="measurements"></a>
## Measurements

Reproduce the **[V]** numbers in these docs from the repo root with `python3 -I` and this reader:

```python
import json, glob
def rs(d): return [json.loads(l) for p in sorted(glob.glob(d + '/ids-*.jsonl')) for l in open(p, encoding='utf-8')]
R = rs('unified/data/recordings')
```

- Sources: `Counter(r['src'] for r in R)` → hm 26,178, otzer 8,971. Site language labels: HM yi 19,997, en 6,180; otzer לשון הקודש 4,975, אידיש 3,812, none 175, אנגלית 9.
- Title script (a Hebrew or a Latin letter present): Hebrew 28,551, Latin 6,575, mixed 8, neither 15; 21,676 distinct titles.
- Duration percentiles in seconds: p5 217, p25 937, p50 1,715, p75 2,818, p95 4,074, max 15,059; total 18,874 h.
- Recordings per facet and distinct values: rebbe 17,277 / 7, work 20,606 / 57, section 14,088 / 1,470, parsha 4,450 / 54, cal 16,538 / 414, year 14,838 / 141, genre 23,461 / 10, topics 3,629 / 670, persons 975 / 76; piece 10,598 / 2,222 used.
- Recordings per speaker: 5,958, 5,887, (none: 2,446), 1,616, 1,200, 1,049, 1,018, 1,017; median 5.
- Index size: `json.dumps` with `separators=(',',':')`, `ensure_ascii=False` of the column dict, then `gzip.compress(b, 9)`.
- Audio: `Counter(h['status'] for h in rs('chassidus/data/hosting/media_head'))` → 200: 26,077, 404: 101. otzer audio by `mime`: `audio/mpeg` 8,905, `audio/wav` 66.
- Web Awesome sizes: `npm pack @awesome.me/webawesome` (3.16.0), `esbuild --bundle --minify` of `dist-cdn/components/<name>/<name>.js` imports, `gzip -9`.
