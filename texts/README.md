# texts/

The printed text of the sefarim that classes teach, so that a class can be set beside the line it explains. Tanya so far.

| Part | What |
|---|---|
| [data/](data/README.md) | `tanya-*.jsonl`: all of Tanya, one row for each paragraph, keyed by the archive's own section ids |
| `data/links/` | where each chapter, maamar and sicha is on chabad.org and chabadlibrary.org: ids and links, no text |
| [raw/README.md](raw/README.md) | how to download it again |
| `scripts/fetch.py`, `scripts/build.py`, `scripts/link_*.py`, `scripts/toc.py` | the download, the text, the links, the tables of contents |

**Source and license.** Sefaria's copy of the Kehot edition, © Kehot Publication Society, under CC-BY-NC: it may be used with credit, not commercially. The owner decided on 2026-12-22 that such texts may be kept here while the sites stay non-commercial ([annotations/docs/plan.md](../annotations/docs/plan.md), decision 5). Any page that shows it must credit Kehot and Sefaria.

**The text of every other sefer: chabad.org first, chabadlibrary.org second.** Both are under copyright and only ids and links are kept here. If permission comes, the text can be fetched by those ids and put beside our own section and piece ids, with nothing to match again. Where the ids are:

| What | Where | State (2026-12-22) |
|---|---|---|
| Tanya, by chapter | `data/links/tanya.jsonl` | all 119 chapters, both sites |
| Maamarim and sichos | `data/links/pieces-01.jsonl`, from `ext_refs` in [unified/data/pieces/](../unified/data/README.md) | 429 of 1,266: 334 on chabad.org, 152 of them on both, and 95 on chabadlibrary only. Melukat 153 of 160 |
| The Maharash, the Rashab and the Rayatz | `data/links/later.jsonl` | Ayin-Beis complete (43 maamarim), Kuntres Umaayan (28) and Heichaltzu (32) complete, 7 of 11 maamarim of the Maharash, 2 of 60 of the Rayatz |
| Samach-Vav | the printed page and PDF page of each maamar on HebrewBooks, in [hebrewbooks/data/](../hebrewbooks/README.md) | on neither of the two sites. No links to its pages until HebrewBooks agrees |
| Sefer HaMaamarim of the Rashab; HaAvodah, HaTefillah, Etz HaChaim | nowhere yet | on neither of the two sites |
| The whole tables of contents, matched to a recording or not | [chabadorg/](../chabadorg/README.md) (11 books), [chabadlibrary/](../chabadlibrary/README.md) | complete for the books captured |

Being joined now: Likkutei Sichos (220 pieces, none linked, though chabad.org's 1,262 sichos are captured), Derech Mitzvosecha (75 mitzvos captured), Hayom Yom (385 days), and most of Sefer HaMaamarim (12 of 209).

**Used by** `annotations/scripts/source_text.py`, which finds the chapter a class reads from the words said and gives it to the agent that reads the transcript.
