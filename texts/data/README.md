# texts/data

`manifest.json` lists the files of each text, with its source, version, license and copyright line.

`tanya-01.jsonl` … `tanya-06.jsonl`, in the order of the book. 1,578 rows, one for each paragraph as Sefaria divides it:

| Field | Meaning |
|---|---|
| `work` | the archive's work id (`unified/data/vocab/works.json`): `tanya/likkutei_amarim`, `tanya/shaar_hayichud`, `tanya/igeres_hateshuva`, `tanya/igeres_hakodesh`, `tanya/kuntres_acharon` |
| `section` | the chapter or siman, as in the archive's `sec:<work>:<section>` ids. The introduction to Shaar HaYichud is `חינוך_קטן` |
| `p` | the paragraph's number in the chapter, from 1. It is Sefaria's division, not Kehot's |
| `text` | the text with its points, and `\n` for a line break in print. Sefaria's markup and its Vilna page markers are left out |

Not included: the title page, the approbations and the compiler's foreword.
