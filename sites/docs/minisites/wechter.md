# wechter — ר' מענדל וועכטר

Spec for the mini-site at `/wechter/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Built from the reb-yoel site modules (`minisites/sites/wechter/`).

## Audience
Listeners who learn a text in depth with one teacher: a chapter of Tanya, a maamar or a sicha taken slowly, part by part. Most of his recordings are long Lashon Hakodesh classes on Otzer HaChassidus; a smaller set are short Yiddish talks from Heichal Menachem. He is over 250 counted hours (AGENTS.md "Speaker mini-sites").

## Purpose
The archive page `/speakers/82-reb-mendel-wechter` is one 820-row list, and the topic sites mix him in with other teachers. This site shows his teaching as **courses on a text**: sefer, then volume / maamar / chapter, then the parts in order. Two things exist nowhere else as his: his Likkutei Sichos by volume and his Derech Mitzvosecha by mitzvah. It also separates his two bodies of work, the Lashon Hakodesh text courses and the Yiddish talks.

## Data selection
`{"speaker": 82}` (canonical rows; build d1-11).

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(82)` | **[V]** 820 rec / 444.2 h (858 raw); otzer 657, hm 163; `l`: he 620, yi 200 |
| Tanya | `has(work,"work:tanya")` | **[V]** 94: Likkutei Amarim 66 (title page, ch. 1–13, 35–37, 41, 47), Shaar HaYichud 19 (3, 4, 5, 7), Igeres HaKodesh 6 (25, 27), Kuntres Acharon 2 (no `section`), 1 with no part |
| Maamarim door | `piece_sid` set and not `piece:none:*` (the rows `/maamarim/` lists) | **[V]** 294 (279 of them carry a maamar sefer's `work`; 15 do not, and 15 maamar-sefer rows have no `piece_sid` and are reached through `/sefarim/`) |
| Sefer HaMaamarim | `has(work,"work:sefer_hamaamarim")` | **[V]** 156 (Rashab 5643/5653/5655, Rayatz 5680–5710) |
| Melukat | `…/sefer_hamaamarim_melukat` | **[V]** 62, volumes 1–5 |
| Kuntresim | `…/kuntresim` | **[V]** 88 (incl. Kuntres 12–13 Tammuz 5690, 10) |
| Maamarim (pieces) | distinct `piece_sid` | **[V]** 52 maamarim, 294 rows |
| Likkutei Sichos | `has(work,"work:likkutei_sichos")` or `has(section,"sec:likkutei_sichos*")` | **[V]** 181 (pipeline d1-13), 25 volumes; v16 19 rows in 4 sichos |
| Derech Mitzvosecha | | **[V]** 39: אחדות ה' 23, משא הארון 7, וידוי ותשובה 7, אהבה 2 |
| Yiddish talks | `src hm` and no `series_id` | **[V]** 142 (ideas 61) |
| Through the year | `has(cal,"cal:*")` | **[V]** 364 rows; 82 days with classes |
| More | `src otzer` and no `work` | **[V]** 99 |
| Series | distinct `series_id` | **[V]** 18; 10 of 5 h or more |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/wechter/` | `site:home` | six doors (Tanya, Maamarim, Likkutei Sichos, Derech Mitzvosecha, Yiddish talks, the year), "start here", the long courses |
| `/tanya/`, `/tanya/<book>/<ch>/` | `site:toc`, `site:section` | chapter strip per book; each chapter its parts in order; `/tanya/more/` holds Kuntres Acharon and the class with no chapter |
| `/likkutei-sichos/`, `/v<n>/` | `site:toc`, `site:section` | 25 volumes, labelled by `Subject.short`; a volume page groups its rows by sicha (`piece_method` `ls_sicha`) in the volume's order (`Piece.ord`, unified pieces `ord`, carried since 2026-12-14: integration-todo row 22) |
| `/derech-mitzvosecha/…` | `site:toc`, `site:section` | by mitzvah |
| `/sefarim/`, `/sefarim/:key/` | `site:index` | his sefarim; the rest as shelves |
| `/sefarim/sefer-hamaamarim/`, `/<rebbe>/`, `/<rebbe>/<year>/` | `site:toc`, `site:section` | Rebbe, then year (10 year pages), then maamar groups; the toc links to `/maamarim/` for the 12 rows with no Rebbe section |
| `/sefarim/sefer-hamaamarim-melukat/`, `/v<n>/` | `site:toc`, `site:section` | volumes 1–5, labelled by `Subject.short` |
| `/maamarim/`, `/maamarim/:piece/` | `site:maamarim`, `site:piece` | 52 maamarim by Rebbe (or sefer) and year, closed groups with an index; "+N" links to `/maamarim/m/…` |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | the 10 series of 5 h or more |
| `/yiddish/` | `site:plus` over `shelf` | 142 hm talks, grouped by genre |
| `/year/`, `/year/:month/`, `/day/:cal/` | `site:year`, `site:days` | calendar grid; a page per day that holds his classes (82) |
| `/more/` | `site:plus` over `shelf` | otzer classes with no sefer, by date |
| `/about/` | `prose` | draft, for owner review |

257 pages. No list over 2 pages; the largest leaf is a Sefer HaMaamarim Rebbe page (120 rows).

## Visual theme: an open sefer on the shtender
A quiet study page: warm paper ground, ink-dark type, wide margins, double printer's rules under headings, David Libre headings and Assistant body, centred title like a sefer's shaar. The doors are sefarim with a teal-ink spine. Teal ink marks links, numbers and the playing row. Distinct from reb-yoel red, gurari green, baras orange, tanya `#1f3a5f` and hemshechim `#0f5c6e`.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-cyan wa-light`, `brand_key` `#1d4e5f` (brand-scale check: light on-normal 6.09:1, dark 5.79:1).
- **Fonts:** `david-libre`, `assistant`.
- Tokens (in `theme.css`): light surface `#f8f4ea` / raised `#fffdf7` / border `#cfc5ae`, text `#1c2326`, quiet `#5a5f5c`, link `#1d4e5f`; dark surface `#161b1c`, text `#ece6d8`, link `#8cc6d6`, ink `#245d70`.

## Data gaps
Switched to the data (pipeline d1-13, 2026-12-14; rows of `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Part number and class grouping** (row 2, Done). His single-part otzer shiurim are now `chelek_run` classes (`Unit.class_method`; 462 of his rows), and `series_pos` orders each series section → class → part. `site:section` sorts a group by `series_pos` (the local `classesTogether` re-sort is gone).
2. **Likkutei Sichos volume labels and sicha identity** (rows 7, 8, Done). Volumes have `n`, `ord` and a `short` label (`חלק ט"ז` / `Vol. 16`): the 31 hand-written labels in `site.json` are gone. 178 of 181 rows carry a sicha (`piece_method` `ls_sicha`), so a volume page lists its sichos, each in part order, in the volume's order.
3. **The wrong volume range** (row 8, Done). 1045681 is v2 only; 25 volumes have rows (31 before).
4. **Teaching date** (row 1, Done). 603 of 820 rows carry `class_date.taught_year` (all 5780–5785; otzer file names and HM file names). The courses board and each course page say "Taught 5784–5785" where at least half a course's rows are dated, with the count. No by-year or "latest" page: two years would not divide anything.
5. **Missing tags** (row 9, Done in part). Still 213 rows with no `work` (117 hm, 96 otzer: talks with no sefer); 15 Sefer HaMaamarim / Melukat rows with the `work` but no `sec:` section; 3 Likkutei Sichos rows with no sicha (1045982, 1045983, 1045986) and 13 with no parsha or day; 25 maamar rows with no piece (row 11, Open). The Kuntresim series still mixes Rayatz and Rebbe maamarim, and 13 maamarim stay owned by Melukat (owner decision 4).
6. **Sefer HaMaamarim Melukat volume labels** (row 7, Done). Labels from `Subject.short` (`חלק א - תשרי-חשון` / `Vol. 1: Tishrei–Cheshvan`); the hand-written labels and the `natural` sid sort are gone (`Subject.ord` puts v1–v6 in order, and the Tanya front matter in the book's order).
7. **Volumes and years that are parents of maamarim.** Unchanged: `site:toc` still builds the grid after dropping `piece:` children (a design choice, not a data gap). reb-yoel's `/sefarim/sefer-hamaamarim-melukat/` keeps its empty headings.

Still open upstream: `label_en` on 49 sections (row 7); maamar rows with no ד"ה and no piece (row 11).

## Acceptance
- 820 canonical rows, 444.2 h (home hero).
- Tanya chapter 1 lists its 5 parts in order, plus the summary of chapters 1–5 (6 rows carry the tag).
- Likkutei Sichos shows 25 volumes; v16 has 19 rows in 4 sichos.
- Every count opens exactly its rows; no list over 2 pages; `check:consumable` within the baseline.

## Replan 2026-12 (accepted 2026-12-17; built, see "Built 2026-12")

**Status: accepted by the owner on 2026-12-17 and built the same day ("Built 2026-12" below); kept as written, as the record of the plan.** Everything above describes the site as built on hm + otzer (820 rows / 444 h). chasidut.net became a default mini-site source on 2026-12-18 ([chasidut-default.md](chasidut-default.md)); this site is pinned to `["hm", "otzer"]` until it is replanned. With chasidut its selection grows **+98%**. The owner's direction (INGESTING.md §6): when a site grows this much, replan it. Keep what works, add what is new, or take a fresh look if the new data calls for it.

Profile source: data build `43180c9fd2f002a9` (`sites/dist/data/v1/slices/speaker/82.json`), filtered the way the site's `select` would be with the default sources: `src` in hm, otzer, chasidut and `canonical`. Hours are `duration_s` summed. The counted total in `speakers.json` (`total`) is **1,609 / 825.1 h**. It leaves out 15 `chasidut_stub` rows (0.4 h) that the select keeps.

### 1. Profile

**By source**

| | Rows | Hours | Notes |
|---|---:|---:|---|
| otzer | 657 | 371.4 | unchanged |
| HM | 163 | 72.7 | unchanged |
| chasidut | 804 | 381.3 | 836 in the slice; 32 are tier-A copies of otzer/HM rows, so they are not canonical |
| **all** | **1,624** | **825.5** | was 820 / 444.2 |

**By chasidut.net category** (his 804 canonical chasidut rows; median length in minutes):

| Category | Rows | Hours | Med. | Fields it carries |
|---|---:|---:|---:|---|
| ליקוטי תורה | 192 | 74.3 | 23 | `work` + `section` (parsha section) 192; `parsha` 168; `piece_sid` 0 |
| תורה אור | 172 | 66.0 | 23 | `section` 166 (incl. Megillas Esther 36); `parsha` 136; `piece_sid` 0 |
| מיוחדים (specials) | 107 | 17.2 | 3.5 | almost nothing: `work` 2, `cal` 12, no topic; 5779–5780 |
| מאמרי הרבי | 64 | 35.0 | 24 | `piece_sid` 41; 29 Melukat (17 with a volume); 11 with neither work nor piece |
| פרשת השבוע | 63 | 46.2 | 52 | `work:likkutei_sichos` 56, `parsha` 63, **no volume** (`section`) and no sicha |
| נושאים שונים | 48 | 24.4 | 40 | `cal` 31; `work` 12 |
| מועדי השנה | 30 | 19.0 | 49 | `cal` 30 (Purim 5779 talks, Shavuos …) |
| מאמרי חסידות | 26 | 15.5 | 26 | Or HaTorah 11 (no section); 11 with no work (האמנם תרמ"ג, יהי הוי' תרנ"ח …) |
| נושאים בחסידות | 24 | 6.2 | 3 | `topics` 23 |
| התוועדויות | 20 | 33.2 | 98 | `genre:farbrengen` 20; `event` 19 (one row each); `cal` 19 |
| ספר דרך מצוותיך | 19 | 16.4 | 53 | `section` 19 (adds מחיית עמלק, אהבת ישראל, חמץ ומצה) |
| קונטרס העבודה | 15 | 13.1 | 52 | `section` 15 (ch. 2, 3) |
| Tanya (four categories) | 17 | 9.9 | | 14 with a chapter; brings **Igeres HaTeshuva** (6 rows: ch. 1, 7, 11; 3 with no chapter), a part the site has no route for |
| other | 7 | 4.6 | | Kuntres Etz HaChaim 5, Maharal 1, none 1 |

**By work** (all sources; a row counts under each work): Likkutei Sichos 259 / 150.2 h (+78), **Likkutei Torah 205 / 82.8 h (+192)**, **Torah Or 181 / 74.7 h (+172)**, Sefer HaMaamarim 162 (+3), Tanya 114 / 99.7 h (+20), Melukat 97 (+29), Kuntresim 88, Derech Mitzvosecha 58 (+19), Or HaTorah 19 (+11), Kuntres HaAvoda 15 (new), Pirkei Avos 13, Kuntres Etz HaChaim 5 (new), a few more. **No work: 468 / 193.6 h** (hm 117, otzer 93, chasidut 258). 432 of the 468 also have no maamar (`piece_sid`).

**Sections.** Torah Or: 18 sections, the largest Megillas Esther (36) and Bereishis (29); 6 rows with none. Likkutei Torah: 23 sections, the largest Re'eh (34). Every section has `Subject.ord` and `level: parsha`. Likkutei Sichos: 178 rows in volumes (`ls_sicha` 178, all otzer/HM); the 81 with no volume are chasidut 78 and otzer 3, and 65 of them have a `parsha`.

**Genre:** maamar 718 (chasidut 397), sicha 265, ideas 103, farbrengen 20 (all chasidut, 33 h), drasha 17; none 499. **Topics:** 1,375 rows have none; no topic has more than 30.

**Series:** 167 distinct `series_id`, 36 of them 5 h or more. 21 of those 36 are chasidut subcategories, each one parsha section of Torah Or or Likkutei Torah (for example `c-acztkbx9`, Torah Or Bereishis, 29 rows). `course` is null on all 804 chasidut rows.

**Language (`l`):** he 620 (otzer), yi 214 (HM 163, otzer 37, chasidut 14), **null 790** (chasidut: `spoken_lang` is not yet carried for them).

**Year (`class_date.taught_year`)** is now on **1,400 of 1,624 rows (86%)**, and on 792 of 804 chasidut rows:

| 5774 | 5775 | 5776 | 5777 | 5778 | 5779 | 5780 | 5781 | 5782 | 5783 | 5784 | 5785 | none |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 13 | 9 | 91 | 274 | 191 | 56 | 161 | 59 | 31 | 29 | 177 | 309 | 224 |

The undated 224 are otzer 170, HM 42 and chasidut 12. Most were uploaded in 2014 (Tanya 64) or 2024. They have no chasidut twin, so the twin-date join cannot date them.

**How he taught.** These patterns come from `class_date.recorded_date`, `section` and `taught_year`. They are for this plan and the about page; the site does not compute them.
- **5774–5775:** Derech Mitzvosecha (chasidut). The otzer Tanya and the HM Tanya and Derech Mitzvosecha classes were uploaded in 2014 and are undated.
- **Tammuz 5776 to Iyar 5778: a weekly maamar on the parsha.** He taught Likkutei Torah from Korach 5776 to the end of Devarim, then Torah Or from Bereishis 5777 through Shemos, Vayakhel and Megillas Esther, Likkutei Torah again in Vayikra–Devarim 5777, and Torah Or and Likkutei Torah once more in 5778. That is 364 classes in parsha order. Likkutei Sichos on the parsha ran alongside it (5776–5777, 58 rows).
- **5779–5781:** short clips (מיוחדים, 106 of them under 10 minutes, mostly 5780), festival talks, and 19 farbrengens (5775–5781).
- **5780–5783:** the HM Yiddish talks.
- **5784–5785:** the otzer courses: Likkutei Sichos by volume (162 rows), Sefer HaMaamarim and Kuntresim (240), Tanya (30).

The site's note that "two years would not divide anything" (Data gaps 4) no longer holds. His dated rows now span twelve years, in distinct periods.

### 2. The current site against the new data

| Route | With chasidut | Verdict |
|---|---|---|
| `/` | doors miss Torah Or / Likkutei Torah (386) and the chasidut talks; hero 820 / 444 h | **extend**: two new doors, retarget one |
| `/tanya/…` | +20; Igeres HaTeshuva (3 chapter rows) has no `:n` route; 3 IT rows with no chapter go to `/tanya/more/` (6) | **extend**: add `/tanya/igeres-hateshuva/:n/` |
| `/likkutei-sichos/…` | volumes unchanged (178); **81 rows with no volume reach no LS page** | **extend**: a page for the rows with no volume, by parsha, until the volume is in the data |
| `/derech-mitzvosecha/…` | 58 (+19), 3 new mitzvos | **keep** |
| `/sefarim/`, `/sefarim/:key/` | Torah Or 181 and Likkutei Torah 205 as **flat lists in class order** (one page each, but about 8 screens); no toc route for them | **extend**: toc + section routes for both |
| Sefer HaMaamarim / Melukat tocs | +3 / +29 (17 with a volume; the 12 Chanukah 5738 rows have neither volume nor piece) | **keep** |
| `/maamarim/` | 62 maamarim / 336 rows (+42 rows, 11 pieces); the 364 Torah Or / Likkutei Torah rows carry no `piece_sid` | **keep**; grows when pieces land (§5) |
| `/courses/` | 36 series of 5 h+, 21 of them chasidut subcategories that duplicate a Torah Or / Likkutei Torah section page | **change**: leave chasidut subcategories out |
| `/yiddish/` | `src hm` and no series: 124 rows; the chasidut and otzer Yiddish rows never reach it | **change**: filter by `l` |
| `/more/` | `src otzer` and no work: 93; **157 chasidut rows reach no page at all** (specials 94, נושאים בחסידות 20, נושאים שונים 12, מאמרי חסידות 11, מאמרי הרבי 10, פרשת השבוע 7, others 3) | **redo** as `/talks/` over every source |
| `/year/`, `/year/:month/`, `/day/:cal/` | 533 rows (+169), 107 days (was 82); largest day Purim 65, largest month Adar 97 | **keep** |
| missing | a parsha axis (597 rows, 50 parshiyos) and a year axis (1,400 dated rows over 12 years) | **new** |

Unreached today: 157 rows. Reached only through a flat `/sefarim/:key/` list: 426 rows, of which Torah Or and Likkutei Torah are 364.

### 3. Recommendation: extend

**Extend.** A fresh look is not needed.
- The site's model still fits the new data: courses on a text, sefer → section → parts. 546 of the 804 new rows (68%) have a `work`, and almost all of those have a `section` the existing `site:toc` / `site:section` modules already read: Torah Or and Likkutei Torah by parsha section, Derech Mitzvosecha by mitzvah, Melukat by volume, Kuntres HaAvoda by chapter.
- reb-chaim-shalom needed a fresh look for two reasons: a chasidut "series" was a chapter, and two-thirds of his material (Tehillim, halacha, Hayom Yom) had no sefer. Here the material without a sefer is 258 chasidut rows (66 h, 8% of the hours), and it is talks, short clips and 20 farbrengens.
- Three things are new and need their own axes. (a) **The parsha:** the 5776–5778 weekly maamar and the Likkutei Sichos on the parsha, together 597 rows with `parsha`. (b) **The year:** 12 dated years in distinct periods. (c) **The talks:** one place for every row with no sefer, whatever its source, in place of the two source-filtered pages.

### 4. Routes

Rows are canonical rows of the selection. Every page stays within 2 pages of 200 and opens in about 3 screens (2,400 px, R1): rows sit in closed groups with an index where a page has more than 8 groups.

| Route | Module | What | Rows (largest page) | Pages |
|---|---|---|---:|---:|
| `/` | `site:home` | hero (1,609 / 825 h, counted); 7 doors (below); a year strip 5774–5785 linking `/years/:y/`; "start here"; the long courses | 0 | 1 |
| `/tanya/`, `/tanya/<book>/:n/`, `/tanya/more/` | kept, + `/tanya/igeres-hateshuva/:n/` | chapters per book | 114 in all; largest chapter page unchanged (LA 1) | ~45 |
| `/torah-or/` | `site:toc` (new route) | 18 parsha sections in `Subject.ord` order, counts; link to `/torah-or/more/` | 181 | 1 |
| `/torah-or/:n/` | `site:section` | one parsha's classes in `series_pos` order (by maamar once `piece_sid` lands) | 36 (Megillas Esther) | 18 |
| `/torah-or/more/` | `site:plus` / shelf | the 6 rows with no section | 6 | 1 |
| `/likkutei-torah/`, `/likkutei-torah/:n/` | `site:toc`, `site:section` | 23 sections | 34 (Re'eh) | 24 |
| `/parsha/` | `site:toc` over `parsha` (new) | the five chumashim, each a strip of parshiyos with counts (50 parshiyos have rows) | 597 | 1 |
| `/parsha/:parsha/` | `site:section`, `group: "work"` | one parsha: Torah Or / Likkutei Torah / Likkutei Sichos / Sefer HaMaamarim … as groups, parts in order; links to the sefer's section page | 37 (Bereishis), 32 (Va'eschanan) | 50 |
| `/likkutei-sichos/`, `/:n/` | kept | 25 volumes (178) | 19 (v16) | 26 |
| `/likkutei-sichos/more/` | `site:plus` / shelf by `parsha` | rows with no volume: 65 by parsha, 16 with no parsha; retired when the volume is in the data (§5 item 4) | 81 | 1 |
| `/derech-mitzvosecha/…`, `/sefarim/…`, Sefer HaMaamarim and Melukat tocs, `/maamarim/…` | kept | as today; `/sefarim/` now links Torah Or and Likkutei Torah to their tocs | 120 (a Sefer HaMaamarim Rebbe page) | ~150 |
| `/courses/`, `/courses/:series/` | kept, `where` without chasidut subcategories | the 15 otzer/HM series of 5 h+ | 173 | 16 |
| `/talks/` | `site:toc`-like outline (new) | every row with no work and no maamar (432 / 179 h), all sources, in four doors: farbrengens, the year's occasions, short talks, other talks | 0 | 1 |
| `/talks/farbrengens/` | shelf by `taught_year` | 20 farbrengens, an `event` each, newest first | 20 | 1 |
| `/talks/occasions/` | shelf by `cal` month | talks with `cal` (Purim, Shavuos, Chanukah, 12–13 Tammuz …) | 166 | 1 |
| `/talks/short/` | shelf by `taught_year` | talks under 10 minutes (`duration_s` < 600), mostly the 5780 clips | 111 | 1 |
| `/talks/other/` | shelf by `topics`, then `parsha`, then year | the rest | 135 | 1 |
| `/yiddish/` | outline by door (changed filter: `l` = yi) | his Yiddish rows wherever they sit: talks 151, sefarim and maamarim 34, Torah Or / Likkutei Torah 14, Likkutei Sichos 9, Tanya 6 | 214 (more once `spoken_lang` lands) | 1–2 |
| `/years/` | framework `timeline` (new) | 5774–5785 with counts per door; "not dated (224)" | 0 | 1 |
| `/years/:year/` | shelf, closed groups by door then sefer | one year's classes | 309 (5785: maamarim 155, Likkutei Sichos 126, Tanya 18, talks 10) | 2 |
| `/years/undated/` | same | rows with no `taught_year`, grouped by door | 224 | 2 |
| `/year/`, `/year/:month/`, `/day/:cal/` | kept | the luach | 97 (Adar), 65 (Purim) | ~120 |
| `/about/` | prose | plus the periods in §1 | | 1 |

About 400 pages (257 today). Lists of two pages: `/years/5785/`, `/years/undated/`, maybe `/yiddish/`. All the others are one page.

**Every row reaches a page in its own taxonomy.** I checked this against the profile with a scratch script that is not committed. After the change, no row is reachable only through `/years/` or a flat `/sefarim/:key/` list except 62 rows of small sefarim: Kuntres HaAvoda 15, Sefer HaMaamarim and Melukat with no section 24, Or HaTorah 11, Etz HaChaim 5, and 7 others. Their `/sefarim/:key/` lists are 1–15 rows, which is fine.

**Home doors** (7, in this order; each count opens exactly its rows):
1. **Tanya**: 114, `has(work, work:tanya)` → `/tanya/`
2. **Maamarim**: 336, `piece_sid` set, not `piece:none:*` and not `ls_sicha` → `/maamarim/`
3. **Likkutei Sichos**: 259, as today → `/likkutei-sichos/` (the toc names the 81 rows on `/likkutei-sichos/more/`)
4. **On the parsha: Torah Or, Likkutei Torah, Likkutei Sichos** (new): 597, `parsha` set → `/parsha/`. The page links the two sefer tocs, which also hold the 60 Torah Or / Likkutei Torah rows with no parsha (Megillas Esther, Rosh Hashana, Shir HaShirim).
5. **Derech Mitzvosecha**: 58 → `/derech-mitzvosecha/`
6. **Talks and farbrengens** (replaces "Talks in Yiddish"): 432 → `/talks/`
7. **Through the year**: 533, `cal` set → `/year/`

Under the doors: the year strip (`/years/`), "start here" (keep; add "a maamar of Torah Or on this week's parsha" → `/parsha/:parsha/`), and the long courses.

### 5. Fields

**Fields each page reads**

| Page | Fields |
|---|---|
| home | `speakers.json` `total`; per row `work`, `piece_sid`, `piece_method`, `parsha`, `cal`, `class_date.taught_year` (door rules and the year strip) |
| `/tanya/…`, `/torah-or/…`, `/likkutei-torah/…`, `/derech-mitzvosecha/…`, LS and Melukat tocs | `work`, `section`, `Subject.ord`, `Subject.short`, `Subject.level`, `series_pos`, `part_no`; `piece_sid` + `Piece.ord` for groups by maamar or sicha |
| `/parsha/`, `/parsha/:parsha/` | `parsha`, `Subject.parent` (the chumash), `Subject.ord`, `work`, `series_pos` |
| `/likkutei-sichos/more/` | `work`, `section` (absent), `parsha` |
| `/maamarim/…` | `piece_sid`, `pieces.json`, `rebbe`, `year`, `work` |
| `/courses/…` | `series_id`, `Series`, `src` (to leave chasidut subcategories out), `class_date.taught_year` |
| `/talks/…` | `work` (empty), `piece_sid` (empty), `genre` (`genre:farbrengen`), `event.key` (one farbrengen), `cal`, `duration_s`, `topics`, `parsha`, `class_date.taught_year` |
| `/yiddish/` | `l` (from `spoken_lang`), door fields |
| `/years/…` | `class_date.taught_year`, door fields |
| `/year/…`, `/day/…` | `cal`, `cal_role` |
| every list | `l`, `duration_s`, `play` / `link`, `canonical`, `flags` |

**Upstream: being carried now by another agent** (assumed present at build time):

| Field | Coverage in his rows today | Needed by |
|---|---|---|
| `class_date.taught_year` on chasidut rows | already 792 / 804 chasidut; 1,400 / 1,624 overall. The 224 undated rows (otzer 170, HM 42) have no chasidut twin to borrow a date from | `/years/`, the courses' "Taught …" line |
| `spoken_lang` (→ `l`) on chasidut rows | **0 of 790**: `l` is null on every chasidut row except 14 Yiddish ones | `/yiddish/`, the `l` chips on every list |
| farbrengen `event.key` | 19 of 20 (c-afh, a farbrengen on the need to learn Chassidus, 5780, has no `cal`, so no occasion key) | `/talks/farbrengens/` (one row per event today, so it only labels) |

**Upstream: missing, not blocking** (the rows reach a page without these; each would improve a page). Each goes in the chasidut pipeline (`archive_map.json` / `archive_rules.py`) with a method and a test, per AGENTS.md "Data first":

| # | Field | Coverage now | What | Improves |
|---|---|---|---|---|
| 4 | Likkutei Sichos volume `section` and sicha `piece_sid` (`ls_sicha`) on chasidut rows | 0 of 78 | hand-map his ~21 פרשת השבוע / LS subcategories to `sec:likkutei_sichos:v<n>` and the sicha (method `subcategory_map`); about 60 rows | retires `/likkutei-sichos/more/` |
| 5 | `piece_sid` on chasidut Torah Or / Likkutei Torah rows | 0 of 364 | the subcategory is the parsha. The maamar (ד"ה) is in the title, so this would be a title classifier restricted to these two works, flagged and reviewed | groups by maamar on section pages; `/maamarim/` +364 rows |
| 6 | pieces for the maamarim of the Rebbe and the Rashab with no piece | 22 rows: 11 מאמרי הרבי with no work (הוי לי בעוזרו תשי"ז, הא לחמא עניא תשמ"ב, בסוכות תשבו תש"מ, זה היום, ואתה תצווה תשמ"א); 12 Melukat rows of תנו רבנן מצות נר חנוכה תשל"ח with no volume or piece; 7 מאמרי חסידות (האמנם תרמ"ג, יהי הוי' תרנ"ח) with no work | hand map, method `subcategory_map` | `/maamarim/`, Melukat v2 |
| 7 | **Wrong `year`** on maamar rows | 4 rows of 5740/5742 maamarim carry `year:5710`; ואתה תצווה תשמ"א carries `year:5752` | a pipeline bug in the year tag for chasidut maamar titles; fix archive-wide | `/maamarim/` year groups |
| 8 | `course` on chasidut rows | 0 of 804 | `work_year`, as otzer has: "Torah Or 5777", "Likkutei Torah 5777" | a course card for the weekly parsha maamar (decision 4) |
| 9 | a subject for the specials | 0 of 107 | review the short clips (`no_subject`) | groups on `/talks/short/` |
| 10 | c-7lr (Likkutei Torah Re'eh, ד"ה אחרי ה' אלקיכם תלכו, part 17) carries `work:tanya` and `sec:tanya/igeres_hakodesh:2` | 1 | check its subcategory map | `/tanya/igeres-hakodesh/2/` |

### 6. Order of work

1. Wait for the three carried fields (`taught_year`, `spoken_lang`, `event.key`), then run `npm run build:data`.
2. In `site.json`, drop the `sources` pin and the `sources_note`, and add `{"not": {"has": ["flags", "chasidut_stub"]}}` so the hero matches `speakers.json` `total` (decision 6).
3. Add the routes in §4 and retarget the doors. The new pages use the existing modules (`site:toc`, `site:section`, `site:plus` / shelf, the framework `timeline`). `/parsha/` needs `site:toc` to accept a facet (`parsha`), not only a work; that is the only module change.
4. Checks: the build's every-row-reaches-a-page check (a `data-id` per row in the built HTML, as in chasidut-default.md); `find dist/mini/wechter -type d -name page` shows only the pages listed above as 2; `npm run check:consumable` within the baseline; `check:links`; acceptance: 1,609 rows / 825.1 h on the home page, Torah Or Megillas Esther 36 rows, Likkutei Sichos still 25 volumes.
5. Later, as §5 items 4–9 land: retire `/likkutei-sichos/more/`, and group Torah Or / Likkutei Torah sections by maamar.

### Decisions for the owner

1. **Keep, extend or fresh?** Recommendation: **extend**. The sefer → section → parts model holds the 68% of the new rows that have a work. Add a parsha axis, a year axis and one `/talks/` page.
2. **A parsha door.** Recommendation: **yes**: `/parsha/` (597 rows, 50 parshiyos), plus toc routes for Torah Or and Likkutei Torah. That is how he taught them, one maamar a week, 5776–5778.
3. **`/yiddish/` and `/more/` filter by source.** Recommendation: replace `/more/` with **`/talks/`** over every source (432 rows in four doors), and filter **`/yiddish/` by `l`** rather than `src hm`. The home door "Talks in Yiddish" becomes "Talks and farbrengens".
4. **Courses.** Recommendation: leave chasidut subcategories off `/courses/`; each one is a parsha section that already has its page. The weekly Torah Or / Likkutei Torah shiur is reached through the parsha door until `course` is carried for chasidut rows (§5 item 8).
5. **A by-year view.** Recommendation: **add `/years/`** (12 years, 86% dated). This reverses the earlier "no by-year page", which was written when he had two years.
6. **The 15 chasidut stubs** (0.4 h). Recommendation: leave them out of the selection, so the home page says 1,609 / 825.1 h, the same as `speakers.json`.
7. **Build now or wait?** Recommendation: build as soon as the three carried fields are in the data build (`spoken_lang` is the one that matters: without it `/yiddish/` and the language chips are wrong for 790 rows). Do not wait for §5 items 4–9; every row reaches a page without them.

**Owner decision 2026-12-17:** all recommendations in "Replan 2026-12" above accepted as written.

## Built 2026-12

Built 2026-12-17 against the data build current that day (`sites/dist/data/v1`, 23:07; the chasidut pipeline work on `piece_sid`, the year fixes and c-7lr was still in progress, so the counts below will move when it lands). Site files: `sites/minisites/sites/wechter/`; acceptance: its `test/acceptance.md`.

**Selection.** `site.json` drops the `hm`/`otzer` pin and its `sources_note`: `{"all": [{"speaker": 82}, {"not": {"any": [chasidut_stub, chasidut_deleted]}}]}` over the default sources (decision 6). **1,609 rows / 825 h**, equal to `speakers.json` `total` (1,609 / 825.1 h): otzer 657, HM 163, chasidut 789. **406 pages** (257 before).

**Every row reaches a page in its own taxonomy.** Checked on the built HTML (a `data-id` per row): 1,609 of 1,609 rows are on some page, and none is reached only through `/years/`, `/yiddish/`, `/year/` or `/day/`. Rows reached only through a flat `/sefarim/:key/` list are the small sefarim of §4 (Kuntres HaAvoda, Or HaTorah, Etz HaChaim …).

### Routes as built

| Route | Module | Rows (largest page) | Pages |
|---|---|---:|---:|
| `/` | `site:home`: hero, 7 doors, the year strip (5774–5785 and "Not dated", each count linking its year page), start here, the long courses | | 1 |
| `/tanya/…` | as before, + `/tanya/igeres-hateshuva/:n/` (ch. 1, 7, 11) | 114 | |
| `/torah-or/` | `site:handoff` (2026-12-18; was `site:toc`, `/torah-or/:n/` and `/torah-or/more/`) | hands off to the likkutei-torah site: 181 in 15 of that site's sections (it folds some of the data's sections), each with his count and a link to that section there (see "Hand-off to likkutei-torah") | 1 |
| `/likkutei-torah/` | `site:handoff` (2026-12-18; was `site:toc` and `/likkutei-torah/:n/`) | the same: 206 in 22 sections | 1 |
| `/parsha/`, `/parsha/:n/` | `site:toc` and `site:section` with `facet: "parsha"`, `group: "work"` | 596 in 50 parshiyos under 5 Chumashim; largest Bereishis 37 | 51 |
| `/likkutei-sichos/…`, `/likkutei-sichos/more/` | kept; `more/` is `site:groups` by `parsha` | 25 volumes (178); `more/` 80 (64 with a parsha) | 27 |
| `/sefarim/…`, Sefer HaMaamarim and Melukat | kept; `/sefarim/` links Torah Or and Likkutei Torah to their tocs (it finds the `site:toc` route); new `/sefarim/sefer-hamaamarim/more/` (3) and `/sefarim/sefer-hamaamarim-melukat/more/` (12) | | |
| `/maamarim/`, `/maamarim/:piece/` | kept, `drop` adds `piece:likkutei_sichos:*` | 62 maamarim, 336 rows | 63 |
| `/courses/`, `/courses/:series/` | kept, `where: not src chasidut` | 15 courses, 626 rows; largest 173 | 16 |
| `/talks/` | `site:index` board of four doors and Yiddish | 418 / 178 h | 1 |
| `/talks/farbrengens/` | `site:groups` by `taught` (newest first) | 20 | 1 |
| `/talks/occasions/` | by `month` | 164 | 1 |
| `/talks/short/` | `lt(duration_s, 600)`, by `taught` | 99 | 1 |
| `/talks/other/` | by `topic` (groups of 3 or more), then `parsha`, then `taught` | 135 | 1 |
| `/yiddish/` | `site:groups`, `l` = yi, by door | 214 (HM 163, otzer 37, chasidut 14) | 2 |
| `/years/` | `site:years`: a line per year, its count and each door's count linking that door's group on the year page | 1,609 | 1 |
| `/years/:year/` | `site:groups`, `split: "taught"`, by door | 13 pages; 5785 309, 5777 274, undated 223 (two pages each) | 16 |
| `/year/`, `/year/:month/`, `/day/:cal/` | kept | 531 rows with `cal` | |
| `/about/` | prose, + the periods of §1 and chasidut.net as a source | | 1 |

Home doors (each count equals the header of the page it opens): Tanya 114, Maamarim 336, Likkutei Sichos 258, On the parsha 596, Derech Mitzvosecha 58, Talks and farbrengens 418, Through the year 531. `/more/` is gone; `parents` sends it to `/talks/`. Header nav: Sefarim, Tanya, Parsha, Likkutei Sichos, Maamarim, Talks, Year, About (Courses from the home page, Yiddish from `/talks/`). Lists of two pages: `/yiddish/`, `/years/5777/`, `/years/5785/`, `/years/undated/`; every other list is one page.

**The doors of a year page** (`/years/` `doors`; first match wins, so each row is in one): Tanya; Torah Or and Likkutei Torah; Likkutei Sichos; Maamarim; Derech Mitzvosecha; other sefarim; talks and farbrengens (the rest).

**Linking to the likkutei-torah site** (that site's replan, decision 5). *Superseded on 2026-12-18 by "Hand-off to likkutei-torah" below; kept as the record of the first build.* The likkutei-torah site was still pinned to hm + otzer until the chasidut maamar join (its decision 2), so it holds none of his 364 chasidut Torah Or / Likkutei Torah rows: linking there in place of these pages would hide them. So this site keeps its own Torah Or and Likkutei Torah tocs, and links the other where the other is the better view: each toc links `/likkutei-torah/torah-or/` or `/likkutei-torah/lt/` ("by maamar, every teacher"), and each section page links the same section there (`elsewhere`, only for `level: parsha` sections that an hm or otzer row carries, since the site has no page for the others). Each `/parsha/:n/` links the parsha mini-site's page of that parsha. When the likkutei-torah site takes chasidut and these rows have `piece_sid`, the section pages here could become a short list linking there.

### Deviations from the plan

1. **Framework change: two select operators.** `lt` (`{"lt": ["duration_s", 600]}`, a numeric column below a number) and `taught_year` (`class_date.taught_year`, a year, a list, or null) in `minisites/build/select.ts`, with tests in `build/test/select.test.ts`. Existing expressions are unchanged. Used by `/talks/short/`, `/talks/other/`.
2. **`site:toc` and `site:section` with `facet`** are this site's modules (`sites/wechter/modules/`), not the framework's, so the framework is untouched there; both keep their `work` behaviour, and `test/modules.test.ts` covers both modes. The plan's "framework `timeline`" for `/years/` was not used: it reads the `year` sid (a maamar's year), not `taught_year`, so `/years/` is a new site module `site:years`, and the shelves of §4 are a new site module `site:groups`.
3. **Maamarim door 336, not "not `ls_sicha`".** The door excludes `piece:likkutei_sichos:*` and `/maamarim/` drops the same pieces, so the sichos stay on their volume pages and the count still opens exactly its rows.
4. **Two more pages:** `/sefarim/sefer-hamaamarim/more/` and `/sefarim/sefer-hamaamarim-melukat/more/`. Without them 15 rows (the 12 Chanukah 5738 Melukat rows, 3 Sefer HaMaamarim rows: no section and no piece) were reached only through the year pages.
5. **Counts moved with the data:** talks 418 (plan 432), `l` null 775 (plan 790), dated 1,386 (plan 1,400). `/years/5777/` is also two pages.
6. In a group of more than 24 rows from three or more series, the series are closed groups instead of open subheadings (the undated year's page 2 was 2,702 by `check:consumable` with them open).
7. "Start here" gains Torah Or Bereishis (`/parsha/bereishis/`) as its second item.

### Language: rows not yet in `/yiddish/`

775 of his 789 chasidut rows have no `l` yet (`spoken_lang` null). Another agent is deciding their language by listening, and the result will come through `spoken_lang` → `l`. Until then `/yiddish/` lists only the 214 rows whose language is known (HM 163, otzer 37, chasidut 14), and says so on the page. Every one of those 775 rows is already on its own page (its sefer, parsha, maamar or talks page), without a language chip. When `spoken_lang` lands, rebuilding is enough; if Yiddish then passes 400 rows, `/yiddish/` needs a level under the door (the year).

### Data gaps (missing fields, not worked around in the site)

| Field | Now | Effect here |
|---|---|---|
| `spoken_lang` / `l` on chasidut rows | null on 775 of 789 | `/yiddish/` and the language chips (above) |
| Likkutei Sichos volume `section` and sicha on chasidut rows (§5 item 4) | 80 rows with the work and no volume (chasidut 77, otzer 3) | `/likkutei-sichos/more/` stays |
| `piece_sid` on Torah Or / Likkutei Torah rows (item 5) | 22 of 386 (no chasidut row) | section pages list by series, not by maamar |
| pieces for maamar rows with none (item 6) | the 15 rows of deviation 4, and the 11 מאמרי הרבי with no work, which sit in `/talks/` | |
| `year` on chasidut maamar rows (item 7) | 5 chasidut rows still carry `year:5710` | `/maamarim/` year groups |
| `course` on chasidut rows (item 8) | 0 of 789 | the weekly parsha shiur has no course card |
| a subject for the specials (item 9) | none | `/talks/short/` groups by year only |
| c-7lr (item 10) | still `work:tanya/igeres_hakodesh`, `sec:tanya/igeres_hakodesh:2` | listed on Igeres HaKodesh 2 |
| `event` on c-afh | none (the other 19 farbrengens have one) | nothing reads it yet |
| `taught_year` | 223 rows undated (otzer 170, HM 42, chasidut 11) | `/years/undated/` |

### Checks (2026-12-17)

`npm run build:mini -- --site wechter`; `npx vitest run minisites` (16 files, 113 tests); `npm run typecheck`; `test:checks`; `check:consumable` (0 cells above the baseline, no failure in `mini/wechter`); `check:pages` (0 lists over 2 pages); `check:links` (0 broken); `check:mini -- --no-shots` (all pass); `outbound:mini` (`test/outbound.json` rewritten). `find dist/mini/wechter -type d -name page`: `yiddish`, `years/5777`, `years/5785`, `years/undated`.


**Owner, 2026-12-17:** his Torah Or / Likkutei Torah classes belong on the likkutei-torah site. Once that site is built with chasidut.net, `/torah-or/` and `/likkutei-torah/` here hand off to it instead of repeating it (likkutei-torah decision 5); `/parsha/` keeps linking both.

## Hand-off to likkutei-torah (2026-12-18)

Done to the owner's note above, once the likkutei-torah site took chasidut.net (likkutei-torah.md, "Built 2026-12"). Data build `50fba61154c0e76f`; 1,609 rows / 825 h, unchanged; 369 pages (473 before the hand-off on this data).

**What changed.**
- `/torah-or/` and `/likkutei-torah/` are a new site module, `site:handoff` (`modules/handoff.ts`). Each says that the sefer, maamar by maamar with every teacher, is on the Torah Or and Likkutei Torah site, and lists the parts and sections he taught in that site's order. A section line shows his count (not a link) and a link that names its own count: "every teacher, by maamar: 217 →" opens that site's section page, whose header counts the same 217. Under the heading: that site's table of contents ("every teacher (1,296)"), his own run there ("His 387 classes on Torah Or and Likkutei Torah there, in the printed order" → `/likkutei-torah/teachers/82/`, which counts 387), and `/parsha/`. The counts come from the other site's own placement code (`likkutei-torah/modules/sefer.ts`) run over its own `select`, so they are the numbers its pages show. A row of the work that the other site does not place in that sefer would be listed on the hand-off page itself; none is today.
- Gone: `/torah-or/:n/`, `/torah-or/more/`, `/likkutei-torah/:n/` (41 pages).
- `/parsha/` keeps linking both (`/torah-or/`, `/likkutei-torah/`). `/parsha/:n/` keeps listing his rows by sefer; where a Torah Or or Likkutei Torah group used to link this site's section page, it now links the section page on the likkutei-torah site that holds those rows (`handoff: "likkutei-torah"` on the route; label "every teacher, by maamar (N)", N that page's count).
- **Maamarim door and `/maamarim/`:** with `piece_sid` on his chasidut.net rows, the door would have counted 701, most of them Torah Or and Likkutei Torah maamarim, under the sub-label "Sefer HaMaamarim, Melukat, Kuntresim". To keep the door saying where it goes, `/maamarim/` and `/maamarim/:piece/` drop `piece:torah_or:*` and `piece:likkutei_torah:*` (and the two works leave `owners`), the door's `where` excludes them, and the page's intro says those maamarim are under Torah Or and Likkutei Torah. The door is **319** (336 on 12-17: 17 HM / otzer Torah Or and Likkutei Torah maamar rows moved out with the rest). *For owner review:* the alternative is to keep them and relabel the door.
- `/sefarim/` finds the hand-off route for Torah Or and Likkutei Torah (`modules/index.ts` `tocHref` also looks for `site:handoff`).

**Every row still reaches a page.** Checked on the built HTML of both sites: all 1,609 rows are on a page of this site. Of his 387 Torah Or and Likkutei Torah rows, 327 are on a page of this site's taxonomy (`/parsha/:n/` 320, `/courses/` 7). The other 60 (rows with no `parsha`: Megillas Esther, Rosh Hashanah, Shir HaShirim and the like) are on this site only on `/years/`, `/yiddish/` and calendar pages; each reaches a page of its sefer on the likkutei-torah site through an explicit link from its parent: `/torah-or/` or `/likkutei-torah/` here → that site's section page → the maamar page, his group (`#t82`).

**Checks (2026-12-18):** as in likkutei-torah.md "Built 2026-12": `check:consumable` (no failure in `mini/wechter`), `check:pages`, `check:links` (0 broken), `check:mini -- --no-shots`, `outbound:mini --site wechter`; `test/modules.test.ts` passes. `find dist/mini/wechter -type d -name page`: `yiddish`, `years/5777`, `years/5785`, `years/undated`.


**Owner, 2026-12-18:** Torah Or and Likkutei Torah maamarim stay off `/maamarim/` (its door counts Sefer HaMaamarim, Melukat and Kuntresim only); they live on the likkutei-torah site.

## The @chassidus channel (2026-12-21)

**Taken on 2026-12-22: see "Built 2026-12-22" at the end.** The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site was **pinned** to hm, otzer and chasidut (`sources_note`), so the [V] counts above stand. The channel would add 569 rows (+35%): 449 with no work, 395 with no language. Replan first (lean: extend `/talks/` and the courses).

## Replan 2026-12-22: the @chassidus channel (built, see the next section)

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: small extend.** Unpin, one filter, two fixes. **No owner question.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 1,622 / 831 | 2,150 / 1,090 | 528 / 259 |
| Language | he 1,355, yi 223, none 44 | he 1,794, yi 282, none 74 | he 439, yi 59, none 30 |
| Pages / files | 369 / 398 | unpinned 406 / 455, planned about 395 / 444 | |

New rows by genre: no genre 309 (72 h), maamar 136 (89 h), sicha 45 (33 h), farbrengen 31 (63 h). Class years 5778–5787, most in 5781–5783 (383). 203 of the new talks are clips under 10 minutes; one playlist, on avodas Hashem, holds 122 classes.

**What happens if it is only unpinned.** It builds and every row is on a page of the right kind: maamarim under their sefer, sichos by volume, farbrengens, the days of the year. The site was built for this material. Three things need work:
- `/courses/` doubles to 30, because every playlist of 5 hours becomes a course. Eleven of the fifteen new ones are farbrengen evenings, single maamarim or the clips.
- R4 fails on `/talks/short/` and `/years/5782/`: on a list of two pages, the index leaves out a group.
- `/talks/short/` (about 328 clips, 19 h) mixes every subject by year.

**What changes.**
1. Drop the pin.
2. `/courses/` takes a channel playlist only when `Series.shape` is `course`: 4 playlists of 5 hours or more (Likkutei Sichos, Torah Or for Purim, Tanya, Derech Mitzvosecha on Ahavas Yisrael), so 19 courses.
3. `/talks/short/` groups by playlist first (avodas Hashem, Toras HaChassidus, Bereishis …), then by year for rows in no playlist. All clips stay: the site shows everything he taught.
4. Fix the group index on two-page lists in `modules/groups.ts`.
5. The `/courses/` intro and the about page name the channel.

**Fields:** `Series.shape`, `series_id`, `duration_s`, `class_date.taught_year`, `work`, `piece_sid`.

**Data gaps:** G1 (219 rows on a sefer or a maamar with no `course`), G2 (Likkutei Sichos rows with no volume go to `/likkutei-sichos/more/`), 30 new rows with no language.

**Acceptance:** 2,150 rows / 1,090 h, all on a page; 19 courses; `/talks/short/` two pages at most; no failure in `mini/wechter`.

**Effort:** small, about 20 minutes of agent time.

## Built 2026-12-22

Data build `ecb833bca9a7d81a` (commit ca069ac6).

| | Before | After |
|---|---:|---:|
| Recordings / hours | 1,622 / 831 | 2,150 / 1,090 |
| Pages / files | 369 / 398 | 395 / 433 |

- The pin and its `sources_note` are gone.
- **Courses:** a channel playlist is a course only when the data says so (`Series.shape` `course`, `lib.ts` `longCourses`): 4 of them, so 19 courses. The home board and the course pages follow the same rule.
- **`/talks/short/`** (262 clips, 15 h, two pages) is by channel playlist (new `playlist` level in `site:groups`, for playlists of 3 clips or more), then by year for the rest.
- **The group index.** The failure was one series in two groups of a page with the same anchor, which made the build think a group was indexed. A series' anchor now carries its group's id (`seriesBody`). The links on `/years/` to a year with a single group land on it now (they had no target).
- `/year/` links its month names to the 13 month pages, which nothing linked before.
- The Yiddish page's note no longer says that most chasidut.net classes have no language.

**Acceptance (measured):** 2,150 rows / 1,090 h, all on a page; 19 courses; `/talks/short/` two pages; 0 failures in `mini/wechter`; 433 files.

**Data gaps:** G1 (no `course` on channel rows), G2, 30 new rows with no language.

## The channel's courses (2026-12-22): checked, no change

Data build `e4fa01167fe5ab9f`: 79 of his 224 channel rows now have a `course`. The site was left as it is:

- 41 are on a maamar, a sicha or a mitzva (`piece`, `section`), and their pages already put every class on it together.
- The course board lists series of 5 hours or more. A course of the data would add nothing to it: the long ones are series it already lists (חייב אינש), or one maamar with its own page (באתי לגני, 9 classes).
- Among the talks there are only 4 courses of two parts or more (13 rows): under Occasions or Other talks, or, for the five clips of תורת החסידות, in the year list of Short talks.
