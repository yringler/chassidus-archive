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
data/mappings/label_map/    LLM label mapping (label_queue.py import only), key key (hash)
data/vocab/                 works.json parshiyos.json calendar.json rebbes.json genres.json topics.json persons.json (hand-editable)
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
`key, sid, facet, label_he, label_en, parent_sid, n, cal_kind, aliases, otzer_sources, hm_sources, otzer_recordings, hm_recordings`

- `n`: a numbered section's number (chapter, siman, shaar), else null. The classifier builds a numbered section's sid from the number it parsed out of the source label (`section_of`: `פרק כ"ז` → `sec:tanya/likkutei_amarim:27`), so `n` is that sid's tail; volumes (`…:v4`) and named sections are null. **[V]** 1,221 sections. Sites read `n` to show a chapter grid, never the label or the sid. Where the label disagrees (`sec:kuntres_haavoda:4` is labelled `פרק א - פרק ז`), `n` follows the sid.
- `cal_kind`: what a `cal:` subject is, from `vocab/calendar.json`, not from its label (`subjects.py` `cal_kind`): `month` (`cal:03`), `date` (`cal:03-05`, a date the vocabulary does not name, labelled with the date: `5 Kislev`, `ה כסלו`), `named_date` (a date the vocabulary names in `days` with a `date`, labelled with that name: `cal:03-25` Chanuka, `cal:06-14` Purim; `cal:03-19` is labelled `19 Kislev` and is a `date`), `named` (a named day with no fixed date: `cal:shabbos_shuva`); null on other facets. Sites read it to tell a day with a name of its own from a plain date (they had tested the label for a leading digit). **[V]** 13 `month`, 366 `date`, 20 `named_date`, 16 `named`; on every dated subject it agrees with the old label test (a `date` label starts with a digit, a `named_date` label never does).

### subject_sources/ (key `key`) *(pending)*
`key, src, src_kind, src_id, label, parent_src_id, seg_type, sids, path_sids, method, tier, label_key`

### recordings/ (key `rid`)
`rid, src, otzer_media_id, otzer_shiur_id, hm_item_id, hm_category_ids, title, speaker_id, speaker_method, lang, spoken_lang, duration_s, part_no, rebbe, work, section, parsha, cal, year, genre, topics, persons, cal_role, piece_sid, piece_method, series_id, cluster_id, xmatch_tier, flags, tanya_cycle, hm_event`

