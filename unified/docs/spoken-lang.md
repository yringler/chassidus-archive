# Spoken language of a recording (`spoken_lang`, `spoken_lang_method`)

Data-gaps gap 14 (`../../sites/docs/integration-todo.md`). Rule: `scripts/spoken_lang.py` (tests `scripts/test_spoken_lang.py`), called by the `recordings` stage before it applies `overrides/language.json`. Counts: `data/summary.json` `facts` `spoken_lang_*` and `recordings_spoken_lang`.

**Before:** `spoken_lang` was null on all 35,149 recordings; only a hand decision could set it, and none had. `lang` is each site's own label and stays as it was.

## What the sources say

- **Otzer** tags every class with one of three `oz_lang` terms, אידיש, לשון הקודש and אנגלית: the language the class is taught in. That is a source fact about speech, so it is taken as is (`otzer_lang`): `yi`, `he`, `en`.
- **HM** files every item under a library: the English Library (category 1), אידיש (96) and לשון קודש (378). The English Library holds the classes given in English, so an item only there is `en` (`hm_library_en`). But the אידיש library is not Yiddish alone. HM's לשון קודש library has 2 categories and no item at all, and teachers whose otzer classes are tagged לשון הקודש have their HM classes in אידיש: Reb Chaim Shalom Deitch (otzer: 1,245 לשון הקודש, 68 אידיש; HM: 303 in אידיש), Reb Zushe Alperovitz (271 לשון הקודש; HM 4 in אידיש), Reb Mendel Wechter, Reb Asher Farkash. So HM `yi` means "not English" and gives no language.
- **The same audio on both sites.** An HM item matched at tier A to otzer files (`matches/`, the same recording) takes their otzer label when they agree (`otzer_match`).
- **R' Yoel Kahn's chazaras** (`genre:chazara`, speaker 8) with none of these are `yi` by the owner's word (`owner_default`, 2026-12-23); 50 rows rest on it after the audio, which wins over it.
- Nothing else gives a language: HM items have no language field of their own, and titles are not read.

## Counts [V]

| `spoken_lang_method` | rows | `spoken_lang` |
|---|---|---|
| `otzer_lang` | 8,796 | `he` 4,975, `yi` 3,812, `en` 9 |
| `hm_library_en` | 6,180 | `en` |
| `otzer_match` | 2,067 | `yi` 2,063, `he` 4 |
| null | 18,106 | HM items in the אידיש library with no tier-A otzer match (17,930), 175 otzer files whose class has no language term, 1 HM item with no category |

**After:** 17,043 of 35,149 rows (48%) have a spoken language: `en` 6,189, `he` 4,979, `yi` 5,875. The Rebbe's own recordings (speaker 87, 5,958 rows, all in HM's אידיש library) stay null: nothing in the data says which are Yiddish and which Hebrew.

Examples: Reb Yoel Kahn (8) has 1,805 `yi` and 383 `he` otzer classes by `otzer_lang`, 1,078 HM items `yi` by `otzer_match`, 2,619 HM items null. Reb Fishel Oster (60): 381 English Library items `en`, 309 אידיש-library items null.

## What it can get wrong

- Otzer's tag is the uploader's. The tier-A pairs agree with HM's library 2,074 times out of 2,080 (אידיש ↔ HM אידיש); the other 6 are otzer לשון הקודש ↔ HM אידיש, which fits HM's mixed library but was flagged `lang_conflict` because a לשון הקודש tag on a teacher known for Yiddish is suspect. Four HM items take `he` from them (rids 2412–2414, Reb Yechezkel Sofer, מחיית עמלק; 5676, Reb Yoel Kahn, ונחה עליו תשי"ד #5). The review rows `language` (6) and `language_series` (29, every לשון הקודש otzer series of a teacher with such a conflict) ask the owner; a decision in `overrides/language.json` replaces the rule's value (`spoken_lang_method` `override`).
- An English Library item could be a Yiddish class filed there for its English title. None was seen, and none was checked against the audio.
- No row was listened to. Accuracy beyond the agreement above is not measured.

The sites' `l` column was already `spoken_lang` when set, else the label; it now changes only on the 4 `he` HM rows (`yi` → `he`).

## The audio (2026-12-22)

The language heard in each recording's audio (`../../transcripts/`, [its method and calibration](../../transcripts/docs/language.md)) now replaces the rules above wherever the audio labelled the recording (owner, 2026-12-21: audio wins), applied last in `scripts/spoken_lang.py` `apply_audio` by the shared rule `../../transcripts/scripts/lang_apply.py`. Methods `audio_lid`, `audio_tiebreak`, `audio_lid_v3`. Two exceptions: an `override` in `overrides/language.json` (an owner's decision) still wins, and where otzer's own term says Yiddish (`otzer_lang`, or `otzer_match` on an HM item) and the audio says Hebrew the row keeps its value and is flagged `spoken_lang_held`, because a teacher reading a maamar in Lashon Kodesh and explaining it in Yiddish can sound Hebrew in short windows; transcripts of several stretches will settle those. The value before the audio stays in `spoken_lang_catalog` / `spoken_lang_catalog_method`. 2026-12-23 (after HM's runs `lid-g03`, `lid-g04` and `lid-c01`, and the niggun rule below): HM 14,932 new, 7,551 agree, 58 overridden, 38 held, 1,837 niggunim, 1,762 open; otzer 162 new, 8,086 agree, 19 overridden, 3 held. The 102 otzer rows held at first were settled by full transcripts (`transcript_he_yi`: 98 Yiddish, 1 Hebrew, 3 open). The input `tr_lang` makes the next HM round a rebuild with `--accept-inputs`.

## Every class (2026-12-30)

Rows still open take the answer of `../../transcripts/scripts/settle_open.py` ([how](../../transcripts/docs/language.md#settled)): methods `transcript_words`, `transcript_excerpts`, and the estimates `same_recording`, `audio_and_teacher`, `teacher_language`. Farbrengen tracks whose title says they are singing join the niggunim (`none_niggun`) without `genre:niggun`.

## Niggunim (2026-12-22)

**Owner's decision: a niggun has no spoken language.** A row whose genres include `genre:niggun` and no genre of speech (`../../transcripts/scripts/lang_apply.py` `is_niggun`; `genre:rebbe_voice` is not a genre of speech) gets `spoken_lang` null and `spoken_lang_method` **`none_niggun`**, whatever the audio or HM's English library says; an `override` in `overrides/language.json` still wins. The library's value stays in `spoken_lang_catalog`, the audio's reading in `../../transcripts/data/lang/`. 1,837 HM rows (141 hours); 1,047 of them had a language before (en 846, of them 606 `hm_library_en`; yi 182; he 19). They are counted apart from the open rows (`spoken_lang_audio_hm_niggun`). Talks filed among the niggunim are lectures (`genre:drasha`, `audio_kind` `talk`, 38 rows) and keep a language; HM's topic ניגונים no longer gives `genre:niggun` (it says what an item is about), and four shiurim HM filed in a niggun folder have their genre fixed in `overrides/recordings.json`. The list and the checks: [../../transcripts/docs/language.md](../../transcripts/docs/language.md#niggunim-no-spoken-language).

After (with `lid-c01`): `spoken_lang` en 5,521 (was 6,370), he 5,358 (5,371), yi 20,966 (21,146). The sites' `l` (the spoken language, else the source's label) is null on these rows too, so the language pages and filters no longer list songs under a language.
