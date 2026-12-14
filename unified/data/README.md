# data/

Everything here is written by `scripts/build.py` from `../otzer/data` and `../chassidus/data`, except the hand-edited inputs: `overrides/`, `vocab/`, and `mappings/label_map/` (written only by `scripts/label_queue.py import`).

## Layout

```
data/speakers/              one row per unified speaker, key speaker_id
data/subjects/              one row per subject concept, key key (hash of sid)
data/subject_sources/       one row per source label (otzer term, HM category, HM topic), key key
data/series/                one row per series, key ser_id
data/series_links/          otzer series <-> HM series, key key (hash)
data/recordings/            one row per recording on either site, key rid
data/matches/               one row per otzer audio file with a candidate, key rid
data/class_matches/         one row per otzer class aligned to an HM category, key uid
data/clusters/              one row per duplicate cluster, key cluster_id
data/flags/                 one row per flag, key key (hash)
data/review/                one row per review question, key key (hash)
data/transcript_priority/   one row per recording with a reason, key rid
data/hemshech_maamarim/     one row per recording of a hemshech: the maamar it studies, key rid (pipeline d1-6)
data/pieces/                one row per maamar (piece) a recording carries, across both sites, key key (pipeline d1-6)
data/ext_maamarim/          one row per entry of an external maamar list (chabad.org, chabadlibrary, hebrewbooks), key key (pipeline d1-7)
data/recording_facts/       per-recording facts with their methods (part order, filled facets, class kind, occasion, lesson side, dead audio), key rid (data gaps)
data/tanya_yomi/            one row per Tanya Yomi portion (cycle, day): the Tanya chapters it covers and its daily recordings, key tyid (pipeline d1-10)
data/placements/            one row per recording with a class, series place or course: its primary class, place in its series, course, key rid (pipeline d1-12)
data/courses/               one row per course (one speaker's recordings of one thing taught), key key (pipeline d1-12)
data/mappings/label_map/    LLM label mapping (label_queue.py import only), key key (hash)
data/vocab/                 works.json parshiyos.json calendar.json rebbes.json genres.json topics.json persons.json hemshechim.json work_relations.json class_series.json (hand-editable); tanya_yomi.json (exported from hebcal by scripts/export_tanya_yomi.mjs, not hand-edited)
data/overrides/             speakers.json attributions.json subjects.json matches.json clusters.json language.json
data/otzer_term_tree.json   the recovered otzer term hierarchy
data/summary.json           the counts the docs quote, recomputed by every build
```

