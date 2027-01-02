# texts/data

`manifest.json` lists the files of each text, with its source, version, license and copyright line; `package`, the npm package and version it is from; and `text_id`, a hash of the text that changes with any word.

`tanya-01.jsonl` … `tanya-06.jsonl`, in the order of the book. 1,578 rows, one for each paragraph as Sefaria divides it:

| Field | Meaning |
|---|---|
| `work` | the archive's work id (`unified/data/vocab/works.json`): `tanya/likkutei_amarim`, `tanya/shaar_hayichud`, `tanya/igeres_hateshuva`, `tanya/igeres_hakodesh`, `tanya/kuntres_acharon` |
| `section` | the chapter or siman, as in the archive's `sec:<work>:<section>` ids. The introduction to Shaar HaYichud is `חינוך_קטן` |
| `p` | the paragraph's number in the chapter, from 1. It is Sefaria's division, not Kehot's |
| `id` | the line's permanent id in the package. It stays when the line is edited or gets another number |
| `text` | the text with its points, on one line |
| `breaks` | only in a paragraph that opens with the heading הגהה: the character after which a new line of print begins. Derived from `text` by that word alone (`breaks` in `scripts/package.py`), because the package does not say where lines of print end. It finds 22 of the 23 breaks Sefaria marks; the other is in the opening of Kuntres Acharon |

**Torah Or's text is not here** (owner, 2026-12-24): `scripts/build_maamarim.py` makes it in `work/torah_or.jsonl`, which git ignores, with `id` and the other fields of Tanya. There `work` is `torah_or`; `section` is `<parsha>/<n>`, the n-th entry of that parsha in chabad.org's contents, and `<parsha>_hosafos/<n>` in the supplements (הוספות), which is not one of the archive's `sec:` ids; and `p` is the paragraph's number in the maamar, by Sefaria's division. `text_id` in `manifest.json` is a hash of it.

`torah_or-maamarim.jsonl`, one row for each maamar or biur:

| Field | Meaning |
|---|---|
| `work`, `section` | as above |
| `part_he`, `part_en` | the parsha or part it is in, for readers: `ויחי, הוספות`, `Vayechi, Supplements` (`NAMES` in `scripts/torah_or_parts.py`) |
| `title_he`, `chabadorg_aid` | its title and id in chabad.org's contents |
| `sids` | the archive's ids for it (`piece:…`), from `links/early.jsonl`. Most biurim have none |
| `sefaria_from`, `sefaria_to` | its first and last paragraph in that parsha on Sefaria, as `chapter:paragraph` |
| `paras`, `chars` | how long it is |
| `opens` | its first 60 characters |
| `likeness` | 0 to 1: the share of the title's words that the paragraph opens with |
| `method`, `conf` | `toc_order+opening_words`: derived, by the rule in [../docs/follow-torah-or.md](../docs/follow-torah-or.md); `read`: set by reading, where the rule was wrong. `sure`, or `likely`: a person should look |

`torah_or-pages.jsonl`, one row for each column of the Vilna print, as Sefaria marks it: `section` and `p`, the paragraph it begins in; `at`, the character of that paragraph; `page` (`לג,ב`).

