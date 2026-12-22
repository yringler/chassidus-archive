# texts/data

`manifest.json` lists the files of each text, with its source, version, license and copyright line.

`tanya-01.jsonl` … `tanya-06.jsonl`, in the order of the book. 1,578 rows, one for each paragraph as Sefaria divides it:

| Field | Meaning |
|---|---|
| `work` | the archive's work id (`unified/data/vocab/works.json`): `tanya/likkutei_amarim`, `tanya/shaar_hayichud`, `tanya/igeres_hateshuva`, `tanya/igeres_hakodesh`, `tanya/kuntres_acharon` |
| `section` | the chapter or siman, as in the archive's `sec:<work>:<section>` ids. The introduction to Shaar HaYichud is `חינוך_קטן` |
| `p` | the paragraph's number in the chapter, from 1. It is Sefaria's division, not Kehot's |
| `text` | the text with its points, and `\n` for a line break in print. Sefaria's markup and its Vilna page markers are left out |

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

Not included: the title page, the approbations and the compiler's foreword.
