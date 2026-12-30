# scripts/

Python 3 standard library only (except `export_tanya_yomi.mjs`, a node script run by hand). Run every script with `python3 -I` (isolated mode); each one puts its own folder on `sys.path`, and paths resolve relative to `unified/`, so they run from anywhere. Nothing here fetches from the network or calls a model.

| Script | Does | Reads → Writes |
|---|---|---|
| `build.py` | Checks the inputs against `raw/SHA256SUMS`, loads and checks `data/overrides/`, runs the fixed stage list, then writes every dataset the stages emitted. `--only <stage>` runs the stages up to that one in memory and writes only what it emitted; `--accept-inputs` rewrites `raw/SHA256SUMS`; `--no-write` is a dry run; `--list` prints the stages. Deterministic: a rerun gives identical bytes | `../otzer/data`, `../chassidus/data`, `data/overrides/`, `data/vocab/`, `data/mappings/` → `data/` |
| `inputs.py` | Lazy, cached loaders for every input (`Inputs().hm_items` etc.), with each shard checked against its manifest's sha256; `fingerprint()` for `SHA256SUMS`. Run alone, prints row counts and the fingerprint | `../otzer/data`, `../chassidus/data` |
| `ids.py` | The SPEC §2 id rules (`rid_otzer`, `uid_hm`, `speaker_id`, `speaker_id_source`, `ser_id_otzer`, `cluster_id`, `src_key_hm_topic`, `hash_key`, `canon`, `HashKeys`), every range asserted. Run alone: self-tests | — |
| `norm.py` | Shared Hebrew normalization: niqqud, geresh/gershayim variants, label key `norm`, title words and Jaccard, speaker-name titles/tokens/consonant skeleton/first-name variants, gematria, years. Run alone: self-tests | — |
| `text_fields.py` | The parses of titles and labels behind the `*_method` columns, in one place (`data/README.md` documents each): `title_part`, `mitzvos`, `is_talk` (recordings), `label_script`, `label_no` (subject_sources), `strip_work` (subjects short labels), `study_mode` (recordings, d1-7), `numbered_division` (numbered sections from titles for works with `section_words`, d1-7; before the generic `פרק` rule since 2026-12-18), `division_label` (an HM folder that is only a division word and its numbers: subject_sources method `section_word`, 2026-12-18), `clean_title` (bidi controls in titles, data gap 17, `rec_facts.py`). Tests: `python3 -I scripts/test_text_fields.py` | — |
| `pairing.py` | *(gap 10)* Not a stage: the duplicate-pairing rules `hm_same_name`, the MD5 title conflict (called by `clusters`), `part_sum`, `title_part`, `hm_credit_offset` and (2026-12-21) `hm_long_offset` (called by `class_matches`), and `event_pairs` (2026-12-21; called by `../../chasidut/scripts/archive_ids.py` and `../../ytchassidus/scripts/archive_ids.py`, which load it read-only); rules in its docstring, counts in `../docs/pairing.md`. Tests: `python3 -I scripts/test_pairing.py` | via `ctx` |
| `shards.py` | Byte copy of `../otzer/scripts/shards.py` (also `../chassidus/scripts/`, `../drive-sync/scripts/`; keep all four identical): `write_shards`, `read_shards`, `write_small_json`, `python3 -I scripts/shards.py verify <dir>…`. Since 2026-12-14 (d1-13) `write_shards` closes a shard early, before the row that would take it past 256 KB, so `shard_rows` is a maximum and a wide dataset never fails the byte cap (datasets that fitted are written byte for byte as before) | — |
| `speakers.py` … `summary.py` | The stages, one module each (below) | via `ctx` |
| `hemshech.py` | *(pipeline d1-6)* Which maamar of a hemshech a recording studies, from the hand-made `data/vocab/hemshechim.json` (rule and methods in its docstring and `../data/README.md` `hemshech_maamarim/`). Not a stage: `pieces` places with it and `recordings` calls `emit`, and `../../gurari/scripts/hemshech_maamarim.py` imports `Placer`. Run alone: self-tests | `data/vocab/hemshechim.json` → `data/hemshech_maamarim/` |
| `series_order.py` | *(pipeline d1-9)* Not a stage: each series' span in its work (`start_section`, `end_section`, `sections_covered`, `span_recordings`, `span_method`) and its rank (`series_ord`), in the sites' book order (rules in its docstring, counts in `../docs/series-order.md`). `recordings` calls `emit` and it re-emits `series/`. Tests: `python3 -I scripts/test_series_order.py` | via `ctx` → `series/` |
| `units.py` | *(pipeline d1-12, team 4)* Not a stage: classes (`otzer_parts`, `chelek_run`, `hm_category`), each recording's primary class, class `lang`/`work`/`piece_sid`, runs of a maamar, class titles named after their teacher; emits `classes/` and `placements/` (rules in its docstring, counts in `../docs/classes-courses.md`). Tests: `python3 -I scripts/test_units.py` | via `ctx` → `classes/`, `placements/` |
| `courses.py` | *(pipeline d1-12, team 4)* Not a stage: courses (one speaker's recordings of one thing taught: kaplan's join plus a `class` rule), `missing_parts`, `course_ord`, the keyed `subject`/`year` and `name_en` (+ `name_en_method`); emits `courses/` (`../docs/classes-courses.md`). Tests: `python3 -I scripts/test_units.py` | via `ctx` → `courses/` |
| `tanya_yomi.py` | *(pipeline d1-10)* Not a stage: the Tanya Yomi schedule (`data/vocab/tanya_yomi.json`) and which Tanya chapters each portion covers, with `part` (rule in its docstring, counts in `../docs/tanya-yomi.md`). `recordings` calls it for `tanya_portion` and emits `tanya_yomi/`. Run alone: self-tests | `data/vocab/tanya_yomi.json` → via `ctx` |
| `export_tanya_yomi.mjs` | *(pipeline d1-10, node, run by hand)* Writes `data/vocab/tanya_yomi.json` from `@hebcal/learning`'s `tanyaYomi.json` (default `../sites/node_modules`); rerun when hebcal is bumped. The only script here that is not Python, and not run by the build | `@hebcal/learning` → `data/vocab/tanya_yomi.json` |
| `rec_facts.py` | *(data gaps 3, 9, 13, 15, 16, 17, team 3)* Not a stage: `recordings` calls `apply` from one marked hook and emits `recording_facts/`. Corrects `part_no` (otzer string-ordered parts, HM ranges and volumes), `title` (bidi controls; `text_fields.clean_title`), `rebbe`, and fills `work`/`section`/`parsha`/`genre`; adds `class_ord`, `class_kind`, `occasion`, `lesson`, `audio_status`, each with its method. Checks `data/vocab/work_relations.json`. Rules in its docstring, counts in `../docs/recording-facts.md`. Tests: `python3 -I scripts/test_rec_facts.py` | via `ctx` → `recording_facts/` |
| `dates.py` | *(gap 1, team 2)* Not a stage: when each recording was given (`taught_year`, `recorded_date`, `recorded_cal`, `date_precision`, `date_method`) and its upper bound (`date_ceiling`, `date_ceiling_method`), from HM file names, late Hebrew years in titles and file names, otzer ID3 date tags and the upload / file times; a Hebrew-calendar conversion (stdlib). `recordings` calls `apply` (one marked hook), then `split`, which moves the columns off `recordings/` into `recording_dates/` (d1-13). Rules in its docstring, counts in `../docs/class-dates.md`. Tests: `python3 -I scripts/test_dates.py` | `../otzer/data/catalog/media_dates/` (input `oz_media_dates`), via `ctx` |
| `source_speakers.py` | *(2026-12-21)* Not a stage: source teachers (Rabbi Baras, the @chassidus channel's and video.chasidut.net's teachers) as speaker rows (`method` `source_teacher`, ids `ids.speaker_id_source`) or merged into existing speakers by `DECISIONS`; the screen, the `WORDS` transliteration; called by `speakers`, writes `source_speakers_held.json` through it (`../docs/speakers.md`). Tests: `python3 -I scripts/test_source_speakers.py` | via `ctx` |
| `speaker_names.py` | *(data-gaps gap 18)* Not a stage: each speaker's `name_en` and `name_en_method` (HM author's name, else the otzer files' ID3 artist tag), called by `speakers`; rule in its docstring, findings in `../docs/speakers.md`. Tests: `python3 -I scripts/test_speaker_names.py` | via `ctx` |
| `spoken_lang.py` | *(data-gaps gap 14)* Not a stage: recordings `spoken_lang` and `spoken_lang_method` from otzer's language term, HM's English Library and tier-A matches, called by `recordings` before the `language` overrides; findings in `../docs/spoken-lang.md`. Tests: `python3 -I scripts/test_spoken_lang.py` | via `ctx` |
| `hm_category_facts.py` | Not a stage: the recordings stage's `tanya_cycle` and `hm_event` rules, read from HM category titles (`data/README.md` "recordings"). Run alone: self-tests | — |
| `authors.py` | *(2026-12-30)* Not a stage: `recordings` calls `apply` after `rec_facts`. Replaces a name several Rebbeim's sefarim share (Sefer HaMaamarim, Sefer HaSichos, kuntresim) with the Rebbe's own work, on recordings, series, pieces, ext_maamarim, subject_sources and subjects; the other sources' builds call `refile_methods`. Rule in its docstring, findings in `../docs/authors.md`. Tests: `python3 -I scripts/test_authors.py` | via `ctx` |
| `pieces.py` | *(pipeline d1-6)* Stage `pieces`: which HM folder labels name a maamar (`not_a_piece`, called by `subjects`), the piece of each recording (`piece_method`), and one canonical piece per maamar across both sites with its aliases (rules in its docstring, findings in `../docs/maamarim.md`); since d1-8 the Sefer HaMaamarim Rebbe and year sections (`year_sections`, recordings `section_method`). Run alone: self-tests | via `ctx` → `pieces/`; re-emits `subjects/` (piece rows and the year sections), `subject_sources/` |
| `sections.py` | *(team 5, 2026-12-14)* Not a stage: the section of each recording from its title (`title_narrow`, `title`, `ls_sicha`; called by `subjects`) and from its piece (`hemshech`, `piece_vocab`, `piece_peer`; called by `pieces`), recordings `section_method` (hook `apply`, called by `recordings`), and the subjects columns `label_method`, `level`, `ord`, `ord_method` (`finish_subjects`). Rules in its docstring, counts in `../docs/sections.md`. Tests: `python3 -I scripts/test_sections.py` | via `ctx` |
| `test_named_mitzva.py` | *(2026-12-30)* Not a stage: a test over every source's committed data. It fails while a class on Derech Mitzvosecha has no mitzvah or maamar, and prints the classes. Run it after every import; the rule and its history are in `../docs/sections.md`. |
| `sichos.py` | *(team 5, 2026-12-14)* Not a stage: a Likkutei Sichos sicha's volume, occasion and number from the facets, title and folder labels, and its piece sid `piece:likkutei_sichos:0:v<vol>_<occasion>[_<n>]` (`piece_method` `ls_sicha`; rule in its docstring, counts in `../docs/sections.md`). Tests: `python3 -I scripts/test_sections.py` | — |
| `ext_sources.py` | *(pipeline d1-7)* Stage `ext_sources`: the external maamar lists (`../chabadorg/data`, `../chabadlibrary/data`, `../hebrewbooks/data`) as `ext_maamarim/` rows, linked to each other and matched to pieces and recordings (methods in its docstring, findings in `../docs/external-sources.md`). Calls `pieces.finish` / `pieces.emit` again after placing. Tests: `python3 -I scripts/test_ext_sources.py` | committed data of the three projects → `ext_maamarim/`, `pieces/` |
| `label_queue.py` | *(Subjects agent)* `export` writes `work/labels/batch-NNN.json`; `import` validates the answers and writes `data/mappings/label_map/`. Not a build stage | `work/labels/` → `data/mappings/label_map/` |
| `class_names.py` | *(2026-12-27)* Not a stage of `build.py`, and run after it and after every source's `archive_ids.py`: one kind of name for the classes of a teacher's repeated series (rule in its docstring, findings in `../docs/class-names.md`). `--check` exits 1 when the table is out of date. Tests: `python3 -I scripts/test_class_names.py` | `data/`, `data/class_names_hand.json`, the sources' `data/` → `data/class_names/`, `data/class_rounds/` |
| `verify.py` | The SPEC §8 invariants; `--twice` also builds twice and compares bytes. Exit 1 on failure | `data/`, inputs |
| `sample.py <dataset> <tier> <n> <seed> [--where col=value] [--cols a,b]` | A reproducible sample for hand-checking (SPEC §8 sample table) | `data/<dataset>/` → stdout |

