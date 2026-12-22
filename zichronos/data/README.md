# data/

Processed catalog of zichronos.app, built by [`../scripts/build.py`](../scripts/build.py) from the captures described in [`../raw/README.md`](../raw/README.md). Run `python3 -I zichronos/scripts/build.py` from the monorepo root; the same captures give byte-identical output.

## Layout

```
data/recordings/manifest.json     one row per entry of the site's episodes.json (916 rows, 100 per shard), key `key`
data/installments/manifest.json   one row per installment ("topics") of a recording (1,506 rows), key `key`
data/subjects/manifest.json       one row per subject of Rabbi Seligson's index, subjects.json (237 rows), key `key`
data/subject_refs/manifest.json   one row per (subject, referenced recording) pair, in the index's order (439 rows), key `key`
data/archive_ids/manifest.json    one row per recording (916): the archive's ids for it (unified speaker, calendar, year and topic sids, genre), key `key`
data/summary.json                 counts and hours of this build (the numbers quoted in ../README.md)
data/sync_state.json              the scrape point: when the source was captured, and how to resync
```

- **Shard format** is the monorepo's (see [`otzer/data/README.md`](../../otzer/data/README.md)): JSONL, UTF-8 without BOM, one record per line written as `json.dumps(r, ensure_ascii=False, separators=(',',':'))`, every record has every key in the column order below, numbers stay numbers, missing values are `""` (text), `null` (numbers) or `[]` (lists). Records are sorted by `key`; the file name `ids-<min>-<max>.jsonl` gives the key range. The writer is `otzer/scripts/shards.py` (`write_shards`), which enforces the caps (shard ≤ 256 KB, line ≤ 2,000 characters, manifest ≤ 40 KB); `python3 otzer/scripts/shards.py verify zichronos/data/recordings` re-checks them.
- **`key`** is always `int(sha1(utf-8 text)[:10], 16)`, the monorepo's `hash_key` (unified/scripts/ids.py, drive-sync/scripts/tables.py), of: the recording `id` (recordings); `"<recording id>#<i>"` (installments); `"subject:<name>"` (subjects); `"subject:<name>#<pos>"` (subject_refs). Join on the readable columns (`id`, `recording_id`, `subject_key`), not on shard order.
- **Methods.** A column named `*_method` says where its field(s) came from: `source` = a field of the site's JSON, copied; `derived_*` = computed by a rule in [`../scripts/rules.py`](../scripts/rules.py) (tested by `scripts/test_rules.py`, documented with counts and errors in [`../docs/derived-fields.md`](../docs/derived-fields.md)); `default_*` = not in the source, filled with the site's default; `""` = no value. Columns without a method column are source fields or plain joins/arithmetic on source fields (e.g. `in_id`, `end_sec`).
- **Never parse titles in a site.** Everything a page needs is a column here. If it is missing, add it to `rules.py`/`build.py`.

```python
import sys; sys.path.insert(0, 'otzer/scripts')
from shards import read_shards
recs = read_shards('zichronos/data/recordings')        # 916 dicts
by_id = {r['id']: r for r in recs}
```

## recordings/: one row per recording (episodes.json entry)

