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
| Likkutei Sichos | `has(work,"work:likkutei_sichos")` or `has(section,"sec:likkutei_sichos*")` | **[V]** 176 (173 with the `work`, 3 with only a volume `section`), 31 volumes; v16 20 rows |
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
| `/likkutei-sichos/`, `/v<n>/` | `site:toc`, `site:section` | 31 volumes; volume labels hand-written in `site.json` (data gap 2) |
| `/derech-mitzvosecha/…` | `site:toc`, `site:section` | by mitzvah |
| `/sefarim/`, `/sefarim/:key/` | `site:index` | his sefarim; the rest as shelves |
| `/sefarim/sefer-hamaamarim/`, `/<rebbe>/`, `/<rebbe>/<year>/` | `site:toc`, `site:section` | Rebbe, then year (10 year pages), then maamar groups; the toc links to `/maamarim/` for the 12 rows with no Rebbe section |
| `/sefarim/sefer-hamaamarim-melukat/`, `/v<n>/` | `site:toc`, `site:section` | volumes 1–5, labels hand-written in `site.json` (data gap 6) |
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

## Data gaps (to add upstream)
1. **Part number and class grouping for Otzer rows.** Each "חלק ב'" was uploaded as its own Otzer class, so `part_no` is 1 on most Otzer rows of his (all 165 Likkutei Sichos series rows, all 78 Kuntresim, all 46 Melukat, 117 of 123 Sefer HaMaamarim). Needed: a `title_part` method for the `– חלק א'` endings (`unified/scripts/`), and one unit per same-speaker, same-stem run. The site orders by series order and `o` (upload order) and shows titles whole.
2. **Likkutei Sichos volume labels and sicha identity.** `subjects.json` labels for `sec:likkutei_sichos:vN` carry one sicha's name ("חלק ט"ז - שיחה ד" for v16; 20 of the 31 volumes). The site hand-writes "חלק ט״ז / Volume 16". Also `section` stops at the volume: 73 of 173 rows have no `parsha` or `cal`, and Otzer's `topic` ("משפטים") is not carried through.
3. **A wrong volume range.** Recording 1045681 ("ליקוטי שיחות חלק ב' – ח״י אלול") carries 17 sections, v2–v18: "ב' – ח"י" was read as a range. It should be v2 only. Because of it the volume cells sum to 192 for 176 rows.
4. **Teaching date.** Otzer `shiurim.date` (upload time) is not on recordings, so there is no "latest" or "current course" page; `year` is the year of the text.
5. **Missing tags.** 216 rows have no `work` (117 hm, 99 otzer; e.g. "ענין מתן תורה מתוך המשך תער"ב" with year 5672); Kuntres Acharon (2 rows) has `work` but no `section`; the Kuntresim series mixes Rayatz and Rebbe maamarim, and 13 maamarim are owned by "Sefer HaMaamarim Melukat" instead of their Rebbe.
   - 3 rows carry a Likkutei Sichos volume `section` but no `work:likkutei_sichos` (1013690, 1013712, 1014458; the last is tagged v1 though its title names volume 30). The door counts them through `section`.
   - 12 Sefer HaMaamarim rows (1045476–79, 1045965, 1045967, 1046114–20) and 1 Melukat row (1045792) have the `work` but no `sec:` section; each has a `piece_sid`, so they are on `/maamarim/`.
6. **Sefer HaMaamarim Melukat volume labels.** `subjects.json` `sec:sefer_hamaamarim_melukat:vN` labels are uneven: v1 `label_en` is null and its label repeats the sefer's name, v2–v4 have only the months in English, v5/v6 only "חלק ה'". The site hand-writes "Volume 1: Tishrei–Cheshvan" and so on.
7. **Volumes and years that are parents of maamarim.** Melukat volumes 1–4 and the Sefer HaMaamarim years have `piece:` children in `subjects.json`, so the framework `toc` draws them as headings over a grid of maamarim. With the maamarim dropped (they are on `/maamarim/`) these were empty, unlinked headings. The site's `site:toc` now builds the grid after the drop, so such a section is a cell. reb-yoel's `/sefarim/sefer-hamaamarim-melukat/` has the same empty headings (4).

## Acceptance
- 820 canonical rows, 444.2 h (home hero).
- Tanya chapter 1 lists its 5 parts in order, plus the summary of chapters 1–5 (6 rows carry the tag).
- Likkutei Sichos shows 31 volumes; v16 has 20 rows (one of them the mis-ranged 1045681).
- Every count opens exactly its rows; no list over 2 pages; `check:consumable` within the baseline.