`norm.py`, `ids.py`, `inputs.py` and `build.py` are frozen after the scaffold commit: a change goes through Core.

## The stages

`build.py` runs these in this order; stage `x` is the module `scripts/x.py`. The list is fixed in `build.py`; pipeline d1-6 added `pieces`, d1-7 `ext_sources`.

| # | Stage | Owner | Emits | Applies overrides |
|---|---|---|---|---|
| 1 | `speakers` | Core | `speakers/` | `speakers`, `attributions` |
| 2 | `subjects` | Subjects (an Adar I day under a plain `אדר` month is Adar I: `adar_i_refine`, tests `python3 -I scripts/test_adar_i.py`) | `subjects/`, `subject_sources/`, `otzer_term_tree.json` | `subjects` |
| 3 | `clusters` | Core | `clusters/` (within-site kinds) | `clusters` |
| 4 | `matches` | Core | `matches/` (before alignment) | — |
| 5 | `class_matches` | Core | `class_matches/`; re-emits `matches/` (seq tiers, overrides) and `clusters/` (adds `cross_site`) | `matches` |
| 6 | `series` | Core | `series/`, `series_links/`, `series_retired.json` | — |
| 7 | `pieces` | Core (pipeline d1-6) | `pieces/`; re-emits `subjects/` (piece rows) and `subject_sources/` (canonical piece sids) | — |
| 8 | `ext_sources` | Core (pipeline d1-7) | `ext_maamarim/`; re-emits `pieces/`, `subjects/`, `subject_sources/` (external lists placed on pieces, new pieces, the d1-7 piece columns); `ext_sources.review_rows` for `review` | — |
| 9 | `recordings` | Core | `recordings/`, `recording_facts/` (`rec_facts.py`, data gaps), `recording_dates/` (`dates.py`, gap 1) (`piece_sid`, `piece_method`, `piece_raw_sid` from `pieces`), `hemshech_maamarim/` (via `hemshech.py`); re-emits `series/` with span and rank (via `series_order.py`, d1-9); `tanya_yomi/` and recordings `tanya_portion` (via `tanya_yomi.py`, d1-10); `classes/`, `placements/` (via `units.py`) and `courses/` (via `courses.py`), and series member order `series_pos` (via `series_order.py`, d1-12), after `rec_facts.py` | `language` |
| 10 | `flags` | Core (file-name names of HM speakers: `filename_names`, tests `python3 -I scripts/test_flags.py`) | `flags/` | — |
| 11 | `review` | Core | `review/` (includes `stale_override` rows and the `hemshech_source_diff` rows of `ext_sources`) | — |
| 12 | `transcripts` | Core | `transcript_priority/` | — |
| 13 | `summary` | Core | `summary.json` | — |

