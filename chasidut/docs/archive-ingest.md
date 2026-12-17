# Bringing chasidut.net into the archive

video.chasidut.net's 12,104 items (`data/items/`, about 7,770 h) enter the archive's sites as recordings of source `chasidut`, ids `c-<key in base 36>`. This page says where they enter and why, what each archive field is and how it is derived, the counts, and what is left for the owner. Scripts: `scripts/archive_ids.py` (the table), `scripts/archive_rules.py` (the rules), `scripts/test_archive_ids.py` (tests). Data: `data/archive_ids/`, `data/series/`, `data/archive_review/`, `data/archive_ids.json` (counts), `data/archive_map.json` (the hand map). Columns: [../data/README.md](../data/README.md#archive_ids-the-archives-ids-for-each-item).

Rebuild: `python3 -I chasidut/scripts/archive_ids.py`, then `npm run build:data` and `npm run verify` in `sites/`. Tests: `python3 -I chasidut/scripts/test_archive_ids.py`.

## Where it enters: the sites' data build, not unified

chasidut enters at `sites/packages/data` (pipeline d1-15), the way gurari, baras, mgourarie and zichronos.app do. Every fact the sites show about an item is computed here in `chasidut/data/` and only carried through by the data build.

- It is the established pattern for every source that is not otzer or HM. unified's stages (ids, pairing, classes, series, placements) all assume an otzer or HM row, and `unified/scripts/ids.py` is frozen with a two-way rid split (HM below 1e6, otzer 1e6 + media id); a third source there means changing every stage.
- Cross-site duplicates still merge, by the same mechanism as gurari's crosswalk: an item that is an otzer or HM recording at tier A joins that recording's cluster (kind `chasidut_match`), and the archive recording stays canonical.
- unified's vocabulary and rules are used, read-only: the subjects (every sid is checked against `unified/data/subjects`), the title classifier (`subjects.extract_title`), the date tooling (`dates.late_dates`, `to_gregorian`, the calendar), the speakers. One vocabulary change was made: `unified/data/vocab/topics.json` gained `topic:tehillim` and `topic:halacha` (below).

## The fields

| Field | Source | Method values (counts of 12,104) |
|---|---|---|
| speaker | items `unified_speaker_id` (name in the text, else the site's teacher list) | items `speaker_method`; 11,339 have a speaker, 765 none |
| subjects (rebbe, work, section, parsha, cal, year, genre, topics, persons, piece) | the site's category and subcategory through `data/archive_map.json`, then rules | `subject_methods` per sid; per item `subject_method`: `subcategory_map` 4,175, `subcategory_rule` 5,650, `category_map` 1,615, `title_classifier` 144, none 520 |
| series | the site's subcategory per speaker, else its category per speaker | `series_method` `site_category_subcategory` / `site_category`; 1,710 series, 12,066 rows in one, largest 190 |
| part order | `series_pos` = upload order in the series; `part_no` = the last "חלק n" of the title | `title_chelek` on 6,737 rows |
| class date | the description's Gregorian date, else a Hebrew date or year after 5752 in title or description | `desc_gregorian_weekday` 5,123, `desc_gregorian` 229, `title_hebrew_year` 2,175, `desc_hebrew_year` 616, `desc_hebrew_date` 428, `title_hebrew_date` 73, `title_bare_year` 171, `desc_bare_year` 161, none 3,128; every row has `date_ceiling` = the upload day (`site_added`) |
| spoken language | a language word in the text, else the archive copy's language, else the speaker's | `text_language_word` 1,859, `archive_match` 796, `speaker_majority` 6,792 (≥ 20 rows, ≥ 90% one language), none 2,657 |
| audio | `data/r2/` `public_url` of an `ok` copy, and nothing else | `r2_upload`; 480 ok, 11,616 pending (no URL yet), 8 lost |
| same as | `data/overlap_items/` | tier A `size_otzer_A` 805 (466 h), `audio_hm` 357 (305 h); tier B `size_otzer_B` 131, `audio_hm_unclear` 12, `duration_run` 6 |
| quality | duration and title | `stub` 266 (under 2 minutes), `deleted` 37 (title נמחק), `no_audio` 8 |

### Subjects

The site files every item under a category and most under a subcategory; these are the most reliable subject source, so they come first.

1. **Categories** (29, all hand-mapped in `archive_map.json` `categories`): a category names its sids (`work:torah_or`), the work whose numbered sections its subcategories name (`work`), that its subcategories are parshiyos (`parsha_facet`), or that they are the Rebbe's maamarim (`piece_owner`).
2. **Subcategories** (697): 212 are hand-mapped by id (`subcategory_map`: Kuntres Acharon chapters, halacha subjects, farbrengen days, siddur maamarim, Torah Or and Likkutei Torah holidays and others). 327 more are read by rule (`subcategory_rule`, `archive_rules.subcategory_sids`): in a category with a work, a numbered section ("פרק ג" → `sec:tanya/likkutei_amarim:3`), then a parsha, then a section label of that work; else a parsha, a day, holiday, month, work or year by unified's label classifier, or a date. A Hebrew year is read even without quote marks, as this site writes them (`bare_year`: "תשכו" → 5726; only the canonical spelling ת + 2–3 letters, 5500–5799; not the end of "כי תשא"; the last year of the name wins). 158 map to nothing (149 of them Tehillim chapters, which get `topic:tehillim` from the category).
3. **Title classifier** (`title_classifier`): unified's `extract_title` fills only a facet the taxonomy left empty, and a section only of the item's own work ("חלק" in this site's titles is the class's part, never a volume; years after 5752 are the class's, not the text's). When the title names a different work than the site's category, the row goes to review (`title_work_differs`, 24).
4. **Ancestors** (`subject_parent`): a piece's nearest section, and the works and Rebbe above a piece or section, as unified fills them. A section's parent section is not added (unified tags the most specific section; the pages count a parent through its children).
5. **From the work** (`work_parent`, `work_rebbe`, `work_genre`): unified `works.json`'s parent, author and genre.

Right: "תורה אור / ויחי" → `sec:torah_or:vayechi` + `parsha:vayechi`; "מאמרי הרבי / באתי לגני תשלט" → `piece:rebbe:5739:באתי_לגני` + `year:5739`; "קונטרס אחרון / ד"ה להבין פרטי הלכות" → `sec:tanya/kuntres_acharon:5` + its piece. Wrong or missing: 520 items have no subject (466 of them in the site's מיוחדים, "specials": farbrengens and events whose names the rules cannot place); a truncated subcategory name (the site cuts long names) loses its last word.

**Two topics added to unified** (`unified/data/vocab/topics.json`, seed `chasidut`): `topic:tehillim` (966 rows here) and `topic:halacha` (1,566). Before, the archive had them as free-text tags (`tag:תהילים`, `tag:הלכות`, 11 and 13 HM rows); tag pages have no per-speaker slices, so the two lists ran to 5 and 8 pages. As topics they split by speaker. unified's rebuild moved those 24 HM rows from the tags to the topics and changed nothing else. Tehillim chapters and Shulchan Aruch simanim are still not subjects (`archive_map.json` `gaps`).

### Dates

`added` is the upload day: an upper bound of the class date (`date_ceiling`, `site_added`), never the date itself. A Gregorian date in the description ("Thursday 05 30 2019", "2013 07 08 wednesday") is read in both day/month orders and kept when it falls at most 60 days before the upload; with a weekday word it must also fall on that weekday (`desc_gregorian_weekday`), without one exactly one reading may remain (`desc_gregorian`). The Hebrew day comes from unified's calendar (`recorded_cal`). Else a Hebrew date or year from `dates.late_dates` (title, then description), checked against the upload day; else a bare year that is the text's last word. Only years after 5752 count: an earlier year is the text's (a maamar's), not the class's. Ambiguous readings (both orders inside the window, no weekday) are left empty.

### Clusters and duplicates

Tier A (`size_otzer_A`: the site's mp3 plus otzer's ~4.3 KB tag in a tight band, 90% right on an audio sample; `audio_hm`: confirmed by the full HM audio pass) joins the archive recording's cluster: 1,162 items, 1,102 in new `chasidut_match` clusters and 60 in existing ones. Those rows are not canonical: they play from the archive's copy and are not counted twice. Tier B (`size_otzer_B`, 60% right on the sample; `duration_run`; `audio_hm_unclear`) is recorded in `same_as_*` and in review (`probable_same`, 149) but not clustered: about 40% of them are different recordings.

Stubs (under 2 minutes) and deleted items are kept, flagged (`chasidut_stub`, `chasidut_deleted`), and counted nowhere, like a copy (index `dup`). The 8 items whose audio is lost are left out of the sites.

### Audio and links

`play` is the R2 copy's URL as `data/r2/` records it (`public_url` of an `ok` row), the only URL source: the bucket's keys are a staging layout that will move to readable folders, and a rebuild picks up the new URL. Until an item's copy is `ok` it has no `play` of its own (a tier-A item plays from its otzer or HM sibling) and links to its page. The source link is the item page on video.chasidut.net, which serves plain http only (verify allows http for this source alone). An item the site has removed (items `status` `removed`, after a resync) keeps its row and R2 audio but loses its link; `chasidut.status` says `removed` and the row has the flag `chasidut_removed`.

## Counts in the sites' data build

12,096 rows (12,104 less the 8 lost); 10,631 counted (canonical and not a stub or deleted), 6,934 h; 1,162 clustered with an archive recording; 1,710 series. Canonical recordings in the build went from 33,177 to 44,111 (headline count now 43,379, 24,350 h). R' Chaim Shalom Deitsch: 966.9 → 4,467.9 h (1,555 → 8,089 recordings); other speaker changes and the mini-site questions they raise: [../../sites/docs/minisites/speaker-review.md](../../sites/docs/minisites/speaker-review.md).

## Review queue (`data/archive_review/`)

| kind | rows | what to do |
|---|---|---|
| `no_subject` | 520 | name a subject for the subcategory in `archive_map.json` (most are מיוחדים) |
| `speaker_list_differs` | 350 | the text names a different speaker than the site's teacher list; the text won |
| `quality_stub`, `quality_deleted`, `quality_no_audio` | 266, 37, 8 | kept and uncounted; confirm or drop |
| `probable_same` | 149 | tier-B overlap: listen and promote to tier A or clear |
| `hemshech_unplaced` | 95 | a maamar of a hemshech not placed on the hemshech's maamar list (unified places only HM and otzer rows) |
| `speaker_several` | 51 | the text names more than one speaker |
| `title_work_differs` | 24 | the title names another work than the site's category |

Gaps in the vocabulary (`archive_map.json` `gaps`): Tehillim chapters, Shulchan Aruch and halacha simanim, Maharal, Shaar HaEmunah and maamarim of works the vocabulary does not have.