One row per otzer audio attachment (8,971) and per HM item with an `audio_url` (26,178).
- `lang` is the **site's label**: otzer `lang` (לשון הקודש / אידיש / English), HM library (`en` / `yi`). It is not the spoken language.
- `spoken_lang` is where the **spoken language** lives (a column added to the SPEC list). It is `null` until a decision in `overrides/language.json` sets it: key `rid:<rid>` (one recording) or `ser:<ser_id>` (every recording of a series), decision a language code such as `"yi"`; a `rid` decision wins over a series decision. The `language` and `language_series` review rows (every `lang_conflict` flag, and the לשון הקודש series of every speaker with one) ask for these decisions.
- `rebbe … topics` are lists of sids (an otzer file carries its class's facets); `cal_role` maps each `cal` sid to `occasion`, `delivered` or `both`.
- `persons`: the people the recording is about (the subjects `person` facet, sids), not its speaker; `null` while the subjects stage does not provide that facet.
- `piece_method`: otzer `dibur_year` (HM has exactly one piece with the same owner, year and opening words; `piece_sid` is then that HM sid), `dibur_only` (same words only, or several HM pieces), `none`; HM `hm_label` or `title`.
- `xmatch_tier`: otzer, its match tier; HM, the best tier of any otzer file matched to it.
- `flags`: flag codes from `flags/`, plus `from_title:<facet>` when a facet was filled from the title.
- `tanya_cycle` and `hm_event` are read from the titles of the item's HM categories, because HM gives these facts in no other field. The rules are `scripts/hm_category_facts.py` (self-tests: `python3 -I scripts/hm_category_facts.py`); each value says its method and the category it came from. They use the item's full category list (`hm_category_ids` here can be cut short to keep the line under the cap; no row's result changes). They were the mini-sites' page-build code (`sites/minisites/build/derive.ts` `deriveCycle`, `catLabel`, farbrengen `labelRest`) and give the same answer on all 36,017 rows of the site build.
  - `tanya_cycle` (rows tagged `work:tanya/daily`): `{"cycle": "regular"|"leap", "method": "hm_category_title", "hm_category_id": n}`. HM files the yearly daily Tanya twice, under `שנה פשוטה` / `Regular Year` and `שנה מעוברת` / `Leap Year` categories. The first category path (in the item's order) with a title matching `מעוברת|leap` (case-insensitive) gives `leap`, else one matching `פשוטה|regular` gives `regular`; a leap title wins on one path. null on every other row. **[V]** 714 `regular`, 773 `leap` (summary `tanya_cycle_*`).
  - `hm_event` (HM rows with a category): `{"label", "label_method", "name", "hm_category_id"}`. `label` is the category name the farbrengen pages show for an event: the leaf of the row's path through `התוועדות חסידים` (else its first path), and `label_method` says how it was put together: `leaf` (the leaf title), `month_parent` (the leaf is a month name and its parent is not `נושאים`: `<parent> · <leaf>`), `parent_tail` (the parent title has ` - `: `<leaf> · <what follows the first ' - '>`, unless the leaf already contains it). `name` is what `label` says beyond its date and year, always a parse: the Hebrew year (`ה'תש"פ`, `תשפ"ב`) and then the Hebrew label of each of the row's `cal` subjects (longest first; geresh and gershayim optional) are cut out; null when two letters or fewer are left. `מוצ״ש פרשת ויקהל ה׳תשנ״ז` → `מוצ"ש פרשת ויקהל`; `י׳ שבט ה׳תש״פ` on a 10 Shvat row → null. The name can keep a date the row is not tagged with, and can lose a word that spells a tagged date. **[V]** 22,831 `leaf`, 594 `month_parent`, 2,752 `parent_tail`; 19,670 rows have a `name` (summary `hm_event_*`). otzer rows: null.

### series/ (key `ser_id`) and series_links/ (key `key`)
`ser_id, src, speaker_id, work, section_scope, label, hm_category_id, otzer_shiur_ids_count, units, recordings, hours, lang, path, series_no, series_note`

HM series (434): a `Series #n` category, or a speaker-typed category with a work on its path and no numbered series below it. otzer series (194): classes grouped by (speaker, most specific work sid, `lang`).

`label` is for display only: an HM category path joined with ` / `, or `work | lang | N classes` for otzer. A consumer that needs a part of it reads the structured columns, never splits `label`:
- `lang`: the source's language label, as recordings `lang`: the HM category's own `lang` (its library, `en` / `yi`), or the otzer classes' `lang` (לשון הקודש / אידיש / אנגלית).
- `path` (HM; null for otzer): the category path, root first, as `{id, label, seg}`; `seg` is that category's `subject_sources.seg_type` (`structural`, `rebbe`, `work`, `section`, `piece`, `speaker`, `series`, …), so "the teacher's node" or "the series node" is a lookup by type, not by name.
- `series_no`, `series_note` (HM): the number, and any words after it, of the nearest `series`-typed category on the path: `Series # 9 - סיכום` → 9, `סיכום`. This is a parse of the category title (`series.py` `SERIES_NO`), because HM numbers its series only in the title; the classifier types a category `series` by the same pattern (subjects.py `SERIES_RE`). null when the path has none. **[V]** 339 HM series numbered, 13 with a note (`נלמד במיוחד להשיעורים בטלפון`, `סיכום`, `הדרן על הרמב"ם - תשל"ה`, …).

`key, otzer_ser_id, hm_ser_id, files_matched, share, method, tier`

For each otzer series, the HM series its tier-A files land in; `share` = those files / the series' tier-A files. Tier A at `share` ≥ 0.8 and at least 5 files, else B (126 links, 15 tier A; YK's Tanya series link to 717, 690, 664 and 651 as tier A).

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