### The hooks inside `recordings` (order fixed in the d1-13 merge, 2026-12-14)

The `recordings` stage builds one row per audio file, then runs the helper modules in this order. Each is one marked block in `recordings.py`; the order is what each needs from the ones before it:

| # | Hook | Needs | Gives |
|---|---|---|---|
| 1 | title parses (`text_fields`: `title_part`, `mitzvos`, `is_talk`, `study_mode`) and the d1-8 year sections (`pieces.year_sections`) | the source titles, the facets from `subjects` | `title_*`, `section_method` (year) |
| 2 | `dates.apply`, then `dates.split` (gap 1, team 2) | source titles and file names as published (before `rec_facts` cleans bidi controls), `clusters` (tier A) | `recording_dates/` rows; nothing stays on `recordings` |
| 3 | `sections.apply` (team 5) | the row facets and the pieces stage's `rid_sections` | `section` narrowed or filled, `section_method` |
| 4 | category facts (`tanya_cycle`, `hm_event`) and `tanya_portions` (d1-10) | the facets (`work`, `cal`) | `tanya_cycle`, `hm_event`, `tanya_portion` |
| 5 | `rec_facts.apply` (gaps 3, 9, 13, 15, 16, 17, team 3) | sections final (3): its fills (`section_parent`, `piece_rows`, `cluster`) only fill what is still empty, so team 5's methods win; `hm_event` (4) for `class_kind` and `occasion` | `part_no`, `title`, `rebbe` and facet fills on `recordings`; `recording_facts/` |
| 6 | `units.apply`, `series_order.positions`, `courses.apply`, `units.emit_placements` (team 4) | `part_no` corrected and `work`/`section`/`parsha` filled (5): classes order parts by `part_no`, series order by section then class then part, courses join on piece, unit, stem, work and section | `classes/`, `placements/`, `courses/` |
| 7 | `spoken_lang.fill` (gap 14, team 1) | `lang` and tier-A `matches` only; it rebuilds the row dicts, so it runs after every hook that keeps references to rows | `spoken_lang`, `spoken_lang_method` |
| 8 | `language` overrides | `spoken_lang` (7) | `spoken_lang` (method kept) |

