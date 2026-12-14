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
