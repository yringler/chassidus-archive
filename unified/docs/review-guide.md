# Review guide

The review queue is `data/review/`, one row per open question. Each row names its `kind`, `priority` (1 first), the `refs` it is about, a `question`, the `evidence`, a `suggested` decision (JSON, or null), and the file and key to answer it with (`override_file`, `override_key`). Counts per kind are in `data/summary.json` under `review`.

## How to answer a row

1. Read the question and evidence. Open the refs in `data/recordings/` (by `rid`) or `data/speakers/`, and listen if you need to.
2. Add one line to the `decisions` list of the row's `override_file`, with the row's `override_key` as `key`:

   ```json
   {"key":"<override_key>","decision":<your decision>,"by":"<your name>","note":"<why, or \"\">"}
   ```

   Keep one decision per line, and each key once per kind. A file stays under 40 KB; when it would not, start `<kind>-02.json`.
3. Rebuild with `python3 -I scripts/build.py`, then check with `python3 -I scripts/verify.py`. The row leaves the queue. A decision that names a missing id fails the build. One that no longer changes anything comes back as a `stale_override` row: delete it from the override file.

You can draw rows to review with `scripts/sample.py`, for example `python3 -I scripts/sample.py review any 20 1 --where kind=match_multi_hit`.

## Each kind