Then `flags` (stage 10) re-emits `recordings` with its codes. Nothing in hooks 3 to 8 reads the date columns, and `dates` reads only the source fields, so moving dates later would change nothing; it stays first so it sees the titles as published.

The "Emits" and "Applies overrides" columns are the plan; the truth is each module's code and its `OVERRIDES` tuple (`build.py --list` prints the claims). A stage's owner may move an override claim between their own stages; two stages may not claim the same file.

## Stage contract

A stage module exposes:

```python
OVERRIDES = ('speakers', 'attributions')   # override kinds this stage applies; () if none

def validate_override(ctx, name, decision):  # optional; called for each claimed decision before run()
    return None                              # or an error string, which fails the build

def run(ctx):                                # required; returns nothing
    ...
```

`run(ctx)` reads inputs and earlier outputs from `ctx`, computes in memory, and registers its outputs with `ctx.emit` / `ctx.emit_json`. It never writes files under `data/` itself: `build.py` writes after the run (all outputs after a full build; with `--only x`, only what `x` emitted). It must be deterministic: sort everything, no clocks, no unseeded randomness, no network.

### ctx

| Member | What |
|---|---|
| `ctx.inputs` | `inputs.Inputs`: `oz_media`, `oz_shiurim`, `oz_hidden_media`, `oz_term_counts`, `oz_media_id3`, `oz_terms`, `hm_items`, `hm_categories`, `hm_authors`, `hm_topics`, `hm_media_head`, `hm_curated` (lists of dicts in key order, or parsed JSON). `ctx.inputs.by_key('hm_items')` gives `{id: row}`; `present('oz_media_id3')`. Read-only: copy before changing a row |
| `ctx.emit(name, rows, key, shard_rows=200)` | Register dataset `data/<name>/`. Checked at once: non-empty, `key` is the first column, every row has the same columns in the same order (use `None` for missing), int keys strictly ascending. The shard caps are checked when it is written. Names under `overrides/`, `vocab/`, `mappings/` are refused |
| `ctx.emit_json(name, obj)` | Register small file `data/<name>` (e.g. `otzer_term_tree.json`, `summary.json`); checked against 40 KB and 2,000-character lines at once |
| `ctx.rows(name)`, `ctx.index(name)`, `ctx.has(name)` | Rows of a dataset an earlier stage emitted in this build; `{key: row}` of it; whether it exists. Reading a dataset nobody emitted yet is an error |
| `ctx.data`, `ctx.small` | The emitted datasets and small files so far, by name |
| `ctx.read_dataset(name, default=None)`, `ctx.read_json(name, default=None)` | Read a committed dataset or small file under `data/` from disk (for the hand-edited inputs: `vocab/works.json`, `mappings/label_map`) |
| `ctx.state` | Free-form dict for in-memory hand-off between stages, never written. Key it `'<stage>.<thing>'` (e.g. `ctx.state['speakers.of_class']`), and say in your module docstring what you put there |
| `ctx.fact(key, value)`, `ctx.facts` | Measured counts for `summary.json` and `index.json` facts |
| `ctx.overrides` | See below |
| `ctx.path(*parts)`, `ctx.data_path(name)` | Absolute path under `unified/`, and of `data/<name>` |
| `ctx.log(msg)` | Print a line prefixed with the stage name |
| `ctx.stage` | The running stage's name |

