# texts/

The printed text of the sefarim that classes teach, so that a class can be set beside the line it explains. All of Tanya. Of Torah Or, where each maamar and each class is, without the text.

| Part | What |
|---|---|
| [data/](data/README.md) | `tanya-*.jsonl`: all of Tanya, one row for each paragraph, keyed by the archive's own section ids |
| `data/follow/` | where in Tanya each class is, second by second, from the transcripts: [docs/follow.md](docs/follow.md). Classes that a linked source timed itself are in that source's folder: [../emunas/data/README.md](../emunas/data/README.md) |
| `data/torah_or-*.jsonl`, `data/follow_torah_or/` | Torah Or: where each maamar and page begins, and where its classes are. The text itself is not kept here (owner, 2026-12-24). The likkutei-torah site shows it: [docs/follow-torah-or.md](docs/follow-torah-or.md) |
| `data/likkutei_torah-*.jsonl`, `data/derech_mitzvosecha-*.jsonl`, `data/follow_likkutei_torah/`, `data/follow_derech_mitzvosecha/` | the same for Likkutei Torah and Derech Mitzvosecha, also without their text: [docs/follow-likkutei-torah.md](docs/follow-likkutei-torah.md) |
| `data/rambam-chapters-*.jsonl`, `data/follow_rambam/` | the same for the Rambam's Mishneh Torah, chapter by chapter, for the Yiddish and English classes: [docs/follow-rambam.md](docs/follow-rambam.md) |
| `data/tehillim-chapters.jsonl`, `data/follow_tehillim/` | the same for Tehillim with Rashi, verse by verse, for Reb Chaim Shalom Deitch's classes and a few others: [docs/follow-tehillim.md](docs/follow-tehillim.md) |
| `data/derech_chaim-*.jsonl`, `data/follow_derech_chaim/` | the same for the Mitteler Rebbe's Derech Chaim, whose text comes from a scan and not from Sefaria: [docs/follow-derech-chaim.md](docs/follow-derech-chaim.md) |
| `data/shaar_hayichud_mitteler-chapters.jsonl` | the chapters of the Mitteler Rebbe's Shaar HaYichud. Its text (Neirot, 2023, through Sefaria, which states no license) and the places in it come from a linked source: [../shaarhayichud/docs/ingest.md](../shaarhayichud/docs/ingest.md) |
| [docs/follow-roles.md](docs/follow-roles.md) | which chapters a class is on, and which it only refers to, on every sefer; matches too weak to keep; classes refiled by their transcripts |
| [docs/quoted.md](docs/quoted.md), `data/quoted/`, `scripts/quoted.py` | what every English class reads or quotes from the sefarim here, whatever it is filed under: how, how sure, and how to add a sefer |
| [docs/follow-english.md](docs/follow-english.md) | how English classes are matched on every sefer here: a second transcript by the Hebrew model; what it cost and how accurate it is |
| `data/ratings/` | how hard each text is to learn, rated by AI from its words: all 754 texts of Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, Derech Chaim and the Mitteler Rebbe's Shaar HaYichud. [How](../annotations/docs/runbook.md#ratings-for-texts) |
| `data/links/` | where each chapter, maamar and sicha is on chabad.org and chabadlibrary.org: ids and links, no text |
| [raw/README.md](raw/README.md) | how to download it again |
| `source.json` | the npm package the text comes from: its version, pinned, and the hash of its file |
| `scripts/update.py`, `scripts/carry.py`, `scripts/carry_check.py`, `scripts/test_carry.py` | a new version of the package: take it and move every place into it, with a score: [docs/package.md](docs/package.md) |
| `scripts/fetch.py`, `scripts/package.py`, `scripts/build.py`, `scripts/link_*.py`, `scripts/toc.py` | the download, reading the package, the text, the links, the tables of contents |
| `scripts/build_maamarim.py`, `scripts/torah_or_parts.py`, `scripts/test_maamarim.py` | Torah Or cut into maamarim by chabad.org's contents, its tests. `rambam_parts.py`: the Rambam's halachos and their ids. `tehillim_parts.py`: the five books of Tehillim. `derech_chaim_parts.py`: the introduction and the chapters of Derech Chaim |
| `scripts/books.py` | what the matching knows of a book: its chapters, its classes, the version of its text |
| `scripts/follow.py`, `scripts/follow_build.py`, `scripts/test_follow.py` | the matching, its build, its tests |

