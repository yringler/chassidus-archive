# texts/

The printed text of the sefarim that classes teach, so that a class can be set beside the line it explains. Tanya so far.

| Part | What |
|---|---|
| [data/](data/README.md) | `tanya-*.jsonl`: all of Tanya, one row for each paragraph, keyed by the archive's own section ids |
| [raw/README.md](raw/README.md) | how to download it again |
| `scripts/fetch.py`, `scripts/build.py` | the download and the build |

**Source and license.** Sefaria's copy of the Kehot edition, © Kehot Publication Society, under CC-BY-NC: it may be used with credit, not commercially. The owner decided on 2026-12-22 that such texts may be kept here while the sites stay non-commercial ([annotations/docs/plan.md](../annotations/docs/plan.md), decision 5). Any page that shows it must credit Kehot and Sefaria.

**Used by** `annotations/scripts/source_text.py`, which finds the chapter a class reads from the words said and gives it to the agent that reads the transcript.
