# rambam: acceptance (MS1, 2026-12-10, real data in dist/data/v1)

Build: selection **3,513** recordings, 1,450 h; **1,554 pages**; CSS 24.3 KB gzip; **29.5 MB**.

- Selection: `work:rambam` 3,440 (spec [V] 3,440) + `work:hadranim` 73 (spec 73; 5 more are gurari rows, outside the default sources) = 3,513. English 2,373, Yiddish 1,067.
- Fourteen books, 84 halachos with rows (incl. Seder HaTefillah and Nusach HaHaggadah, which has no chapters), 1,005 chapters.
- Hilchos Shabbos: all 30 chapter pages have English (Schwartzberg, Neubort) and Yiddish (Rubin) classes.
- Home: English cycle 1,000 chapters (R' Schwartzberg 1,000), Yiddish 1,005 (R' Rubin).
- Next from `/rambam/zemanim/shabbos/30/` is `/rambam/zemanim/eruvin/1/`; from `mada/teshuvah/10/` it is `ahava/krias-shema/1/`.
- Halachos order equals the luach's rambam3 cycle order.
- Links: 79,981 internal hrefs (and mitzvah-index anchors) checked, none broken; no page over 150 KB; 9,661 rows, every one with a Source link.
- Pages 1,554 against ~1,100 [E] (x1.41: the 385 `/day/` pages for today's chapters). Weight 29.5 MB, under 30 MB after compacting the book column and strips.
- Shots: home, chapter, halachos, book, Sefer HaMitzvos, en/he x light/dark in `shots/`.
- Not done: a played-audio test (rows checked for markup only); per-book rings / 1,000-chapter total (REQUESTS.md).

**Data d1-3.** Hero: the Rambam's archive-wide total (3,440) and, labelled, this collection's 3,513 (with 73 hadranim). `/day/:cal/` is `site:day` (named days; Hebrew halachos names). Halachos pages and the book tables show the Hebrew name and hebcal's English under English chrome.