Re-emitting: a later stage may emit a dataset an earlier stage emitted (e.g. `class_matches` amends `matches`); the last version is the one written, and the build prints a note. With `--only matches` you get `matches/` as it stands after `matches`, so commit only after a full build.

Ids come from `ids.py`, never hand-rolled: `ids.rid_otzer(media_id)`, `ids.HashKeys('flags').canon_key('hm_filename_names_other_speaker', [rid])`, and so on. Text comparison goes through `norm.py`.

### ctx.overrides

| Member | What |
|---|---|
| `decisions(name)` | The decisions of one kind, in file order: dicts with exactly `key`, `decision`, `by`, `note`. Already checked for shape and unique keys |
| `by_key(name)`, `where(name, key)`, `file_of(name)` | `{key: decision}`; `'overrides/speakers.json#3'`; `'data/overrides/speakers.json'` (for review rows' `override_file`) |
| `applied(name, key, changed=True)` | Report a decision as applied. `changed=False`: the rules already gave that answer, so it is stale and becomes a `stale_override` review row |
| `missing(name, key, why)` | Report a decision that names an id that does not exist: the build fails after the stage, listing all of them |
| `stale` | `[(name, decision, where)]` of the stale decisions so far (the `review` stage reads this) |

For every decision of every kind in its `OVERRIDES`, a stage must call exactly one of `applied` or `missing`; an unreported decision fails the build. A kind with decisions that no stage claims fails the build before any stage runs. Apply overrides after your rules, so `changed` is meaningful.

## Subjects hand-off

The `subjects` stage leaves these in `ctx.state` for later stages (all in memory, never written):

| Key | Shape |
|---|---|
| `subjects.item_facets` | `{hm item id (int): facet dict}`, one per row of `hm_items` (link items included) |
| `subjects.title_work` | `{hm item id (int): work id}`: the work the item's title names (`extract_title`), when it is in `data/vocab/works.json`; read by `rec_facts.py`'s `title_work` fill (row 24) |
| `subjects.otzer_facets` | `{otzer shiur_id (int): facet dict}`, one per otzer class; a class's audio files are its `part_ids` |
| `subjects.piece_sid` | `piece_sid(owner, year, text) -> 'piece:<owner>:<year or 0>:<w1_w2_w3>'`; `owner` is a rebbe id when the year is known (`subjects.rebbe_of_year(year)`), else the work id |
| `subjects.rebbe_of_year` | `rebbe_of_year(5738) -> 'rebbe'` (ranges in `data/vocab/rebbes.json`) |
| `subjects.label_review` | label_map rows with `status` `needs_review` (each becomes a review row; corrections go in `overrides/subjects.json`) |
| `subjects.unmapped_labels` | queued labels with no label_map row: `{lk, kind, label, norm, contexts, sources, items, candidates, rule_sids}` (each becomes an `unmapped_label` review row; `override_file` is `data/overrides/subjects.json`, `override_key` is `lk:<lk>`) |
| `subjects.label_queue`, `subjects.candidates`, `subjects.known_sids` | what `label_queue.py` exports and validates against |

A facet dict is the union over every source of the recording (an HM item: all its categories plus its `topic_ids`; an otzer class: its litwork and topic terms plus its `oz_subject` terms), then title fills:

```python
{
  'rebbe':   ['rebbe:rashab'],                    # every list holds sids, sorted, possibly empty; the author
  'work':    ['work:tanya', 'work:tanya/likkutei_amarim'],   # a part comes with its parent work
  'section': ['sec:tanya/likkutei_amarim:27'],    # also sec:<work>:v<n>, sec:<work>:<named slug>, sec:<work>:sefer_<chumash>
  'parsha':  ['parsha:noach'],
  'chumash': ['chumash:bereishis'],
  'cal':     ['cal:03-19'],                       # cal:<MM>-<DD> (Tishrei = 01), cal:<MM> for a month, cal:<named day>
  'cal_role': {'cal:03-19': 'occasion'},          # per cal sid: 'occasion' | 'delivered' | 'both'
  'year':    ['year:5738'],
  'genre':   ['genre:maamar'],
  'topics':  ['topic:teshuva', 'tag:...'],        # topic: from data/vocab/topics.json, tag: an unmapped concept label
  'persons': ['person:rashi', 'person:rayatz'],   # people the recording is ABOUT (data/vocab/persons.json + rebbes)
  'piece':   ['piece:rebbe:5738:באתי_לגני'],
  'from_title': ['year', 'cal'],                  # facets filled from the title: any of year, cal, section, piece
}
```

Title fills only fill an empty facet: `year`, `cal` (role `delivered` when the title has a year, else `occasion`), `section` (only when there is no numbered section yet and one most-specific work, or the item's single named-section base such as a Rambam hilchos), and `piece` (titles with ד"ה; owned by the year's rebbe, else the path's or the title's work, else the single rebbe; with no owner there is no piece). HM topics add every facet except `rebbe`: a topic says what an item is about, not whose text it is. A section number in a title is read only before the ד"ה (after it, חלק is the recording's part); the year is the first one after the ד"ה, else the first in the title (המשך תרס"ו ד"ה ... תרס"ז is 5667). A number hangs from the path's named-section base (a Rambam hilchos, English chapters included), else from a work with numbered sections (labels give it numbered sections, or works.json `numbered`); never from the Rambam books or works without numbered sections (the daily Tanya, Kuntres uMaayan). The recordings stage writes a fill into `flags` as `from_title`. A recording can carry several sids per facet; pick or join as the recordings columns need.

`rebbe` and `persons` differ (user decision, round 3): `rebbe:<id>` is whose text it is (the author of the maamar or sicha); `person:<id>` is who the recording is about: figures of Tanach, Tannaim, Rishonim, commentators (Rashi, Or HaChaim, Shelah), other tzaddikim, the Rebbeim's families, chassidim. Every rebbe is also a person with the same id, so a label about a rebbe's life (an HM topic naming a rebbe, a rebbe under a stories branch, his histalkus) gives `person:<rebbe>` and not `rebbe:<rebbe>`. Speakers, collectors and memorial pages are neither. `subjects` rows for persons have facet `person`; the `persons` column of recordings joins `persons`.

## Core hand-off (`ctx.state`)

Each Core stage's docstring is the full list; the keys later stages read:

| Key | Set by | What |
|---|---|---|
| `speakers.of_term`, `speakers.of_author` | speakers | otzer term / HM author → `speaker_id` |
| `speakers.of_class`, `speakers.of_item` | speakers | otzer shiur / HM item → `(speaker_id or None, method)` |
| `speakers.hm_authors`, `speakers.pairs` | speakers | `{speaker_id: [author ids]}`; every candidate (term, author, class, why) |
| `clusters.of_rid`, `clusters.edges` | clusters (of_rid final after class_matches) | rid → cluster_id; every edge `(kind, a, b)` |
| `matches.speaker`, `matches.cands`, `matches.multi_hit` | matches | pre-alignment helpers |
| `series.of_hm_item`, `series.of_otzer_class`, `series.otzer_groups`, `series.links` | series | series membership and the link rows |
| `recordings.piece_methods` | recordings | otzer shiur → piece method |
| `flags.refs` | flags | flag key → every rid the flag names (a pair's both sides) |
| `transcripts.top`, `transcripts.hours`, `transcripts.series_unplaced` | transcripts | the top 100 rows, hours per reason, the unplaced otzer series |