| kind | priority | Question | How to decide | File, key, decision |
|---|---|---|---|---|
| `speaker_ambiguous` | 1 | An otzer speaker matches more than one HM author | Compare the classes' subjects and dates with each author's items. If it is one of them, say which; if the classes are split between them, answer the `attribution` rows instead | `speakers.json`, `otzer_term:<id>`, `{"hm_author_ids":[<id>]}` |
| `speaker_hm_duplicate` | 1 | Two HM authors have the same Hebrew name | One person filed twice → `"merge"`; two people (father and son, namesakes) → `"separate"` | `speakers.json`, `hm_authors:<a>,<b>`, `"merge"` or `"separate"` |
| `speaker_no_match` | 2 | An otzer speaker has no HM author | Look for the person under another spelling in HM's author list. None → `[]` (otzer-only). Never merge on the surname alone | `speakers.json`, `otzer_term:<id>`, `{"hm_author_ids":[]}` or the ids |
| `speaker_strong_check` | 3 | Confirm a merge made on one spelling variant | Same person → keep the suggestion; otherwise `[]` or the right id | `speakers.json`, `otzer_term:<id>`, `{"hm_author_ids":[..]}` |
| `attribution` | 1–2 | A recording names a different speaker in its filename, ID3 or slug, or identical files are credited to two speakers | Listen to the opening, or check the other site's copy. Set the speaker's `speaker_id` from `data/speakers/`; `null` means unknown | `attributions.json`, `otzer_class:<id>` or `hm_item:<id>`, `{"speaker_id":<id or null>}` |
| `match_class` | 2 | An otzer class's files are tier-B matches to an HM category | Check that the class's files and the HM items have the same titles, order and lengths (otzer about 3 s shorter). Right → accept the suggestion, with `part_offset` if otzer's part 1 is HM's part k+1; wrong → `"reject"` | `matches.json`, `class:<id>`, `{"hm_category_id":c,"part_offset":k}` or `"reject"` |
| `match_file` | 2 | One otzer file outside any class is a tier-B match | Same checks on the one file | `matches.json`, `file:<media_id>`, `{"hm_item_id":n}` or `"reject"` |
| `match_multi_hit` | 1–2 | Several otzer files match one HM recording | Usually one is right and the rest are a different part, or the same upload twice. Reject the wrong ones; the row's key is the weakest file, and other files get their own `file:` lines | `matches.json`, `file:<media_id>`, `"reject"` |
| `language` | 2 | otzer says לשון הקודש but HM files the recording under Yiddish | Listen to a minute: give the language spoken | `language.json`, `rid:<rid>`, `"yi"`, `"he"` or `"yi+he"` |
| `language_series` | 2 | The same question for a whole otzer series of a speaker with such conflicts | Listen to two or three classes. One decision covers every recording in the series; a `rid:` decision overrides it for one recording | `language.json`, `ser:<ser_id>`, `"yi"` |
| `cluster_near` | 3 | Two recordings on one site have the same title words, numbers and length | Same recording → `"confirm"`; different (another year, another part) → `"split"` | `clusters.json`, `pair:<a>,<b>`, `"confirm"` or `"split"` |
| `cluster_near_weak` | 3 | The same, but only the length and some title words agree | Usually different: `"split"` unless the titles name the same piece and year | `clusters.json`, `pair:<a>,<b>` |
| `possible_mislabel` | 3 | One recording seems to be filed in two places with different labels | Decide whether they are the same recording (`"confirm"` or `"split"`), and note which place is right in `note` | `clusters.json`, `pair:<a>,<b>` |
| `label_needs_review` | 3 | The one-time LLM mapping put a label on a subject with low confidence | Right → the suggested sid; wrong → the right sid, a list of sids, `"ignore"`, or a new concept | `subjects.json`, `lk:<label key>`, a sid, a list, `"ignore"` or `{"sid","label_he","label_en",...}` |
| `unmapped_label` | 3 | A source label maps to no subject | As above | `subjects.json`, `lk:<label key>` |
| `hemshech_source_diff` | 2 | *(pipeline d1-7)* An external source (the Kehot מפתח via the hebrewbooks crosswalk, or chabadlibrary's Ayin-Beis list) differs from our hand-made hemshech list: an entry whose occasion, order or extent differs, a מפתח row no entry references (`toc:<n>`), or a chabadlibrary maamar our list lacks (`cl:<id>`) | Check the maamar in the sefer. If the source is right, edit the entry (or add one) in `data/vocab/hemshechim.json` by hand; a rebuild refiles the pieces. The row is recomputed every build and goes away once the sources agree. The מפתח rows are read through the hand-made `../hebrewbooks/data/vocab_crosswalk.json`, which may need the same edit. No override accepts a difference. [docs/external-sources.md](external-sources.md) | `data/vocab/hemshechim.json`, `hemshech:<h>/<entry or toc:n or cl:id>` |
| `stale_override` | 2 | A decision no longer changes anything | Delete the line from the file it names | the file named |

The subject vocabulary itself (works, parshiyos, calendar, rebbes, genres, topics, persons) is edited in `data/vocab/`, not in an override. See `docs/llm-label-mapping.md` for the topic and person rules.

## One example decision per override file

```json
// speakers.json: otzer's Boruch Wilhelm is not any HM author (row speaker_no_match, term 587)
{"key":"otzer_term:587","decision":{"hm_author_ids":[]},"by":"reviewer","note":"no HM author of that name; the other Wilhelms are different people"}

// attributions.json: two identical files credited to different speakers; HM item 5252 is by speaker 12
{"key":"hm_item:5252","decision":{"speaker_id":12},"by":"reviewer","note":"announced at 0:05"}

// subjects.json: a topic label belongs to one consolidated topic
{"key":"lk:344892689404","decision":"topic:yiras_shamayim","by":"reviewer","note":"יראת שמים = יראת השם"}

// matches.json: class 6542 is HM category 32297 part for part; file 6201 is not HM 5874
{"key":"class:6542","decision":{"hm_category_id":32297,"part_offset":0},"by":"reviewer","note":"titles and lengths agree"}
{"key":"file:6201","decision":"reject","by":"reviewer","note":"6208 is HM 5874; 6201 is the next part"}

// clusters.json: otzer files 6110 and 7253 are one upload twice
{"key":"pair:1006110,1007253","decision":"confirm","by":"reviewer","note":"same audio"}

// language.json: the Torah Or series labelled לשון הקודש is spoken in Yiddish
{"key":"ser:1002207","decision":"yi","by":"reviewer","note":"listened to 3 classes"}
```

These are illustrations of the format, not decisions taken: the speaker id 12 and the notes are made up. Comments (`//`) are not allowed in the files.
