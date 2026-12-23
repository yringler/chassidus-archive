# files/: the transcripts in R2

One row per transcript file, written by `scripts/store.py`; the transcripts themselves are in R2, not here ([../../docs/storage.md](../../docs/storage.md)). One dataset per source: `files/<src>/` with a `manifest.json` and shards in the format of `../../../unified/data/README.md`, key `n`. `<src>` is `rid` (HM and otzer), `yt`, `cn`, `gu`, `ba`, `mg`, `zi` or `yk`. A source has no folder until its first transcript is packed.

**A recording can have several rows**: one per model and settings, and `partial` rows for test runs over its first minutes. For "the transcript of this recording" take rows with `partial` false and `uploaded` set.

| Column | What |
|---|---|
| `n` | serial number within the source, in the order packed; never reused, rows are only added |
| `key`, `qid` | the recording, as in [../README.md](../README.md#keys) |
| `r2_key` | the file's key in R2; public address = `https://chassidus.torahlearningtools.com/` + it |
| `bytes`, `sha256`, `md5` | of the packed file, exactly as stored and served (`md5` is R2's ETag) |
| `content_id` | first 16 hex digits of the SHA-256 of the text before compression |
| `model` | model repository `@` the first 7 characters of its revision |
| `settings` | the runner's settings id, e.g. `fp16-beam5-b16-vad-repair` |
| `lang` | the language the model was told to write: `he`, `yi`, `en` |
| `made` | when it was transcribed (UTC) |
| `audio_s` | seconds of audio read (hours = `audio_s` / 3600) |
| `covers` | the stretch read, `[from, to]` in seconds of the recording |
| `partial` | true when only the first part of the recording was read |
| `recording_s` | the recording's length in the catalogs (`scripts/sources.py`), null when none |
| `audio_bytes`, `audio_sha256` | the audio file that was heard; null only when `partial` |
| `words` | words in the transcript |
| `loop_s` | seconds in segments that repeat themselves or the one before |
| `flags` | `loops`, `length_differs`, `size_differs`, `speech_without_text`, `words_without_times`, `not_in_catalog`, `audio_not_identified` ([../../docs/storage.md](../../docs/storage.md), "What `pack` checks") |
| `uploaded` | when its size and checksums were confirmed in R2 (UTC); null while it waits |