**Source and license.** Sefaria's copy of the Kehot edition, through the npm package [seforim-offline](https://www.npmjs.com/package/seforim-offline), © Kehot Publication Society, under CC-BY-NC: it may be used with credit, not commercially. The Rambam is Torat Emet's edition, also CC-BY-NC, and its introduction Wikisource's, CC-BY-SA. The verses of Tehillim are in the public domain, and its Rashi is Sefaria's own edition, CC0. Derech Chaim is not from Sefaria: the package read it from a scan of the Kehot edition of 2012, which says that all rights are reserved. The owner decided on 2026-12-22 that such texts may be kept here while the sites stay non-commercial ([annotations/docs/plan.md](../annotations/docs/plan.md), decision 5). Any page that shows it must credit the edition (`copyright` in `data/manifest.json`, or `edition` of a section) and Sefaria, or say that the text was read from a scan (`source` `scan`).

**The text of every other sefer: chabad.org first, chabadlibrary.org second.** (Torah Or, Likkutei Torah and Derech Mitzvosecha are also on Sefaria; Torah Or is taken from there for now, owner 2026-12-24.) Both are under copyright and only ids and links are kept here. If permission comes, the text can be fetched by those ids and put beside our own section and piece ids, with nothing to match again. Where the ids are:

| What | Where | State (2026-12-22) |
|---|---|---|
| Tanya | `data/links/tanya.jsonl` | all 119 chapters on both sites, and 13 pieces of Kuntres Acharon |
| Likkutei Torah, Torah Or, Derech Mitzvosecha | `data/links/early.jsonl` | 270 of their 288 maamarim, 198 of them on both sites; every parsha; 19 of 20 mitzvos. chabadlibrary lists these two sefarim by column, so `+daf` and `+first_page` lead to the column where classes say the maamar starts, or to the parsha's first page |
| Siddur Im Dach, most of Or HaTorah, Maamarei Admur HaZaken | nowhere yet | on neither of the two sites |
| The Maharash, the Rashab and the Rayatz | `data/links/later.jsonl` | Ayin-Beis complete (44 maamarim), Kuntres Umaayan (28) and Heichaltzu (32) complete, 7 of 10 maamarim of the Maharash, 2 of 57 of the Rayatz |
| Samach-Vav | the printed page and PDF page of each maamar on HebrewBooks, in [hebrewbooks/data/](../hebrewbooks/README.md) | on neither of the two sites. No links to its pages until HebrewBooks agrees |
| Sefer HaMaamarim of the Rashab; HaAvodah, HaTefillah, Etz HaChaim | nowhere yet | on neither of the two sites |
| Likkutei Sichos and the Rebbe's maamarim | `data/links/rebbe.jsonl` | Likkutei Sichos 210 of 223 sichos and all 36 volumes; the 168 maamarim classes learn from Melukat, all; his other maamarim 145 of 261, most of the rest from 5736–5745, years the sites barely have |
| What `unified/` had linked before | `data/links/pieces-01.jsonl`, from `ext_refs` in [unified/data/pieces/](../unified/data/README.md) | the 194 no other file has |
| The whole tables of contents, matched to a recording or not | [chabadorg/](../chabadorg/README.md) (11 books), [chabadlibrary/](../chabadlibrary/README.md) | complete for the books captured |

In all, 869 of the 1,266 maamarim and sichos have a link, 812 of them to chabad.org, and they hold 6,249 of the 9,477 recordings counted under one. About 2,900 of the other recordings are of sefarim that neither site has. `conf` is `likely` in 58 of the 1,247 rows: those wait for a person. Mistakes in our own data that the matching brought up, how each was fixed and what is still open: [docs/data-errors.md](docs/data-errors.md).

**Used by** `annotations/scripts/source_text.py`, which finds the chapter a class reads from the words said and gives it to the agent that reads the transcript; and by the Tanya, likkutei-torah, derech-mitzvosecha, rambam and reb-chaim-shalom mini-sites, to follow along with the text ([docs/follow.md](docs/follow.md)).