Every dataset folder is JSONL shards plus a `manifest.json`, in the same format as `../otzer/data/` (see [../../otzer/data/README.md](../../otzer/data/README.md#manifestjson)): one record per line, UTF-8 without BOM, every record has every key in the manifest's `fields` order, missing values are `null`, rows sorted by the integer key, 200 per shard, `ids-<min>-<max>.jsonl`. No shard is over 256 KB, no line over 2,000 characters, no small JSON file over 40 KB.

## IDs

Every dataset has an integer key (shards need one); string ids are extra columns. HM = chassidus.com. The rules are code in `scripts/ids.py`, which asserts every range.

| Entity | Integer key | Rule |
|---|---|---|
| Recording | `rid` | HM item id as is (< 1,000,000); otzer media id + 1,000,000 |
| Class / unit | `uid` | HM category id as is; otzer `shiur_id` + 1,000,000 |
| Speaker | `speaker_id` | Smallest HM author id in the merged set (< 1,000); otzer-only speaker: otzer term id + 1,000 |
| Subject concept | `key` | `int(sha1(sid)[:10], 16)`, no collision allowed; `sid` is the real id |
| Subject source | `key` | otzer term id + 1,000,000; HM category id as is; HM topic id + 2,000,000 |
| Series | `ser_id` | HM series category id; otzer group: 1,000,000 + smallest `shiur_id` in the group |
| Duplicate cluster | `cluster_id` | Smallest `rid` in the cluster |
| Review item, flag, label, series link | `key` | The same 40-bit sha1 rule over a canonical string `kind|ref1,ref2,...` |

`sid` forms: `rebbe:rashab`, `work:tanya`, `work:tanya/likkutei_amarim`, `sec:tanya/likkutei_amarim:27`, `sec:likkutei_sichos:v4`, `sec:derech_mitzvosecha:<slug>`, `parsha:noach`, `chumash:shemos`, `cal:09-19` (month-day, Tishrei = 01), `cal:shabbos_shuva`, `year:5738`, `topic:teshuva`, `tag:<normalized label>`, `genre:maamar`, `piece:<work-or-rebbe>:<year or 0>:<first three normalized dibur words joined by _>`.

Every row carries its source ids where they apply, `null` when absent: `otzer_media_id`, `otzer_shiur_id`, `otzer_term_id`, `hm_item_id`, `hm_category_id`, `hm_author_ids`, `hm_topic_id`.

Common confidence columns: `method`, `score` (number or `null`), `tier` (`A` auto-accepted, `B` needs review, `C` weak and not applied, `X` rejected), `decided_by` (`rule` or `override`).

## Datasets (planned columns)

### speakers/ (key `speaker_id`)
`speaker_id, name_he, name_en, otzer_term_ids, hm_author_ids, method, tier, evidence, otzer_classes, otzer_hm_courtesy_classes, hm_items, is_person`

### subjects/ (key `key`) *(pending)*
`key, sid, facet, label_he, label_en, label_method, parent_sid, n, level, ord, ord_method, label_year, cal_kind, aliases, otzer_sources, hm_sources, otzer_recordings, hm_recordings, short_he, short_en, short_method`

- **Team 5 columns** (2026-12-14, `scripts/sections.py` `finish_subjects`; [docs/sections.md](../docs/sections.md)):
  - `label_method`: where `label_he` / `label_en` come from. Sections: `number` (formatted from `n` and the work's `section_word`: `פרק ד` / `Chapter 4`, `סימן ה` / `Siman 5`; the old label kept in `aliases`; **[V]** 1,190), `volume` (`לקוטי שיחות חלק ט"ז` / `Likkutei Sichos, Vol. 16`; 39), `vocab` (a vocabulary or a works.json hand table: `section_labels`, `volume_labels`, the hemshech list, front matter; 101), `parsha` (a Torah Or / Likkutei Torah section named after a parsha or chumash; 65), `source` (the commonest source label, as before; 280). Pieces: `sicha`, `vocab`, `votes`, `title`, `sid`, `source` (as pieces/ `label_method`). Other facets: `vocab`, `source` or `sid` (no label anywhere: from the sid).
  - `level` (sections only, else null): `volume`, `rebbe`, `year`, `book`, `parsha`, `hilchos`, `maamar`, `front_matter`, `named`, or a numbered section's works.json `section_level` (default `chapter`; `siman`, `os`, `seif`, `maamar`). **[V]** 1,675 of 1,675 sections.
  - `ord`, `ord_method`: the row's place among the rows with the same `parent_sid`, from 1, and its sort key: `front_matter` (works.json `front_matter`, first), `number` (a section's or volume's n, a year), `vocab` (vocabulary order; Torah Or / Likkutei Torah sections in parsha order), `occasion` (pieces: the day of the year their recordings' parsha or date falls on, ties by `ext_ord`), `ext_ord`, `label` (normalized label). Sections before pieces under one parent. Every row has one. A site orders siblings by `ord`.
  - `n` is now also a volume's number (`sec:likkutei_sichos:v16` → 16); `level` tells a volume from a chapter. `short_method` gains `volume` (`חלק ט"ז` / `Vol. 16`).
  - A named day with one month in `vocab/calendar.json` (`month`) hangs under that month (`cal:<MM>`).

- `label_year` (pieces): whether `label_he` already spells the piece's year (the year in its sid), so a site that shows a year beside the label knows it would repeat it. `true` when the label's first Hebrew year (`norm.find_year`: any letter order, as in `תשד"מ`, `תנש"א`; an `ה'` prefix) is that year, or when the year's letters appear in the label once quotes and niqqud are dropped (`בלילה ההוא התש`); `false` otherwise; `null` on other facets and on pieces with year 0 (`subjects.py` `label_year`). This is the one parse of the label it rests on; it replaced a site-side substring test that missed reordered spellings. **[V]** 840 pieces with a year: 448 `true`, 392 `false`; the site test said `true` for 442 (it missed 6 reordered spellings such as `תשח"י`, `תנש"א`, `תשד"מ`, `תער"ב`).
- `n`: a numbered section's number (chapter, siman, shaar), else null. The classifier builds a numbered section's sid from the number it parsed out of the source label (`section_of`: `פרק כ"ז` → `sec:tanya/likkutei_amarim:27`), so `n` is that sid's tail; volumes (`…:v4`) and named sections are null. **[V]** 1,221 sections. Sites read `n` to show a chapter grid, never the label or the sid. Where the label disagrees (`sec:kuntres_haavoda:4` is labelled `פרק א - פרק ז`), `n` follows the sid. Since d1-7 a work with `section_words` in `vocab/works.json` (Kuntres uMaayan `מאמר`, Kuntres Etz HaChaim `אות`) gets numbered sections from a recording's title too (`text_fields.numbered_division`: the word, then a number or Hebrew numeral; `sec:kuntres_umaayan:12`, label null, `n` 12; owner decision 5 in [docs/maamarim.md](../docs/maamarim.md)).
- `short_he`, `short_en`, `short_method`: a short label, for a place whose context already names what the full label repeats (a list of a work's volumes, the column of the Rambam's fourteen books). `short_method` says where it comes from: `vocab`, curated in `vocab/works.json` (`short_he` / `short_en` of a work; **[V]** the 14 Rambam books, `ספר מדע` → `מדע`, `Sefer HaMadda` → `Madda`); `work_prefix`, a section label that starts with its nearest work's label and ` - ` loses that prefix (`scripts/text_fields.py` `strip_work`; **[V]** 4, the volumes of Sefer HaMaamarim Melukat: `ספר המאמרים מלוקט - חלק א - תשרי-חשון` → `חלק א - תשרי-חשון`; their English labels have no such prefix, so `short_en` is null). `year_section` (pipeline d1-8): the Sefer HaMaamarim sections of [docs/maamarim.md](../docs/maamarim.md) "Sefer HaMaamarim by year": a year section's short label is its year (`תרנ"ט` / `5659`, from the sid's year, formatted, not parsed), a Rebbe section's the Rebbe's label (**[V]** 63). All three null otherwise: show the label. A site never strips a label itself.
- `cal_kind`: what a `cal:` subject is, from `vocab/calendar.json`, not from its label (`subjects.py` `cal_kind`): `month` (`cal:03`), `date` (`cal:03-05`, a date the vocabulary does not name, labelled with the date: `5 Kislev`, `ה כסלו`), `named_date` (a date the vocabulary names in `days` with a `date`, labelled with that name: `cal:03-25` Chanuka, `cal:06-14` Purim; `cal:03-19` is labelled `19 Kislev` and is a `date`), `named` (a named day with no fixed date: `cal:shabbos_shuva`); null on other facets. Sites read it to tell a day with a name of its own from a plain date (they had tested the label for a leading digit). **[V]** 13 `month`, 366 `date`, 20 `named_date`, 16 `named`; on every dated subject it agrees with the old label test (a `date` label starts with a digit, a `named_date` label never does).

### subject_sources/ (key `key`) *(pending)*
`key, src, src_kind, src_id, label, parent_src_id, seg_type, sids, path_sids, method, tier, label_key, label_script, label_no`

- `seg_type` `title` (pipeline d1-6): a leaf HM category named by its content that is not a maamar (a niggun album, a story, a sicha excerpt, a speaker's `Series #2`, a run of `פרק`s), so it mints no piece; `piece` is a leaf that does. `scripts/pieces.py` `not_a_piece`; **[V]** 2,427 `title`, 2,447 `piece`; the reasons are counted in `summary.json` `pieces_not_minted_*`.
- `label_script` (HM categories; null for other sources): `hebr` when the label has a Hebrew letter, else `latn` when it has a Latin one, else null (`scripts/text_fields.py` `label_script`). It is the script of the title, not the category's library (`lang` of `../chassidus/data` categories): **[V]** of 14,567 categories 12,641 `hebr`, 1,920 `latn`, 6 null; 17 niggun albums of the Yiddish library have English titles (Zalman Goldstein's albums, `Yossi Cohen Kapelle`). A site that pairs a title with a name in the same language reads this.
- `label_no` (HM categories): the number a label starts with, `9 - Making Chassidim` → 9 (`text_fields.label_no`, `^\s*(\d+)\s*-`). HM serves no order for sibling categories (the catalog has no position for a category, only for an item in a category: `category_positions`), and some publishers number them in the title instead. **[V]** 42 categories, all story shelves (Wineberg's `1 - The Despondent Tailor` … `39 - Forced to Become Revealed`). null otherwise.

### recordings/ (key `rid`)
`rid, src, otzer_media_id, otzer_shiur_id, hm_item_id, hm_category_ids, title, speaker_id, speaker_method, lang, spoken_lang, duration_s, part_no, rebbe, work, section, parsha, cal, year, genre, topics, persons, cal_role, piece_sid, piece_method, piece_raw_sid, series_id, cluster_id, xmatch_tier, flags, title_stem, title_part, title_part_method, mitzvos, mitzvos_method, audio_kind, audio_kind_method, study_mode, study_mode_method, section_method, tanya_cycle, hm_event, tanya_portion, tanya_portion_method`

One row per otzer audio attachment (8,971) and per HM item with an `audio_url` (26,178).
- `lang` is the **site's label**: otzer `lang` (לשון הקודש / אידיש / English), HM library (`en` / `yi`). It is not the spoken language.
- `spoken_lang` is where the **spoken language** lives (a column added to the SPEC list). It is `null` until a decision in `overrides/language.json` sets it: key `rid:<rid>` (one recording) or `ser:<ser_id>` (every recording of a series), decision a language code such as `"yi"`; a `rid` decision wins over a series decision. The `language` and `language_series` review rows (every `lang_conflict` flag, and the לשון הקודש series of every speaker with one) ask for these decisions.
- `rebbe … topics` are lists of sids (an otzer file carries its class's facets); `cal_role` maps each `cal` sid to `occasion`, `delivered` or `both`.
- `persons`: the people the recording is about (the subjects `person` facet, sids), not its speaker; `null` while the subjects stage does not provide that facet.
- `piece_sid`, `piece_method`, `piece_raw_sid` (pipeline d1-6, `scripts/pieces.py`; [docs/maamarim.md](../docs/maamarim.md)): the maamar the recording studies. `piece_raw_sid` is the sid its own evidence names (its folder's label, its title's ד"ה, the hemshech list); `piece_sid` is that sid made canonical across both sites (a `pieces/` `sid`; the raw sid is then one of that row's `alias_sids` or the sid itself). `piece_method`, first match wins: HM `hemshech` (a Samach-Vav or Ayin-Beis recording placed from its own title, `hemshech_maamarim/` method `opening`, `opening_other_year` or `title`; **[V]** 809), `hm_title` (its folder holds several maamarim and its title opens with one the folder label does not; **[V]** 124), `hm_label` (the folder label's piece; **[V]** 2,559), `folder_ambiguous` (piece null: a folder of several maamarim and a title that names none; 0 today), `title` (no piece folder, a ד"ה in the title; **[V]** 128); otzer `hemshech` (as for HM; **[V]** 664), `dibur_year` (HM has exactly one piece with the same owner, year and opening words; **[V]** 2,070), `dibur_only` (same words only, or several HM pieces; **[V]** 1,287), `none` (a piece from the title that matched nothing on HM; **[V]** 769). All three null on a recording with no piece evidence. **[V]** 8,410 recordings carry a piece (10,598 before d1-6, when folder labels of niggun albums, story shelves and sicha excerpts were pieces too).
- `piece_method` since d1-7 (`scripts/ext_sources.py`, [docs/external-sources.md](../docs/external-sources.md)): a recording an external list places, or whose otzer `none`/`dibur_only` piece one places, takes the list's method: `chabadorg_title_year` (**[V]** 300), `chabadorg_toc_parsha` (356), `chabadorg_translit_year` (an English title by transliteration; 431), `cl_opening_year` (77), `cl_heading` (2), `toc_number` (35), `hb_opening` (0). HM `hm_lehavin` (8): a `להבין` in a piece folder is its own piece (owner decision 2). otzer `dibur_only` is now 887, `none` 524, HM `hm_title` 116. **[V]** 8,966 recordings carry a piece.
- `study_mode`, `study_mode_method` (d1-7): `girsa` or `iyun` when the title says לגירסא / לעיונא (method `title`) or else the raw piece sid does (`piece_raw_sid`); null otherwise (`text_fields.study_mode`). The two classes share one piece (owner decision 3). **[V]** 80 `girsa`, 73 `iyun`, all `title`.
- `section_method` (pipeline d1-8): `{section sid: method}` for a section in `section` that the subjects facets did not give, else null. Today only the Sefer HaMaamarim year section (`sec:sefer_hamaamarim:<rebbe>:<year>`, [docs/maamarim.md](../docs/maamarim.md) "Sefer HaMaamarim by year", `pieces.py` `year_sections`): `piece` (the recording's piece hangs under that year; **[V]** 1,818) or `work_year` (no piece, or a piece with no work; tagged `work:sefer_hamaamarim`, no other maamar work, one year; **[V]** 45).
- `section_method`, team 5 methods (2026-12-14, `scripts/sections.py`; [docs/sections.md](../docs/sections.md)), now also for a section the facets gave that a title rule kept or narrowed: `title_narrow` (a range folder whose title names part of it keeps that part; **[V]** 63), `title` (a division word or named part in the title; 116), `ls_sicha` (the Likkutei Sichos volume the title names; 93), `hemshech` (the Samach-Vav / Ayin-Beis maamar section of the recording's hemshech maamar; 1,508), `piece_vocab` (a Kuntres Acharon siman from the piece's opening words, works.json `piece_sections`; 14), `piece_peer` (the one section every other recording of its piece carries; 1). **[V]** 17,782 recordings carry a section (16,059 before).
- `piece_method` `ls_sicha` (team 5, `scripts/sichos.py`): a Likkutei Sichos sicha, `piece:likkutei_sichos:0:v<volume>_<occasion>[_<number>]`, from the facets, title and folder labels (**[V]** HM 282, otzer 245). The flags `from_title:work` (131) and `from_title:parsha` (158) mark a work or parsha read from a Likkutei Sichos title.
- `xmatch_tier`: otzer, its match tier; HM, the best tier of any otzer file matched to it.
- `flags`: flag codes from `flags/`, plus `from_title:<facet>` when a facet was filled from the title.
- `tanya_cycle` and `hm_event` are read from the titles of the item's HM categories, because HM gives these facts in no other field. The rules are `scripts/hm_category_facts.py` (self-tests: `python3 -I scripts/hm_category_facts.py`); each value says its method and the category it came from. They use the item's full category list (`hm_category_ids` here can be cut short to keep the line under the cap; no row's result changes). They were the mini-sites' page-build code (`sites/minisites/build/derive.ts` `deriveCycle`, `catLabel`, farbrengen `labelRest`) and give the same answer on all 36,017 rows of the site build.
  - `tanya_cycle` (rows tagged `work:tanya/daily`): `{"cycle": "regular"|"leap", "method": "hm_category_title", "hm_category_id": n}`. HM files the yearly daily Tanya twice, under `שנה פשוטה` / `Regular Year` and `שנה מעוברת` / `Leap Year` categories. The first category path (in the item's order) with a title matching `מעוברת|leap` (case-insensitive) gives `leap`, else one matching `פשוטה|regular` gives `regular`; a leap title wins on one path. null on every other row. **[V]** 714 `regular`, 773 `leap` (summary `tanya_cycle_*`).
  - `hm_event` (HM rows with a category): `{"label", "label_method", "name", "hm_category_id"}`. `label` is the category name the farbrengen pages show for an event: the leaf of the row's path through `התוועדות חסידים` (else its first path), and `label_method` says how it was put together: `leaf` (the leaf title), `month_parent` (the leaf is a month name and its parent is not `נושאים`: `<parent> · <leaf>`), `parent_tail` (the parent title has ` - `: `<leaf> · <what follows the first ' - '>`, unless the leaf already contains it). `name` is what `label` says beyond its date and year, always a parse: the Hebrew year (`ה'תש"פ`, `תשפ"ב`) and then the Hebrew label of each of the row's `cal` subjects (longest first; geresh and gershayim optional) are cut out; null when two letters or fewer are left. `מוצ״ש פרשת ויקהל ה׳תשנ״ז` → `מוצ"ש פרשת ויקהל`; `י׳ שבט ה׳תש״פ` on a 10 Shvat row → null. The name can keep a date the row is not tagged with, and can lose a word that spells a tagged date. **[V]** 22,831 `leaf`, 594 `month_parent`, 2,752 `parent_tail`; 19,670 rows have a `name` (summary `hm_event_*`). otzer rows: null.
- `tanya_portion`, `tanya_portion_method` (pipeline d1-10, `scripts/tanya_yomi.py`, [docs/tanya-yomi.md](../docs/tanya-yomi.md)): on daily-Tanya rows (`work:tanya/daily`), the Tanya chapters the day's portion covers: `{"tyid": 2108, "chapters": [{"sid": "sec:tanya/likkutei_amarim:36", "unit": "LA 36", "part": "start"}]}`. Looked up in the Tanya Yomi schedule (`vocab/tanya_yomi.json`, from hebcal) by (`tanya_cycle.cycle`, the row's `cal` day sids), never from the title; method `tanya_yomi_schedule`. `tyid` is the row's `tanya_yomi/` portion. `chapters` is in book order, one or two units; `part` is `whole` (the portion is the whole unit), `start` (from the unit's start, ending inside it), `end` (from inside it to its end) or `middle`: anything but `whole` means the row is a part of that chapter, so the chapter's own classes are a superset of it. `sid` is null for the Approbation (no subject), `unit` names it. The chapters are deliberately not added to `section` (a portion is not a class on the chapter). **[V]** 1,487 of 1,487 daily rows, 0 unresolved; 10 span two units; 7 are filed under two days (29-30 Cheshvan/Kislev); 6 touch the Approbation; title agreement 148 of 149 (summary `tanya_portion_*`). null on every other row.
- `title_stem`, `title_part`, `title_part_method`: a title that ends in a part marker, split into the title without it and the number (`scripts/text_fields.py` `title_part`). `hash`: `… #N` / `… - #N` (**[V]** 6,967: 6,954 HM, 13 otzer; on HM it is the same number as `part_no` on all but 5); `part_word`: `… - Part N` (**[V]** 122, all HM, `Making Chassidim - Part 9`, `16 - The Rebbetzin Devorah Leah - Part 2`, where `part_no` is the leading 16). `chelek` (pipeline d1-12): an otzer title ending in `חלק` and a number (`תניא פרק ז' – חלק א'`; `text_fields.title_part_chelek`), read only on otzer rows with no other marker, never when the stem ends in `שיחות` (a Likkutei Sichos volume) (**[V]** 7,513; team 3's parser `rec_facts.OZ_CHELEK`, read by `units.title_part_chelek`); it is how single-part otzer shiurim are joined into `chelek_run` classes ([docs/classes-courses.md](../docs/classes-courses.md)). Recordings with the same unit (HM category) and `title_stem` are the parts of one story or class. All null otherwise.
- `mitzvos`, `mitzvos_method`: Sefer HaMitzvos recordings (`work:sefer_hamitzvos`) only: the mitzvos a title names, `{"p": [159, 160], "n": [323, 324]}` from `P159, N323, P160, N324` (`text_fields.mitzvos`: `P`/`N` and 1–3 digits, positive 1–248, negative 1–365, first-seen order, no repeats), method `title`. No subject exists per mitzvah; the titles are the only source. **[V]** 333 of 339; the other 6 name no mitzvah (`Nusach Birchas Hamazon`, `Rambam's Introduction`, `The Principles - Part 1`…`3`, `Nusach Berachos, Berachos, 36`). null otherwise.
- `audio_kind`, `audio_kind_method`: `talk` on a niggun (`genre:niggun`) that is a spoken talk, not a song, by its title (`text_fields.is_talk`: `מקורות`, `speech`, `speach`), method `title`. **[V]** 16: Heichal Negina's ten `מקורות …` lectures and Nichoach Vol 10's six `N - SPEACH` clips. Only niggunim are tested (`מקורות` in a maamar title means something else). null otherwise.

- **Corrected by `scripts/rec_facts.py`** (data gaps 3, 9, 17; methods in `recording_facts/` below, rules and counts in [docs/recording-facts.md](../docs/recording-facts.md)): `part_no` (otzer: the `חלק <n>` of the title when every part of the class has a distinct one, else the parts-list position; HM: a title range such as `Chapters 1-25` and a Likkutei Sichos volume `חלק כ` are no longer parts); `title` (bidi controls removed, `title_*` reparsed); `rebbe` (one Rebbe where two were listed and the piece's owner is one of them); `work`, `section`, `parsha`, `genre` (sids added from the section's parent, the piece, the piece's other rows, the duplicate cluster, the work's genre, otzer's subject, a `פרשת X` title).

### recording_facts/ (key `rid`) (data gaps 3, 9, 13, 15, 16, 17)
`rid, part_no_method, class_ord, title_method, source_title, facet_fill_method, rebbe_method, source_rebbe, class_kind, class_kind_method, occasion, lesson, audio_status, audio_status_method`

One row per recording with at least one non-null fact (**[V]** 24,085), emitted by the `recordings` stage from `scripts/rec_facts.py` (tests `python3 -I scripts/test_rec_facts.py`; rules, counts, right and wrong examples in [docs/recording-facts.md](../docs/recording-facts.md)). A separate dataset because `recordings/` is at its shard (256 KB) and manifest (40 KB) limits. Every value is derived, so each carries its method.
- `part_no_method`: how `recordings.part_no` was read. `otzer_title_chelek` (every audio part of the otzer class ends its title in a distinct `- חלק <n>`; otzer's own parts list is in the string order of the titles, ט"ו before י; **[V]** 1,349 classes, 62 reordered), `otzer_parts_list` (otherwise: the list position), `hm_title` (`#n`, `- n`, `Part n`, `חלק n`, a leading `n -`; not a trailing range, not a Likkutei Sichos volume). null when `part_no` is.
- `class_ord`: otzer, the recording's position in its class once the parts are in `part_no` order (the sites' `units[].ord`); null for HM and a class of one.
- `title_method`, `source_title`: `strip_bidi` (bidi control characters removed from `title`; **[V]** 24) or `strip_bidi_rlo_part` (also a part marker typed under a right-to-left override, `21#` → `#12`; 39); `source_title` is the title as the source has it (`text_fields.clean_title`).
- `facet_fill_method`: `{sid: method}` for each sid added to `work`, `section`, `parsha` or `genre`: `section_parent` (96), `piece_work` (266), `piece_rows` (the other rows of the piece all agree; 1,347), `cluster` (the rows of the duplicate cluster all agree; 232), `work_genre` (105), `oz_subject_ideas` (`genre:ideas` for an otzer `פרשה ומועדים` / `נושאים בחסידות` row with no work; 731), `title_parsha` (`פרשת X` in the title; 150).
- `rebbe_method`, `source_rebbe`: `piece_owner` (the row listed two Rebbeim and its piece is one's; `rebbe` is now that one; **[V]** 5), and the list before.
- `class_kind`, `class_kind_method`: `summary` (`סיכום`/`Summation`/`Summary` in the title, method `title`, 114; an HM event label segment `סיכום`, `hm_event_label`, 36), `supplement` (`השלמות`, `title`, 1), `course_part` (an otzer class of two or more parts or an HM `#n`/`Part n` title, `class_parts`, 14,135).
- `occasion`: farbrengens (`genre:farbrengen`): `{"label": "סוכות", "cal": "cal:01-15", "method": "cal"}`, the label of the row's one `cal` day (5,547), else `{"label": "מוצ״ש פרשת נח", "cal": null, "method": "hm_event_label"}`, the HM event label less its Hebrew year (160); never a month alone or a `month_parent` shelf (239 farbrengens have none). null on other rows.
- `lesson`: `{"key": "56006:l149", "no": 149, "side": "a", "method": "hm_file_lesson_side"}`: the two sides of one taped lesson, from the HM audio file name (`hm_file_lesson_side`, `hm_file_lead_side`, `hm_file_part_side`); set only when the key has exactly one side `a` and one `b` (**[V]** 378 rows: jacobson 330, 165 lessons).
- `audio_status`, `audio_status_method`: `dead` (HM answers 404 for the file and no member of its duplicate cluster plays; **[V]** 100) or `dead_has_copy` (1); method `hm_media_head`.

`vocab/work_relations.json` (hand-made, data gap 17) records how two works a recording carries together relate: `sefer_hamaamarim_melukat` is `same_maamarim` as `sefer_hamaamarim` (the Rebbe's series), so the 1,214 rows that carry both are right and no `Subject.parent` joins them. `rec_facts.py` checks its sids and counts the rows on each build.

### classes/ (key `uid`)
`uid, src, title, title_method, source_title, parts, class_method, speaker_id, lang, lang_method, work, work_method, piece_sid, primary_parts, run_no, runs, run_method`

One row per class (unit) of two or more recordings: 1,372 otzer classes (uid 1,000,000 + `shiur_id`, a shiur whose site parts list `part_ids` holds two or more recordings), 97 otzer `חלק` runs, and 4,577 HM categories that hold two or more recordings. Emitted by the `recordings` stage through `scripts/units.py` (pipeline d1-12; rules, counts and examples right and wrong in [docs/classes-courses.md](../docs/classes-courses.md)).
- `class_method`: `otzer_parts` (the shiur's parts list), `chelek_run` (single-recording otzer shiurim of one speaker and `lang` whose titles share a stem and end in `חלק <n>`, recordings `title_part_method` `chelek`, at least two numbers; uid 1,000,000 + the smallest shiur_id; **[V]** 97 classes, 478 recordings), `hm_category`.
- `speaker_id`: the members' most common speaker. `lang`, `work` with `lang_method` / `work_method`: `members_all` (every member carries the value; for `work`, the deepest work they share), `members_most` (more than half), null when neither. `piece_sid`: the piece more than half the members carry, else null. `primary_parts`: members for which this is the primary class (`placements.class_uid`).
- `run_no`, `runs`, `run_method`: when one speaker has two or more classes on one `piece_sid` (same source and `lang`; only classes that are the primary class of more than half their members), the run of the maamar this class is, of `runs`: by its series' `series_no` (`series_no`), otzer `מסלול אחרת` titles after the others (`title_marker`, `text_fields.run_marker`), else by uid (`uid_order`, the weakest: it also numbers an introduction and its maamar, or two years of one maamar the piece rule merged). **[V]** 222 classes. null otherwise.
- `title`: the class's name. The source title is the otzer `display_title` (else part 1's title) or the HM category title. Otzer names a class after its part 1 (`המשך תרס"ו ד"ה החודש - חלק א'`), so `scripts/class_titles.py` derives a title from the parts' titles, and `title_method` says how:
  - `parts_prefix`: what every part's title shares, less a trailing part word, when what it drops is a part marker alone. **[V]** 1,354.
  - `part1_marker`: the parts' titles disagree (`נ''א` against `נ"א`, or parts of different maamarim that share only the sefer), so only an explicit part-1 marker (`- חלק א'`, `#1`, `Part 1`) at the end of the title is dropped. **[V]** 15.
  - `chelek_stem` (d1-12): a `chelek_run`'s title is its parts' shared stem. **[V]** 97.
  - `speaker_parent` (d1-12): an HM category typed `speaker` (a teacher's name) is named by its parent category, and `source_title` keeps the name: 19166 `ר' זלמן גופין` → `סדר השתלשלות`. **[V]** 86.
  - `source`: the source title as is. **[V]** 4,580 (every HM class: no HM category title is its part 1's title).

  Both rules apply only when the source title is its first part's title (dash and geresh variants, `''` for `"`, and runs of spaces count as the same). No `title` ends in `חלק א'`.
- `source_title`: the source title when `title` differs from it, else null.
- `parts`: recordings in the class. Their order is the otzer `part_no` (as `rec_facts.py` corrected it), then the parts list (a `chelek_run`'s by its part numbers), or the HM category's `category_positions`, then `part_no`, then `rid`.

### series/ (key `ser_id`) and series_links/ (key `key`)
`ser_id, src, speaker_id, work, section_scope, label, hm_category_id, otzer_shiur_ids_count, units, recordings, hours, lang, path, series_no, series_note, name, name_method, start_section, end_section, sections_covered, span_recordings, span_method, series_ord, series_ord_method, series_method, series_pos_method`

HM series (627): a `Series #n` category, or a speaker-typed category with a work on its path and no numbered series below it, and since d1-12 classes and shelves (below). otzer series (215): classes grouped by (speaker, most specific work sid, `lang`), and since d1-12 by subject.
- `series_method` (pipeline d1-12, `series.py`, [docs/classes-courses.md](../docs/classes-courses.md)): how the members were gathered. `hm_series_label` (339, a `Series #n` category), `hm_speaker_work` (95, a teacher's category), `otzer_group` (194); `hm_class` (189): an HM class that is the primary class of at least 5 recordings of one person speaker in no series, with a work on its category path (not the Rambam: `vocab/class_series.json` `exclude_works`), ser_id = category id (Kuntres uMaayan 30612, Reb Leibel's curriculum classes, Leima Wilhelm's 30677); `hm_shelf` (4): a shelf listed by hand in `vocab/class_series.json` (29149) gives each speaker with 5 or more recordings there a series, ser_id 100,000,000 + category × 10,000 + speaker_id; `otzer_subject` (21): otzer classes with a speaker and no work, by speaker, subject terms and `lang`, at least 5 classes.
- `series_pos_method` (pipeline d1-12, `series_order.py` `member_order`): the order of `placements.series_pos`. `section_class_part` (414): first section in book order, then class, then part; `parsha_class_part` (262): parsha in book order first, when more than half the members carry a parsha and no more than half a numbered section; `class_part` (114): class, then part. Classes inside one place by hemshech maamar, then first rid; parts by `placements.class_ord`, else `part_no`.

`label` is for display only: an HM category path joined with ` / `, or `work | lang | N classes` for otzer. A consumer that needs a part of it reads the structured columns, never splits `label`:
- `lang`: the source's language label, as recordings `lang`: the HM category's own `lang` (its library, `en` / `yi`), or the otzer classes' `lang` (לשון הקודש / אידיש / אנגלית).
- `path` (HM; null for otzer): the category path, root first, as `{id, label, seg}`; `seg` is that category's `subject_sources.seg_type` (`structural`, `rebbe`, `work`, `section`, `piece`, `speaker`, `series`, …), so "the teacher's node" or "the series node" is a lookup by type, not by name.
- `series_no`, `series_note` (HM): the number, and any words after it, of the nearest `series`-typed category on the path: `Series # 9 - סיכום` → 9, `סיכום`. This is a parse of the category title (`series.py` `SERIES_NO`), because HM numbers its series only in the title; the classifier types a category `series` by the same pattern (subjects.py `SERIES_RE`). null when the path has none. **[V]** 339 HM series numbered, 13 with a note (`נלמד במיוחד להשיעורים בטלפון`, `סיכום`, `הדרן על הרמב"ם - תשל"ה`, …).
- `name`, `name_method`: the series' short display name, the one every site shows for it (search, filters, lists, page titles), and the rule that made it. No text is parsed: both rules join fields (`series.py` `series_name`, `otzer_series_name`).
  - `hm_path` (384 of the first 434; 50 are now `hm_path_work`, and the 189 class series use it too): the series' own category title, after its parent category's title when the parent is not `structural`. An HM series category is a `Series #n` or a teacher's name, neither of which names the series alone: `ויאמר גו' מחר חדש - תשמ"ה / Series #2`, `ר' יואל כהן / Series # 12`, `Kuntres uMayon / Reb Leibel Altein`. **[V]** equal, on all 434, to the last two parts of `label` that sites used to take.
  - `hm_path_work` (d1-12, 50): a `Series #n` category under a teacher's category is named by the nearest category above the teacher that is not structural, a teacher or a series, then its own title: 716 `תניא - לקוטי אמרים / Series #1` (it was `ר' חיים שלום דייטש / Series #1`; the teacher is `speaker_id`). `hm_shelf_speaker` (4): the shelf title and the speaker's name, `שיעורים מיוחדים / ר' אשר פרקש`. `otzer_subject_lang` (21): the shiurim's own otzer subject label and the language, `פרשה ומועדים (אידיש)`.
  - `otzer_work_lang` (194): the work's label (subjects `label_he`, else `label_en`) and the classes' `lang` in brackets, the two things the group is keyed on besides its speaker: `תניא (אידיש)`. It replaces the last two parts of the synthetic `label` (`לשון הקודש | 12 classes`), which did not name the series.
- `start_section`, `end_section`, `sections_covered`, `span_recordings`, `span_method` (pipeline d1-9, `scripts/series_order.py`, [docs/series-order.md](../docs/series-order.md)) say where the series starts and ends in its `work`. `start_section` and `end_section` are the first and last section sids of its span in book order (the sites' `Subject.ord` order: front matter, then numbered sections ascending). `sections_covered` is the number of distinct sections in the span. The span is derived from fields, and no text is parsed.
  - `members` (**[V]** 515): the sections of the work carried by the series' member recordings (`recordings.series_id`), keeping the most specific section per recording. `span_recordings` is the number of members that carry one.
  - `scope` (**[V]** 23): no member carries a section of the work, so the span is the work's sections in `section_scope`. `span_recordings` is null.
  - null (**[V]** 90): neither applies (series on a maamar, works without sections). All five columns are null.
  - Reb Yoel Kahn's Series #4 on Likkutei Amarim (703): `sec:tanya/likkutei_amarim:9` to `…:16`, 6 sections, `members`.
- `series_ord`, `series_ord_method` (pipeline d1-9): the series' rank among all series (842 since d1-12), from 1. Method `speaker_work_span`. Series are sorted by:
  1. speaker, most recordings in `recordings/` first, no speaker last;
  2. `work` in book order, no work last;
  3. `start_section` in book order, a series with no span first;
  4. `series_no`, unnumbered last;
  5. `recordings`, largest first;
  6. `ser_id`.

  The series of one speaker, and of one speaker and work, are contiguous. Sort by `series_ord` to list series in reading order. Teacher-archive folders are not unified series and have no rank ([docs/series-order.md](../docs/series-order.md)).

`key, otzer_ser_id, hm_ser_id, files_matched, share, method, tier`

For each otzer series, the HM series its tier-A files land in; `share` = those files / the series' tier-A files. Tier A at `share` ≥ 0.8 and at least 5 files, else B (126 links, 15 tier A; YK's Tanya series link to 717, 690, 664 and 651 as tier A).

### placements/ (key `rid`) (pipeline d1-12)
`rid, class_uid, class_ord, class_method, series_pos, series_ids, series_ids_method, course_id, course_method`

A recording's place in the structure, one row per recording with any of these set (31,711). A dataset of its own because the recordings shards are near the 256 KB cap; join on `rid`. Built by `scripts/units.py`, `series_order.py` and `courses.py`; [docs/classes-courses.md](../docs/classes-courses.md).
- `class_uid`, `class_ord`, `class_method`: the recording's primary class (`classes/` uid) and its 1-based place in it. On otzer `otzer_parts` rows `class_ord` equals `recording_facts.class_ord` (team 3's corrected part order; **[V]** all 7,058); this one also covers `chelek_run` and HM classes. `otzer_parts` / `chelek_run` (an otzer recording is in at most one), `hm_only` (the only HM class among its categories; **[V]** 13,722), `hm_primary` (the rule chose among several: a class under the recording's series, then the fewest recordings, then the category HM lists first, then lowest uid; **[V]** 7,882).
- `series_pos`: its place in its `series_id`, from 1, in the order its series' `series_pos_method` names. Null when no series.
- `series_ids`, `series_ids_method`: every series the recording belongs to: its own `series_id`, and on the canonical row of a tier-A cluster the series of the cluster's other members (`{"<ser_id>": "own" | "cluster"}`). **[V]** 2,243 rows gain a series by `cluster`, 497 of them have no own series (Gopin's Yiddish Samach-Vav 1007594: 101).
- `course_id`, `course_method`: its course (`courses/` key) and the rule that chose it (below); `cluster` on a non-canonical row, which takes its canonical member's course.

### courses/ (key `key`) (pipeline d1-12)
`key, course_key, speaker_id, course_method, name, work, recordings, hours, langs, series_ids, classes, missing_parts, missing_method, course_ord, course_ord_method`

One speaker's recordings of one thing taught, on both sites and in every language (3,847; 27,743 recordings). `scripts/courses.py`; the join reb-shlomo-kaplan's site made in its `lib.ts`, with one rule added. Of each canonical recording with a speaker and not `genre:ideas`, the first rule that applies (`course_method`): `class` (16: its series is an `hm_class` series whose recordings carry two or more pieces), `piece` (1,727: `piece_sid`), `section` (57: its series' scope is one section), `work_year` (163: its deepest work, when it has a `year` or its series has no scope), `series` (9), `unit` (1,517: its largest class of the same speaker), `stem` (358: `title_stem`). `course_key` is the rule's key (`piece:…`, `unit:30612`); `key` its hash with the speaker.
- `name`: the piece, section, work, series or class name the key points at. `classes`: class uids, at most 40. `series_ids`: the series of its recordings.
- `missing_parts`, `missing_method` (`part_numbers`): the numbers from 1 to the highest part number (`title_part`, else `part_no`) that no member carries; null when none (308 courses have some).
- `course_ord`, `course_ord_method` (`speaker_work_place`): rank of all courses: speaker (most recordings first), top work in book order, first parsha or section, hemshech maamar, year, first rid.
- **[V]** It gives Reb Shlomo Kaplan's 120 courses exactly; of Reb Leibel Altein's 11 hand-listed classes, 7 are one course each and 4 merge with their other-language or otzer copies by design.

### matches/ (key `rid` of the otzer file) and class_matches/ (key `uid`)
`rid, otzer_media_id, otzer_shiur_id, hm_item_id, hm_cluster_id, dd, perek_match, part_match, j, score, lead, in_class_majority, seq, hm_credit, tier, method, decided_by`

`uid, otzer_shiur_id, hm_category_id, parts, aligned, coverage, part_offset, accepted, tier`

`method` of a match: `score` (best candidate), `seq` (class alignment, tier A), `hm_credit_only` (a credited tier-C file raised to B), `rejected_by_seq` (X: outside an accepted class's category), `multi_hit` (B: a tier-A match held because another otzer file that is not its duplicate claims the same HM recording; it does not join a `cross_site` cluster until a `match_multi_hit` review decision), `override`, `no_candidate`, `unmapped`, `no_duration`. `perek_match` compares chapter sets (`פרקים י"ב-י"ד` is {12, 13, 14}). Rules: `scripts/matches.py`, `scripts/class_matches.py`.

### clusters/ (key `cluster_id`)
`cluster_id, kind, scope, member_rids, canonical_rid, method, tier, authors_differ, langs_differ`

### flags/ (key `key`)
`key, rid, code, detail, suggested_speaker_id, tier`

### review/ (key `key`)
`key, kind, priority, refs, question, evidence, suggested, status, override_file, override_key`

One row per decision a person can make. To answer one, add `{"key": <override_key>, "decision": …, "by": …, "note": …}` to `override_file`; the next build marks the row `decided`. `suggested` is a JSON string of a ready decision, or `null`. `priority` 1 is first. Kinds: `speaker_ambiguous`, `speaker_hm_duplicate`, `speaker_no_match`, `speaker_strong_check` (speakers.json); `attribution` (attributions.json); `match_class`, `match_file`, `match_multi_hit` (matches.json); `cluster_near`, `cluster_near_weak`, `possible_mislabel` (clusters.json); `language`, `language_series` (language.json); `label_needs_review`, `unmapped_label` (subjects.json); `stale_override` (the override's own file). The counts per kind are in `summary.json` under `review`.

### transcript_priority/ (key `rid`)
`rid, rank, score, reasons, need, leverage, gain, reason_leverage, refs, refs_total`

One row per recording a transcript would settle a taxonomy question for. Each question sits on one representative recording (an otzer class's first part, a pair's first rid, a series' first file); `refs` lists up to 150 of the other recordings it settles and `refs_total` counts them all. Per reason r: weight W_r (SPEC 7), trust T_r (how far a transcript settles it) and leverage lev_r (the recordings it settles, in `reason_leverage`). `score` = Σ W_r·T_r·(1 + log2 lev_r); `gain` = Σ W_r·T_r; `leverage` = the largest lev_r; `rank` by score, then `rid`. See [docs/transcript-priority.md](../docs/transcript-priority.md). `need`: `first_2min`, `first_2min_both` (both sides of a pair) or `full`. Reasons, weights and rules: `scripts/transcripts.py`.

### hemshech_maamarim/ (key `rid`) (pipeline d1-6)
`rid, hemshech, work, maamar, method, matched`

Which maamar of Hemshech Samach-Vav or Ayin-Beis a recording studies. One row per recording whose `work` holds `work:hemshech_samach_vav` or `work:hemshech_ayin_beis` (1,508; none holds both). `hemshech` and `maamar` are keys of the hand-made list `vocab/hemshechim.json` (the maamarim in delivery order, a draft for owner review; moved there from the hemshechim mini-site's `data/order.json`); `maamar` is null when nothing places the row. Placed by the `pieces` stage and written by the `recordings` stage, both through `scripts/hemshech.py` (rule, self-tests: `python3 -I scripts/hemshech.py`); `../../gurari/scripts/hemshech_maamarim.py` applies the same rule to gurari's files (`../../gurari/data/hemshech_maamarim.json`).

- **Why derived from text.** The hemshechim have no section sids, and `piece_sid` names a maamar for only some rows: HM files a teacher's whole course under the category of the maamar it starts with, so every class of the course carries that first maamar's piece. The maamar a class is on is often said only at the start of its title (`3-החודש הזה`, `המשך תרס"ו ד"ה זה היום`).
- **Rule**, first match wins (`method`; `matched` is the pattern, piece sid or category title that placed it): `opening`: the title's opening words (`opening_of`: the leading class number `N-`/`N.`, `המשך תרס"ו`/`המשך תער"ב` and `ד"ה` dropped) match a maamar's `starts` pattern and the row's `year` facets are empty or include the maamar's year; `opening_other_year`: they match only maamarim whose year the row's years contradict (the first such); `piece`: `piece_sid` is in the maamar's `pieces`; `hm_category`: the title of one of the row's `hm_category_ids` is in its `hm`; `title`: the whole title matches its `titles` pattern (case-insensitive); `none`.
- **[V] Counts** (`summary.json` `hemshech_*`): Samach-Vav 995 `opening`, 6 `opening_other_year`, 35 `piece`, 41 `title`; Ayin-Beis 410 `opening`, 21 `opening_other_year`; no `hm_category`, no `none`. Every row the hemshechim mini-site shows is placed exactly where its own matching placed it before d1-6 (1,269 rows compared, 0 differences). Examples: `opening_other_year` is Ayin-Beis's ואלה שמות, מצה זו, ויגש and יהודה אתה classes, which otzer dates 5672 (`העת"ר`) where the list has 5673, and 5 Samach-Vav `כי המצוה - N` classes dated 5667 (the list has 5666); `title` is R' Shlomo Kaplan's English classes (`2-HaChodesh`, `2-Vayolech Havayah Es Hayam`), whose titles have no Hebrew opening; `piece` is 35 classes whose titles spell the opening otherwise than the patterns (`המשך תרס"ו ד"ה יו"ט של ראש השנה – חלק ח'`) and whose piece sid is listed. What it can get wrong: a class that covers two maamarim goes to the one its title opens with, and a course filed under its first maamar whose class titles do not name the maamar stays on that first maamar.

### pieces/ (key `key`) (pipeline d1-6)
`key, sid, label_he, rebbe, work, work_method, year, year_method, kind, list_ref, alias_sids, alias_methods, hm_recordings, otzer_recordings, sid_method, work_list, volume, volume_method, ext_section, ext_ord, ext_ord_method, ext_url, ext_refs, label_method, label_en, label_en_method, rebbe_method, section, section_method, ord, ord_method`

- **Team 5 columns** (2026-12-14, `scripts/pieces.py` `_emit`; [docs/sections.md](../docs/sections.md)): `label_method`: how `label_he` was chosen, first match wins: `sicha` (a Likkutei Sichos sicha: `חלק כ"ה - נח - שיחה ב'`; **[V]** 218), `vocab` (85), `votes` (the commonest source label; 654), `title` (written back from a title's ד"ה when the only label was the sid's words; 290), `sid` (18), `source` (2). `label_en`, `label_en_method`: `sicha` (`Vol. 25 - Noach - Sicha 2`; 218) or `vocab` (85), else null. `rebbe_method`: `owner` (the sid owner's rebbe; every row). `section`, `section_method`: the section the piece sits in: `parent` (its subject's parent is that section; 577) or `recordings` (the section most of its recordings carry; 393); null (297). `ord`, `ord_method`: as its subjects row. `volume_method` gains `ls_sicha` (the sicha's volume; 218). **[V]** 1,267 pieces (1,071 before), 220 of them sichos (16 before).

One row per maamar (or sicha) that at least one recording carries in `piece_sid`: **[V]** 1,044 (2,350 piece subjects before d1-6, of which 1,032 had no owner and 128 no recording). Its `key` and `sid` are those of its row in `subjects/` (facet `piece`). Written by `scripts/pieces.py` (rules and self-tests: `python3 -I scripts/pieces.py`); findings, examples and open questions: [docs/maamarim.md](../docs/maamarim.md).
- `sid`: the canonical sid of the maamar; `alias_sids` the other sids that name it (a sid of the other site, another spelling, a study-mode label such as `לעיונא`), each joined by the method at the same position in `alias_methods`: `vocab` (listed together for one maamar in `vocab/hemshechim.json`; **[V]** 68), `otzer_hm` (an otzer class's piece and the HM piece it matched `dibur_year`; 122), `same_words` (the same opening words of the same rebbe, compatible owner and year; 43), `prefix` (one sid's words open the other's and only one group fits; 49). An alias sid is never a canonical sid; a site that meets an old sid (a teacher file's `u_piece`) maps it through `alias_sids`. **[V]** 230 pieces have aliases; 374 have recordings on both sites.
- `rebbe`: the rebbe of the sid's owner (every row has one). `work`, `work_method`: `sid` when the sid's owner is a work (441); `recordings` when most of its recordings carry one work (266, mostly Sefer HaMaamarim by year); null (337). `year`, `year_method`: `sid` (605), `vocab` (the hemshech list's year; 83), `alias` (the one year its aliases agree on; 0 today), null (356).
- `kind`: `sicha` when the work's genre is sicha (16), else `maamar`. `list_ref`: `hemshechim:<hemshech>/<maamar>`, the entry of `vocab/hemshechim.json` the piece is (85); null otherwise. A canonical external list derived later plugs in here with a method of its own (docs/maamarim.md, "Hook for canonical lists").
- `hm_recordings`, `otzer_recordings`: recordings whose `piece_sid` is this sid (never both 0).
- The piece rows of `subjects/` are rebuilt from these: `aliases` holds the other labels, `parent_sid` is `work:<owner>` when the canonical sid's owner is a work, else `rebbe:<rebbe>`. Since d1-7 (owner decision 4) the parent is the work's volume section when the data has one (`sec:<work>:v<volume>`), else `work:<work>` whenever the row has a work (whatever its `work_method`), else `rebbe:<rebbe>`. Since d1-8 a piece of a work with `year_series` in `vocab/works.json` (Sefer HaMaamarim), with a year and a Rebbe of the series, hangs under its year section `sec:<work>:<rebbe>:<year>` first (**[V]** 206 pieces). The pieces stage also emits those sections' subject rows: `sec:<work>:<rebbe>` (parent the work) and `sec:<work>:<rebbe>:<year>` (parent the Rebbe's section), `n` null, counts from the recordings' `section_method` (**[V]** 4 + 59; [docs/maamarim.md](../docs/maamarim.md) "Sefer HaMaamarim by year").
- **d1-7 columns** (`scripts/ext_sources.py`; [docs/external-sources.md](../docs/external-sources.md)). An external list entry placed on the piece fills them; null when none does:
  - `sid_method`: `recording` (the sid a recording's evidence named, 1,044) or the list method that minted it from an entry's opening (27: `cl_opening_year` 12, `chabadorg_translit_year` 9, `chabadorg_title_year` 6).
  - `work`, `work_method` gain the list's book where `work` was null, and a `recordings` work the list agrees with takes the list's method (**[V]** `chabadorg_title_year` 146, `cl_opening_year` 39, `chabadorg_translit_year` 8; `recordings` 218 left). `year`, `year_method` gain the list's year where null (`cl_heading`).
  - `work_list`: the book of the preferred list entry (chabad.org Melukat first), even where it differs from `work` (Toras Menachem for a Sefer HaMaamarim-by-year piece: two compilations of one maamar).
  - `volume`, `volume_method` (`cl_tree`: the chabadlibrary volume node, 149; `hb_toc`, 78), `ext_section` (the parsha or section the entry sits under), `ext_ord`, `ext_ord_method` (the entry's position in its book: `co_tree` 329, `hb_toc` 78, `cl_tree` 60). Torah Ohr / Likkutei Torah pieces in book order: 177 of 291.
  - `ext_url`: the text online, chabad.org preferred, then chabadlibrary (**[V]** 424, 329 chabad.org); hebrewbooks never (no deep links without consent).
  - `ext_refs`: up to 8 `{src, list, ext_id, url, method}`, every list entry of the maamar (467 pieces).

### ext_maamarim/ (key `key`) (pipeline d1-7)
`key, src, ext_id, list, book, rebbe, volume, volume_method, section_he, ord, kind, opening_he, opening_method, title_en, year, year_method, occasion_he, occasion_method, occasion_cal, occasion_parsha, occasion_sids_method, url, same_as, same_as_method, piece_sid, piece_method, recordings`

One row per entry of an external maamar list committed in this repo (**[V]** 2,679), read from `../chabadorg/data/nodes`, `../chabadlibrary/data/nodes` + `openings`, `../hebrewbooks/data/hemshech_toc.json` + `vocab_crosswalk.json` (never their raw captures). Written by `scripts/ext_sources.py` (self-tests `scripts/test_ext_sources.py`); rules, counts and examples: [docs/external-sources.md](../docs/external-sources.md).
- `src` `chabadorg` | `chabadlibrary` | `hebrewbooks`; `ext_id` the source's id (article id, chabadlibrary node id, מפתח number); `list` the book within the source (`melukat`, `toras_menachem`, `torah_or`, `likkutei_torah`, `lessons`, `ayin_beis`, `samach_vav`, `sefer_hamaamarim_rayatz`, `toras_shmuel`, `maamarei_admur_hazaken`, `kuntres_umaayan`); `book` the `vocab/works.json` work; `rebbe`.
- `volume`, `volume_method` (`cl_tree`, `hb_toc`), `section_he` (the parsha or section node above the entry), `ord` (position in the book). `kind`: `maamar`, `biur` (a ביאור/קיצור/הוספה/הגהה leaf), `note`, `section`.
- `opening_he`, `opening_method`; `title_en` (chabad.org's English title); `year`, `year_method`; `occasion_he`, `occasion_method`, with `occasion_cal` / `occasion_parsha` sids (`occasion_sids_method` `title_rule`). Methods listed in the doc.
- `url`: the entry's page (chabad.org article, chabadlibrary page); null for hebrewbooks.
- `same_as`: the other entries of the same maamar, as `<src>:<ext_id>` (`chabadorg:2987927`), whichever link put them in one group; `same_as_method` the link this entry joined by: `opening_year`, `opening_seq_year`, `opening_seq_book` (d1-8), `seq_year` or `listed_twice` ([docs/external-sources.md](../docs/external-sources.md), "Melukat alignment").
- `piece_sid`, `piece_method`: the canonical piece the entry's group placed (**[V]** 739 entries), and how; `recordings`: recordings whose `piece_sid` is it.

### tanya_yomi/ (key `tyid`) (pipeline d1-10)
`tyid, cycle, ord, cal, from, until, chapters, method, rids`

One row per Tanya Yomi portion, from the schedule in `vocab/tanya_yomi.json` (hebcal `@hebcal/learning`, transcribed from Sefaria; regenerate with `node scripts/export_tanya_yomi.mjs` when hebcal is bumped). Written by the recordings stage through `scripts/tanya_yomi.py` (rule and self-tests there; findings, counts and the title cross-check in [docs/tanya-yomi.md](../docs/tanya-yomi.md)). **[V]** 744 rows: 355 regular days, 385 leap days, and 4 rows for a 29-day Cheshvan or Kislev, which learns the 30th's portion on the 29th.
- `tyid`: 1000 × cycle number (1 regular, 2 leap) + `ord` for a day; + 500 + `ord` of the 29th for the 29+30 rows. `cycle`: `regular` | `leap`, as recordings `tanya_cycle.cycle`. A cycle runs 19 Kislev to 18 Kislev and is `leap` when the year it began in (on 19 Kislev) is a leap year.
- `ord`: the day's place in its cycle, 1 = 19 Kislev. `cal`: the day sid(s), `["cal:13-05"]` (Adar I is `cal:13`, Adar and Adar II `cal:06`), or `["cal:02-29", "cal:02-30"]`. A site finds a date's row by (cycle, cal), and on the 29th of a 29-day Cheshvan or Kislev by (cycle, [29th, 30th]).
- `from`, `until`: hebcal's references (Sefaria numbering) of the paragraph the portion starts at and of the next portion's start (exclusive); `until` is null on 18 Kislev, which runs to the end of Kuntres Acharon.
- `chapters`: `[{sid, unit, part}]` in book order, as recordings `tanya_portion.chapters` (`part`: `whole` | `start` | `middle` | `end`; `sid` null for the Approbation). Two entries when the portion spans a chapter boundary (**[V]** 5 rows: 19 Kislev in both cycles, the IK 26→27 day in both cycles, regular 29+30 Kislev).
- `method`: `tanya_yomi_schedule`. `rids`: the `work:tanya/daily` recordings of this portion (both languages), ascending; every row has at least one.
- A chapter's daily portions are the rows whose `chapters` hold its sid (at most 12 per cycle).

### mappings/label_map/ (key `key`) *(pending)*
`key, lk, kind, label, context, sid, confidence, mapper, mapped_on, status`

## overrides/

Hand-edited decisions that the build applies after its rules, one file per kind: `speakers.json` (merge, split, no-match), `attributions.json` (speaker of a class or item), `subjects.json` (label to sid, new concept, ignore), `matches.json` (accept or reject per otzer class, with optional `part_offset`, or per file), `clusters.json` (confirm or split), `language.json` (spoken language of a recording or series). Each starts as `{"decisions":[]}`.

```json
{
 "decisions":[
  {"key":"…","decision":…,"by":"who decided","note":"why, or \"\""},
  {"key":"…","decision":…,"by":"…","note":"…"}
 ]
}
```

- One decision per line. A decision has exactly the four keys `key` (non-empty string or int, unique within the kind across its files), `decision` (any JSON value but `null`; its form is defined by the stage that applies it), `by` and `note`.
- A file stays under 40 KB. When it would not, split it: `matches.json`, `matches-02.json`, … The build reads `overrides/<kind>.json` and `overrides/<kind>-NN.json` in name order; any other file name in `overrides/` fails the build.
- A decision that names a missing id fails the build. One that no longer changes anything becomes a `stale_override` review row.

## Recipes

```python
import sys; sys.path.insert(0, 'scripts')
from shards import read_shards
recordings = read_shards('data/recordings')
by_rid = {r['rid']: r for r in recordings}

one = by_rid[1001068]                                    # one recording (otzer media id + 1,000,000)
of_speaker = [r for r in recordings if r['speaker_id'] == one['speaker_id']]
clusters = {c['cluster_id']: c for c in read_shards('data/clusters')}
same = clusters[one['cluster_id']]['member_rids'] if one['cluster_id'] else [one['rid']]
```
