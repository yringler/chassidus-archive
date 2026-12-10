# english: acceptance (MS10, 2026-12-10, real data)

Build: selection **5,666** recordings, 2,527 h; 97 pages; CSS 22.9 KB gzip; 7.7 MB.

- Selection vs spec: unified part is **5,133** (spec [V] 5,133); plus baras 199 (spec 199) and gurari's English-labelled files 334 (spec 425: the live mirror now labels 334 files `אנגלית`; 82 are Yiddish, 13 unlabelled). 5,133 + 199 + 334 = 5,666.
- Routes: `/`, `/start/<path>/` (3), `/teachers/` and 30 teacher pages, `/topics/` + chinuch, women, moshiach, general, `/sefarim/` (Tanya links to `/tanya/english/`; the Rebbe, the Rebbe Rashab, Pirkei Avos shelves), `/short/`, `/glossary/`, `/about/`. 0 broken internal links (1,226 hrefs); outbound links in `outbound.json`, all present in the current dist.
- `dir="ltr"`, English chrome by default, Hebrew chrome via the toggle; Hebrew titles in their own isolates.
- Each start-here path plays its first three items in order (Play all, local stub audio): checked.
- Page count 97 vs ~70 [E] (×1.39). Teacher pages leave out Rambam and daily Tanya (they link to `rambam`/`yomi`), and English Tanya is linked to `tanya`, to stay inside the budget.
- Shots: home and a start page, en/he × light/dark, in `shots/`.
