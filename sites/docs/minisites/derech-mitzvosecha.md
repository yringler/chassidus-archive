# derech-mitzvosecha: דרך מצותיך

Spec for the mini-site at `/derech-mitzvosecha/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/derech-mitzvosecha/](../../minisites/sites/derech-mitzvosecha/).

## Why a site of its own
Asked for on 2026-12-24 as a home for follow along in Derech Mitzvosecha (owner: Likkutei Torah and Derech Mitzvosecha too). The first plan had left it for later ([concept-minisites.md](../concept-minisites.md)). It is arranged by mitzvah and not by parsha, so it doesn't fit the order of the `likkutei-torah` site, and with 626 hours it is as large as most of the sefer sites. Where it lives was chosen without the owner's word on it, and can still be changed.

## Data selection
`has(work, "work:derech_mitzvosecha")`, canonical rows, without a teacher's own duplicates and stubs, plus gurari's and mgourarie's rows. Build of 2026-12-24: 870 recordings, 626 hours, 29 teachers. 831 recordings are on one of 20 mitzvos or on the maamar אחרי ה' אלוקיכם; 39 are on none.

## Pages
| Route | Module | Content |
|---|---|---|
| `/` | `home` | two doors, continue listening, the teachers |
| `/mitzvos/` | `site:toc` | the mitzvos with classes, in the order of the printed sefer |
| `/mitzvos/:n/` | `site:section` | one mitzvah: its classes by teacher; previous and next in the same order |
| `/text/` | `site:texts` | the texts to follow along in: the mitzvos, then the parts cut in chapters or maamarim |
| `/text/:part/`, `/text/:part/:n/` | `site:text` | one printed text, with the place marked while a class plays; 63 have a class |
| `/more/` | `shelf` | classes the data ties to no single mitzvah |
| `/teachers/`, `/teachers/:speaker/` | `people`, `course` | one teacher's classes through the sefer |
| `/about/` | `prose` | |

## The order of the mitzvos
The data orders these sections by their first letter (`ord_method` `label`). The sefer's own order is in `data/order.json`, taken from `texts/data/derech_mitzvosecha-maamarim.jsonl`, where the sections stand as the sefer has them. The build stops when a mitzvah with classes is not in that file. Better would be an `ord` in `unified/data`, and then the file can go.