`ratings/<book>.jsonl`, one row for each chapter or maamar that is rated, in the order of the book. **Made by AI** from the printed words, and checked by no person ([how, and how far two readers agree](../../annotations/docs/plan.md#ratings-of-the-texts-2026-12-31)). It describes the text, never a class on it:

| Field | Meaning |
|---|---|
| `sec` | `<work>:<section>`, as in `follow*/` |
| `background`, `complexity`, `kabbalah` | 1 to 3; 3 is the hardest, or the most Kabbalah |
| `explained` | 1 to 3, how far the text opens up its own terms; **3 is the easiest**. Never add the four into one score |
| `from` | `text`: read from the printed text |
| `text` | a hash of the words that were rated. When it differs from the hash of the text now (`text_id` in `scripts/books.py`, over the chapter's paragraphs), they have changed since |
| `instructions`, `model`, `date` | what the reader was told, who it was, and when |

`links/*.jsonl`, one row for each of the archive's ids that has a page online. No text. An id is in one file only: `tanya.jsonl`, `early.jsonl` (the Alter Rebbe to the Tzemach Tzedek), `later.jsonl` (the Maharash to the Rayatz), `rebbe.jsonl` (the Rebbe), and `pieces-*.jsonl` (what `unified/` had already linked and no other file has):

| Field | Meaning |
|---|---|
| `sid` | the archive's id: `sec:<work>:<section>` or `piece:…` |
| `text_url`, `text_src` | the page to send a reader to, and the first place to take the text from if permission comes: chabad.org |
| `chabadorg_aid`, `chabadorg_book` | the article and its book. For Tanya: Tanya Hashalem (3819651) for part I, Lessons in Tanya (6237) for the rest |
| `chabadorg_lessons_aid` | Tanya only: the same chapter in Lessons in Tanya, with its translation and explanation |
| `chabadlibrary_id`, `chabadlibrary_url` | the second choice |
| `sefaria_ref` | Tanya only: Sefaria's reference, the source of the text here |
| `method` | the rule that joined it, explained in the script that wrote the file. `toc_number`: by the number in the table of contents of each site |
| `conf` | `sure`, or `likely`: a person should look |
| `note` | null, or a few words |

`follow/`: where in Tanya each class is. How it is made and how far to trust it: [../docs/follow.md](../docs/follow.md). `manifest.json` has the counts, the scores that make a stay sure, and the files.

`follow/classes-*.jsonl`, one row for each class with a transcript that can be matched:

| Field | Meaning |
|---|---|
| `qid` | the recording, as in `transcripts/data/` (`cn:…`, `rid:…`, `yt:…`) |
| `status` | `timed`: it has sure places. `none`: it has none. `unusable`: the transcript is too poor to try |
| `lang` | the language spoken |
| `by` | the model whose transcript was matched, when it is not that of the language spoken: `he` for an English class ([../docs/follow-english.md](../docs/follow-english.md)). Absent in the others |
| `content_id` | the transcript the times come from |
| `audio_url`, `audio_sha256`, `audio_s` | the file that was timed. Another copy of the class may start earlier or later, so use the times with this file only |
| `first` | the second of the first sure reading, or null |
| `read_s` | seconds of sure reading in all. The rest is explanation, or anything else |
| `visits` | how many rows it has in `visits-*.jsonl`, sure or not |
| `chapters` | the chapters with a sure place, in the order he comes to them: `sec` (`<work>:<section>`), `paras` (how many paragraphs), `p0` and `p1` (the first and last), `s` (from which second), `read_s` (seconds of sure reading there), `role`: `main`, the class is on it; `runs_on`, it is on the chapter before or after and goes on into this one or finishes it first; `turns_to`, it only refers to it, and no page lists it there. The rule: [../docs/follow-roles.md](../docs/follow-roles.md) |
| `catalog_agrees` | whether one of them is the chapter the catalogs give; null when they give none, or nothing was found |

`follow/visits-*.jsonl`, one row for each stay of a timed class on a paragraph, in order of time:

| Field | Meaning |
|---|---|
| `qid` | the class |
| `s`, `e` | seconds: its first reading begins, its last ends |
| `sec`, `p` | the paragraph: `work:section` and `p` of `tanya-*.jsonl` |
| `sure` | whether a page may show it. The others are kept for study |
| `score` | how strong its best match is |
| `reads` | `[from second, to second, first character, last character]` of the paragraph's `text`, counted from 0, the last one not included |
| `kept` | only after a change of the text: the lowest share of a reading's letters that was still there when it was moved ([../docs/package.md](../docs/package.md)) |

`follow/held-*.jsonl`, only when there are any: readings that could not be moved surely into a new version of the text and wait for a new match. `qid`, `s`, `e`; `id`, the line they were in; `sure`, as it was; `score`, the best place found.

`follow_torah_or/`: the same two tables for the classes on Torah Or, with `sec` = `torah_or:<parsha>/<n>`. The likkutei-torah site shows it: [../docs/follow-torah-or.md](../docs/follow-torah-or.md). `text_id` in its `manifest.json` names the text its characters count in, and is the `text_id` of `torah_or` in `manifest.json` here.

`likkutei_torah-maamarim.jsonl` and `-pages.jsonl`, `derech_mitzvosecha-maamarim.jsonl` and `-pages.jsonl`, and the folders `follow_likkutei_torah/` and `follow_derech_mitzvosecha/`: the same tables for these two sefarim, whose text is not here either ([../docs/follow-likkutei-torah.md](../docs/follow-likkutei-torah.md)). What differs:

- `section` is `<part>/<n>` as in Torah Or, or `<part>/c<n>` for a chapter of Sefaria's that is not in chabad.org's contents. In Derech Mitzvosecha it is a mitzvah (`tzitzis`), or `<part>/<chapter>` in the four parts that are cut.
- `method` may also be `sefaria_chapter` or `sefaria_part`: Sefaria's own division, with nothing looked for. Then `likeness` is null.
- `sids` are a mitzvah's `sec:` ids in Derech Mitzvosecha. All the chapters of האמנת אלקות have the same one, and so do those of שורש מצות התפלה.

`rambam-chapters-*.jsonl` and `follow_rambam/`: the Rambam's Mishneh Torah, whose text is not here either ([../docs/follow-rambam.md](../docs/follow-rambam.md)). One row a chapter, with `work`, `section`, `part_he`, `part_en`, `title_he`, `sids` and `paras` as above. What differs:

- `section` is `<book>/<halachos>/<chapter>` (`zemanim/shabbos/3`), or `hakdamah/<text>` for the four texts of the introduction. The names are the addresses on the rambam site.
- `edition` is there only when the text is not from the edition that `manifest.json` gives for the book: `title`, `he`, `license`, `copyright`. The introduction is Wikisource's.
- There is no `method`: the chapters are Sefaria's own.

`tehillim-chapters.jsonl` and `follow_tehillim/`: Tehillim with Rashi, whose text is not here either ([../docs/follow-tehillim.md](../docs/follow-tehillim.md)). One row a chapter, with the same fields. `section` is `<sefer>/<chapter>` (`sefer_1/23`), as in the addresses on the reb-chaim-shalom site. A paragraph (`p`) is a verse, or one comment of Rashi's on the verse before it. `verses` has the paragraph of each verse, in order: `[1, 4]` says that verse 1 is paragraph 1, that 2 and 3 are Rashi on it, and that verse 2 is paragraph 4.

`derech_chaim-chapters.jsonl`, `derech_chaim-pages.jsonl` and `follow_derech_chaim/`: Derech Chaim, whose text is not here either ([../docs/follow-derech-chaim.md](../docs/follow-derech-chaim.md)). One row for the introduction (`section` `hakdamah`) and for each of chapters 1 to 16 (`section` `1` … `16`), with the same fields. A paragraph (`p`) is a sentence of the print. In `derech_chaim-pages.jsonl`, column `page` begins at character `at` of paragraph `p`. `source` in `manifest.json` is `scan`: the text is not Sefaria's.

`version_he` in `manifest.json` is the name of the edition in Hebrew. `maamarim` there is a list when the table is in several files.

`shaar_hayichud_mitteler-chapters.jsonl`: Shaar HaYichud, one row a chapter with the same fields, made by `shaarhayichud/scripts/text.py` from the package of a linked source. A paragraph is a line of that source, with its permanent id. The places are in [../../shaarhayichud/data/follow/](../../shaarhayichud/data/README.md).

`follow/model-he.json`, `follow/model-yi.json`: how each printed letter comes out in the transcripts, and how often common words are said. Used for the other books too.

`quoted/`: what the English classes read or quote, in every sefer here ([../docs/quoted.md](../docs/quoted.md)). `manifest.json` has the counts, the version of each text, and the files. `places-*.jsonl`, one row a place, in the order of the class:

| Field | Meaning |
|---|---|
| `qid` | the class |
| `book`, `sec`, `p` | the sefer (`scripts/books.py`), its chapter and paragraph, as in `follow*/` |
| `s`, `e` | seconds of the recording, from the first word read there to the last |
| `score` | how far beyond chance. From 80 nearly all are real; 50 to 79 are often a verse or a phrase that the sefer shares with another source |
| `also` | other chapters that have the words said there, with a lower score |
| `reads` | `[from, to, first character, last character]`: seconds of the recording, and the words in the paragraph's `text` |

`classes-*.jsonl`, one row for every class that was searched, found or not: `places` and `strong` (score 80 or more) are counts, `books` the sefarim with a strong place, `unusable` a transcript that could not be used.

Not included: the title page, the approbations and the compiler's foreword.
