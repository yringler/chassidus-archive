# data/

> **Scaffold.** Only `overrides/` exists so far. The column tables below are the planned schemas from the SPEC; each stage's author fills in the meanings and counts when the dataset lands.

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
data/vocab/                 works.json parshiyos.json calendar.json rebbes.json genres.json topics.json (hand-editable)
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

### speakers/ (key `speaker_id`) *(pending)*
`speaker_id, name_he, name_en, otzer_term_ids, hm_author_ids, method, tier, evidence, otzer_classes, otzer_hm_courtesy_classes, hm_items, is_person`

### subjects/ (key `key`) *(pending)*
`key, sid, facet, label_he, label_en, parent_sid, aliases, otzer_sources, hm_sources, otzer_recordings, hm_recordings`

### subject_sources/ (key `key`) *(pending)*
`key, src, src_kind, src_id, label, parent_src_id, seg_type, sids, path_sids, method, tier, label_key`

### recordings/ (key `rid`) *(pending)*
`rid, src, otzer_media_id, otzer_shiur_id, hm_item_id, hm_category_ids, title, speaker_id, speaker_method, lang, duration_s, part_no, rebbe, work, section, parsha, cal, cal_role, year, genre, topics, piece_sid, piece_method, series_id, cluster_id, xmatch_tier, flags`

### series/ (key `ser_id`) and series_links/ (key `key`) *(pending)*
`ser_id, src, speaker_id, work, section_scope, label, hm_category_id, otzer_shiur_ids_count, units, recordings, hours`

`key, otzer_ser_id, hm_ser_id, files_matched, share, method, tier`

### matches/ (key `rid` of the otzer file) and class_matches/ (key `uid`) *(pending)*
`rid, otzer_media_id, otzer_shiur_id, hm_item_id, hm_cluster_id, dd, perek_match, part_match, j, score, lead, in_class_majority, seq, hm_credit, tier, method, decided_by`

`uid, otzer_shiur_id, hm_category_id, parts, aligned, coverage, part_offset, accepted, tier`

### clusters/ (key `cluster_id`) *(pending)*
`cluster_id, kind, scope, member_rids, canonical_rid, method, tier, authors_differ, langs_differ`

### flags/ (key `key`) *(pending)*
`key, rid, code, detail, suggested_speaker_id, tier`

### review/ (key `key`) *(pending)*
`key, kind, priority, refs, question, evidence, suggested, status, override_file, override_key`

### transcript_priority/ (key `rid`) *(pending)*
`rid, rank, score, reasons, need, leverage, gain, refs`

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

## Recipes *(pending)*
One recording by `rid`, all recordings of a speaker, all members of a cluster: written when `recordings/` and `clusters/` land.

```python
import sys; sys.path.insert(0, 'scripts')
from shards import read_shards
recordings = read_shards('data/recordings')
```
