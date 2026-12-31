# resync/data

`checks/<source>.jsonl`: one line per check that could read the source, oldest first, written by `scripts/resync.py check`. `<source>` is an `id` of `../sources.json`. A check that failed writes nothing. One file a source, so runs in different places do not conflict.

| Field | Meaning |
|---|---|
| `checked` | When (UTC) |
| `new` | Items the listing has and the committed data does not. Audio only for Drives and Otzer; Zichronos without old recordings posted again (same title, length within 2 seconds). Not yet compared by audio, so some may be copies of what the archive has |
| `floor` | `true`: there are at least that many |
| `months` | The new items by the source's own date, where it gives one |
| `examples` | Up to 3 titles, as found (third-party text) |
| `empty_since` | When the check before this one found nothing: its day. The source's clock runs from it |
| `baseline` | The scrape point of the committed data it was compared with |
| `seconds` | How long it took |

## heard/

`heard/<date>.jsonl`, one line per new class that `scripts/listen.py read` read: `qid`, `title`, `speaker_id`; `read_by` (the language of the model whose transcript was read); `why` (the lines to decide on, [../docs/listen.md](../docs/listen.md)); `catalog` (what the data said at the time); `sefer` (up to three: `book`, `sec` the chapter most is read from, `s` and `sec_s` seconds read, `score`); `opening` (the rules' answers, `{}` when another language's model wrote the transcript); `copies`; `compared` (how many recordings it was compared with).

## no_text.json

`recordings`: `{qid: reason}`, the ones that cannot give a transcript. `listen.py queue` skips them.