Every entry of `episodes.json`, including the pieces that are also part of a full recording (`listing` `in_full`) and the second copies (`same_as`). For the site's own lists, filter on `listing`.

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `hash_key(id)` |
| `id` | text | Source `id`: the site's stable id. Shapes: `<bytes>-<seconds>` (podcast feed items; the first number is the audio file's byte size at posting, the second the duration), `en-<n>`, `he-<n>`, `ar-<n>` (archive files on audio.zichronos.app), `join-<slug>` (recordings the site joined from installments). Treat as opaque |
| `n` | text | Source `n`: Rabbi Seligson's own recording number, shown as "No. N". `""` for 20 entries (all copies, `same_as`). Shapes: `155`, `795-1` (the first piece of recording 795), `886-9`, `460a`, `4-he` (Hebrew series), `1-he-1`. **Not unique**: 15 numbers are held by 2–3 entries (re-posts of the same piece); the site treats the first entry in the feed order as the number's owner (see `page_opens_id`) |
| `title` | text | Source `title`, exactly as given (English, transliterated; 3 titles hold Hebrew letters) |
| `desc` | text | Source `desc`, the description, may hold newlines; `""` for 123 |
| `speaker` | text | `The Lubavitcher Rebbe` when source `voice` is `rebbe` (7 short clips of the Rebbe's own voice), else `Rabbi Michoel A. Seligson`. The site's own rule (app.js player metadata) |
| `voice` | text | Source `voice` (`rebbe` or `""`) |
| `lang` | text | `he` (Hebrew series) or `en`; since 2026-12-22 the language heard in the audio where it heard one (`yi` for 10 recordings) |
| `lang_method` | text | `source` (source `lang` = `he`, 53 rows) or `default_en` (no `lang` in the source; the site files these as its English recordings); `audio_lid`, `audio_tiebreak`, `audio_lid_v3` (heard in the audio, `../../transcripts/data/lang/`, which wins: `../../transcripts/scripts/lang_apply.py`). `listing` still follows the source `lang`, as the site does. The value before the audio is in archive_ids/ `lang_catalog` |
| `listing` | text | Where the site lists it, by app.js's rule on source fields: `full` (no `in`/`same`, not Hebrew, and `parts` set or ≥ 15 min), `short` (the rest of the English ones), `hebrew` (`lang` he), `in_full` (has `in`: a piece of a full recording, reached from it; not listed on its own), `same_as` (has `same`, no `in`: a copy of another recording; not listed) |
| `is_full` | bool | app.js `isFull`: `parts` set or `dur_sec` ≥ 900 |
| `page_url` | text | `https://zichronos.app/<n>`, the address the site links this recording to; `""` when `n` is empty. The site is a single-page app: every address serves the same HTML and app.js picks the recording |
| `page_opens_id` | text | `id` of the recording that `page_url` actually opens (app.js route `/(\d+(?:-he)?)(?:-(\d+))?`, then the number's first owner). Equals `id` for 753 rows; another recording for 139: for `795-1`-style numbers (opens recording 795 at installment 1), for later duplicates of a number, and `""` for the 4 `460a`-style numbers (no route; the site shows its home page) and the 20 rows without `n` |
| `page_part` | int | The installment number the address selects (`/886-9` → 9), else null |
| `dur_sec` | int | Source `dur`: length in seconds |
| `audio_url` | text | Source `url`: the MP3/M4A the site plays (anchor.fm redirects to cloudfront; audio.zichronos.app serves directly) |
| `audio_host` | text | Host of `audio_url` (`anchor.fm` 497, `audio.zichronos.app` 418, `traffic.megaphone.fm` 1) |
| `audio_bytes` | int | `Content-Length` of a HEAD of `audio_url` after redirects (raw/audio_head.json); null if not probed |
| `audio_content_type` | text | `Content-Type` of that HEAD (`audio/mpeg`, `audio/mp4`, …) |
| `audio_head_ok` | bool | The HEAD answered 200 with a length and a non-text type; null if not probed |
| `spotify_url` | text | Source `link`: the episode page on Spotify for Podcasters; `""` for the 416 archive files that are not in the feed |
| `feed_date` | text | Source `date` (ISO `YYYY-MM-DD`) or `""` (416). **Not the recording date**: app.js says the feed's dates are when a recording was last re-posted for its season. Range 2021-01-28 … 2026-12-09 |
| `parts` | int | Source `parts`: the number of installments the site counts, else null (215 set). Usually equals `installments`; 25 of the 215 differ (2 of them have no installments), and 88 recordings have installments but no `parts` (see docs/site.md) |
| `installments` | int | Number of rows in installments/ for this recording (source `topics` length), 0 if none |
| `in_n` | text | Source `in`: the number of the full recording this piece is part of, else `""` |
| `in_id` | text | `id` of that full recording (the number's first owner), else `""` |
| `at_sec` | int | Source `at`: where this piece starts inside the full recording, in seconds; null if no `in` |
| `in_installment` | int | Which installment (`i` in installments/) of `in_id` this piece is, else null |
| `in_installment_method` | text | `derived_exact_at` (an installment starts at exactly `at_sec`: 392), `derived_nearest_at` (nearest installment start within 20 s: 10), `""` (no installment within 20 s, or the full recording has none: 3) |
| `same_n` | text | Source `same`: the number of a recording with the same content (this entry is a second copy), else `""` |
| `same_id` | text | `id` of that recording, else `""` |
| `shelf` | text | Source `shelf`: a hand-made home-page shelf (`chanuka`) or `none` (keep off the seasonal shelf) or `""` |
| `shelf_group` | text | Source `group`: heading within the shelf (`Overviews`, `Also for Chanuka`) |
| `shelf_order` | int | Source `order`: hand-made order on the shelf, else null |
| `cover` | text | Source `cover`: hand-set cover word (1 row) |
| `cover_sub` | text | Source `coverSub` (none at capture) |
| `year_month_key` | text | Month of the Hebrew year the recording belongs to: `tishri` `heshvan` `kislev` `tevet` `shevat` `adar` `nisan` `iyar` `sivan` `tamuz` `av` `elul` (Intl/hebcal-style keys, as app.js), or `""` |
| `year_month_name` | text | That month in Rabbi Seligson's spelling (Tishrei, Cheshvan, Kislev, Teves, Shvat, Adar, Nissan, Iyar, Sivan, Tammuz, Menachem Av, Elul) |
| `year_month_order` | int | 1 = Tishrei … 12 = Elul (the site's "Tishrei to Elul" order), null if no month |
| `year_day` | int | Day of that month (1–30) the recording is about, or null (about the month as a whole, or no month) |
| `year_day_order` | int | The site's sort value within the month: the day, 0 = the month as a whole (sorts first), 32 = Zos Chanuka (after Kislev's days); null if no month |
| `year_method` | text | `source` (source `month`/`day`, 2 rows), `derived_title_site_rule` (app.js `monthOf`/`dayOf` on the title, ported to rules.py, 399 rows), `""` (no month: 515) |
| `title_heb_years` | list[int] | Hebrew years 5400–5799 named in the title, in order (`Purim 5741 (1981)` → `[5741]`) |
| `title_greg_years` | list[int] | Gregorian years 1800–2099 named in the title (`(late 1977)` → `[1977]`) |
| `title_years_method` | text | Always `derived_title_regex` (both year columns come from the title) |
| `subject_keys` | list[int] | `key`s of the subjects (subjects/) that list this recording, in index order; `[]` if none. A recording can be in several subjects |
| `feed_order` | int | 1-based position in episodes.json (newest `feed_date` first, then the archive files) |

## installments/: one row per installment of a recording

From source `topics` (`[{at, t}]`): the chapters of a full recording (the site's "Installments") or the sections of a short one.

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `hash_key("<recording_id>#<i>")` |
| `recording_id` | text | `id` of the recording |
| `i` | int | 1-based position; the site's share links are `https://zichronos.app/<n>-<i>` |
| `of` | int | Number of installments of the recording |
| `title` | text | Source `t`, exactly as given |
| `at_sec` | int | Source `at`: start, seconds from the start of the recording |
| `end_sec` | int | Next installment's `at_sec`, or the recording's `dur_sec` for the last |
| `dur_sec` | int | `end_sec - at_sec` |
| `piece_ids` | list[text] | `id`s of the separately posted pieces that are this installment (recordings with `in_id` = this recording and `in_installment` = `i`); usually 0 or 1 |
| `piece_method` | text | `derived_exact_at`, `derived_nearest_at` (≤ 20 s off), or `""` (no piece) |

## subjects/: one row per subject of Rabbi Seligson's index

From `subjects.json` (`[{s, r: [[n, label], …]}]`), in the index's order. The site lists them A–Z-ish as the index gives them, with no grouping; the calendar columns below are derived from the subject name (method `calendar_method`).

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `hash_key("subject:" + name)` |
| `subject_no` | int | 1-based position in subjects.json |
| `name` | text | Source `s`, exactly as given (e.g. `14 Kislev`, `770`, `Year 5712 (1951–52)`) |
| `kind` | text | `date` (a day of the Hebrew year named by number or letters: 26), `occasion` (a named festival, fast or day with a fixed place: 21), `month` (a month, or a theme without a fixed day inside one: 8), `year` (a Hebrew year: 17), `topic` (everything else: people, places, books, themes: 165) |
| `month_key` | text | Month (same keys as `year_month_key`); for `year` subjects only when the name names one (`Year 5732 Tishrei`) |
| `month_name` | text | Rabbi Seligson's spelling of `month_key` |
| `month_order` | int | 1 = Tishrei … 12 = Elul, null if none |
| `day` | int | Day of the month, null if none |
| `end_month_key` | text | For a span, its last day's month (`Three Weeks`: `av`), else `""` |
| `end_day` | int | For a span, its last day (`9–10 Kislev`: 10; `Chanukah`: 2 Teves), else null |
| `heb_year` | int | Hebrew year the name names (`28 Sivan 5701`, `Year 5712 …`, `Hemshech 5666 (1906)`), else null |
| `heb_year_end` | int | Last year of a span (`Years 5739–5741`), else null |
| `calendar_method` | text | `derived_numeric_day`, `derived_letter_day` (`Yud Shevat`, `Bais Nissan`), `derived_rosh_chodesh`, `derived_named_occasion` (hand list in rules.py `OCCASIONS`), `derived_month_name`, `derived_year_number`, or `""` (no calendar place) |
| `ref_count` | int | Number of references (rows in subject_refs/) |
| `recording_ids` | list[text] | `id`s of the referenced recordings, in index order, without repeats |
| `cal_sids` | list[text] | The archive's calendar subjects (unified `cal:` sids, `../../unified/data/vocab/calendar.json`) for the subject: a `date` gives each of its days (`9–10 Kislev` → `cal:03-09`, `cal:03-10`); an `occasion` the sid(s) of the hand table `OCCASIONS` in rules.py (`Chanukah` → `cal:03-25`, `Purim Katan` → `cal:13-14` Adar I, `Three Weeks` → `cal:bein_hametzarim`); a `month` its month (`cal:02`; `Shabbos Chazon` → `cal:shabbos_chazon`); a `year` subject that names a month that month; else `[]`. Every sid is a unified subject (the build fails otherwise) |
| `cal_sids_method` | text | `derived_calendar_key` (from `month_key`/`day` by the month-number table `CAL_MONTH`), `hand_occasion_table` (OCCASIONS / `MONTH_SUBJECT_SIDS`), or `""` |
| `year_sids` | list[text] | The archive's year subjects (`year:5741`): every year of a `year` subject's span, or the year a date, occasion or month subject names (`28 Sivan 5701` → `year:5701`); `[]` for topics, even those that name a year (`Hemshech 5666` is a work's year) |
| `year_sids_method` | text | `derived_year_number` when `year_sids` is set, else `""` |
| `topic_sids` | list[text] | For a `topic`: the archive's subjects it is about, unified sids of facet `person`, `work`, `topic`, `tag` or `parsha` (`Rashi` → `person:rashi`, `Lubavitch (the town)` → `tag:עיריית_ליובאוויטש`, `Hemshech 5666 (1906)` → `work:hemshech_samach_vav`); `[]` when the archive has no subject that is the same thing, and for non-topics. Every sid is a unified subject (the build fails otherwise). 70 of 165 topics have sids or speakers ([`../docs/derived-fields.md`](../docs/derived-fields.md) §6) |
| `topic_speaker_ids` | list[int] | Unified speakers (`../../unified/data/speakers/`) the topic is about: `Kahan, R. Yoel` → `[8]` (Reb Yoel Kahn); else `[]`. A person the stories are about, never the speaker of the recordings |
| `topic_sids_method` | text | `derived_exact_name` (the name, normalized by `rules.norm_en`, equals the English label or an alias of exactly one unified subject of facet topic/person/work/parsha: 13), `hand_topic_table` (`TOPIC_TABLE` in rules.py gives sids or speakers: 57), `hand_no_match` (read by hand, the archive has nothing that is the same thing: 95), `""` (not a topic) |

## subject_refs/: one row per reference from a subject to a recording

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `hash_key("subject:<name>#<pos>")` |
| `subject_key` | int | `key` of the subject |
| `subject_no` | int | The subject's `subject_no` |
| `pos` | int | 1-based position within the subject |
| `n` | text | Source: the recording number referenced (`448`, `146-1`) |
| `label` | text | Source: the index's note on this reference, exactly as given (`5689, overview, 3 parts`) |
| `recording_id` | text | `id` of the recording the site shows for `n` (the number's first owner). All 439 resolve |
| `n_matches` | int | How many recordings carry that `n` (1 except `501-1`: 2) |
| `label_parts` | list[int] | Every "N parts" in the label, in order (`Collection, 2 parts; Collection, 3 parts` → `[2, 3]`) |
| `label_minutes` | int | "N minutes" in the label, else null |
| `label_heb_years` | list[int] | Hebrew years named in the label (`5739, 50th anniversary` → `[5739]`) |
| `label_method` | text | Always `derived_label_regex` (the three `label_*` columns) |

## archive_ids/: one row per recording, the archive's ids for it

The fields by which the shared data layer (`../../sites/packages/data`) joins zichronos to the rest of the archive. They are a table of their own because `recordings/` lines are already near the 2,000-character cap. Built from the columns above, never from text the site layer reads.

| Column | Type | Meaning |
|---|---|---|
| `key` | int | `hash_key(id)`, as recordings/ |
| `id` | text | The recording's `id` |
| `unified_speaker_id` | int | The `speaker` as a unified speaker (`../../unified/data/speakers/`): `Rabbi Michoel A. Seligson` → **98** (`Reb Michoel Seligson`, ר' מיכאל זעליגסאן, 417 HM items), `The Lubavitcher Rebbe` → **87** (`The Rebbe`) |
| `unified_speaker_method` | text | Always `hand_table` (`UNIFIED_SPEAKERS` in rules.py; test_rules.py checks both names in the committed speaker table) |
| `year_cal_sid` | text | The recording's place in the year (`year_month_key`, `year_day_order`) as a calendar sid: `cal:<MM>-<DD>` for a day 1–30, `cal:04-02` (the archive's Zos Chanuka) for day order 32, `cal:<MM>` for the month as a whole (order 0); a day the calendar lacks falls back to the month. Month numbers are unified's (Tishrei 01 … Elul 12; the site's one `adar` is 06, Adar/Adar II). `""` with no month |
| `year_cal_method` | text | `derived_calendar_key` when `year_cal_sid` is set (a key table on `year_*`, whose own method is `year_method`), else `""` |
| `subject_cal_sids` | list[text] | The `cal_sids` of the recording's subjects (`subject_keys`), in order, without repeats: where Rabbi Seligson's index files it in the year |
| `subject_year_sids` | list[text] | The `year_sids` of its subjects, likewise |
| `genre_sids` | list[text] | `["genre:story"]` on every recording, `["genre:story", "genre:rebbe_voice"]` on the 7 clips whose source `voice` is `rebbe`. `genre:story` is a **collection-level fact from the archive's owner** (2026-12-14: every zichronos recording is a story), not derived from titles or any field ([`../docs/derived-fields.md`](../docs/derived-fields.md) §7) |
| `genre_method` | text | `source_owner_statement` (909) or `source_owner_statement+source_voice` (7: the owner's statement for `genre:story`, the source `voice` for `genre:rebbe_voice`) |
| `subject_topic_sids` | list[text] | The `topic_sids` of the recording's subjects (`subject_keys`), in order, without repeats (106 recordings) |
| `subject_speaker_ids` | list[int] | The `topic_speaker_ids` of its subjects, likewise (1 recording) |
| `lang_catalog`, `lang_catalog_method`, `lang_held` | text, text, bool | recordings/ `lang` and `lang_method` before the audio (equal to them where the audio did not change them; here because recordings/ lines are at the cap), and true where the source's own Yiddish met audio Hebrew (never: the source says no Yiddish). 2026-12-22: 477 agree, 11 changed (9 `default_en` en→yi, 1 he→yi, 1 he→en), 428 not heard (pieces and copies are not read) |

## summary.json

Counts of this build: rows by `listing`, hours (all, listed, by listing), numbers, languages, hosts, installments and piece matches, feed-date range, months, audio HEAD totals, subjects by kind, references. `captured` is the UTC date of the episodes.json capture.

## sync_state.json: the scrape point

When this source was last captured, in the form every source project shares ([INGESTING.md §7](../../INGESTING.md#scrape-points-by-source)). `scripts/build.py` adds the capture it read (the time of the last 200 `episodes.json` in `raw/manifest.jsonl`) on every build. The 2026-12-14 entry was added by hand from `summary.json` `captured`, which has only the day; the next build from those captures replaces it with the exact time.

| Key | Meaning |
|---|---|
| `project`, `site` | this project and the source it captures |
| `last_capture` | UTC time (ISO 8601) of the newest `full` or `update` capture, or its day where only the day is known: the archive's copy of this source is complete up to about then. Read across every source project's `data/sync_state.json`, it answers "until when could the archive hold a copy of something?" |
| `resync` | how to bring this source up to date, and what it costs |
| `written_by` | what writes the file |
| `captures` | one entry per capture, oldest first: `captured` (when; the day where only the day is known), `kind` (`full`: the whole catalog; `update`: an incremental pass against the committed data; `partial`: some fields or some items, which does not move `last_capture`), `what`, `source` (where the time comes from) |
