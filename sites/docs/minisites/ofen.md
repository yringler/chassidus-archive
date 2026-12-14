# ofen — ר' יוסף יצחק אופן

Spec for the mini-site at `/ofen/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours: he has 681). Built from a planner's draft; every figure below was checked against the data build (`sites/dist/data/v1/`, pipeline d1-11) and the built site.

## Audience
People who learn a maamar of Chassidus in depth and want a teacher who takes one maamar over several hour-long parts: yeshiva bochurim, balebatim at a weekly shiur, and Yiddish speakers who know him from his Sukkos farbrengen.

## Purpose
The archive's speaker page is one flat list of 711 rows, and the topic sites show a slice of him among other teachers. This site shows him as a teacher of maamarim in depth: **the unit of the site is the maamar as a small course** (a class of `units.json`, its parts in `ord` order), grouped under the sefer it belongs to. Three things no other page has:

1. **A hemshech coverage map**: Samach-Vav and Ayin-Beis against the whole hemshech (`hemshechim.json`), which maamarim he taught and which not.
2. **Learn inside**: a class page puts the maamar's text (`Unit.pdf`, otzer; with `courtesy`) beside the player.
3. **His Sukkos farbrengen as a timeline**, year by year.

## Data selection
`select: {"speaker": 36}`. Canonical rows only; the 24 other copies stay as each row's `alts`.

| Slice | Field | Count |
|---|---|---|
| All | `speaker(36)` | **[V]** 711 rec / 681 h (735 raw); otzer 574, hm 137; `l` he 565, yi 146 |
| Sefarim (any `work`) | `has(work, work:*)` | **[V]** 602 |
| Torah Or | `work:torah_or` | **[V]** 51 (3 courses in parts, the rest single recordings; 48 rows with `parsha`) |
| Likkutei Torah | `work:likkutei_torah` | **[V]** 76 (8 courses in parts) |
| Sefer HaMaamarim Melukat | `section` under `sec:sefer_hamaamarim_melukat:*` | **[V]** 105: otzer 99 (v1 12, v2 4, v3 11, v4 42, v5 16, v6 14) + hm 6 |
| Sefer HaMaamarim | `work:sefer_hamaamarim`, not Melukat | **[V]** 76, by `sec:sefer_hamaamarim:<rebbe>:<year>` (Rashab 5659: 29) |
| Hemshech Samach-Vav | `work:hemshech_samach_vav`, `hemshech.maamar` | **[V]** 60 rec / 42 h: 6 of 42 maamarim (nos. 1, 2, 3, 5, 6, 7) |
| Hemshech Ayin-Beis | `work:hemshech_ayin_beis` | **[V]** 77 rec / 50 h: 11 of 43 maamarim |
| Kuntres HaAvoda | `work:kuntres_haavoda` | **[V]** 46: chapters 1–6, one class each (10, 5, 6, 10, 7, 8 parts); chapter 7 not in the archive |
| Tanya | `work:tanya` | **[V]** 58: Likkutei Amarim 28, Shaar HaYichud 30 (he 49, yi 9) |
| Derech Mitzvosecha | `work:derech_mitzvosecha` | **[V]** 21, four mitzvos |
| More sefarim | the other works | **[V]** 32: Likkutei Sichos 10, Toras Menachem 9, Kuntres Etz HaChaim 8, Imrei Bina 2, Sefer HaSichos 2, Siddur 1 |
| Maamarim | `piece_sid`, not `piece:none:*`, not `piece_not_maamar` | **[V]** 455 rows, 177 maamarim; Rebbe from pieces.json `owner`'s parent chain: Alter Rebbe 128, Rashab 170, the Rebbe 139, Rayatz 16, Maharash 2 |
| Farbrengens | `genre:farbrengen` (all hm, Yiddish) | **[V]** 85 rec / 86 h, 18 years 5759–5787, 23 events; Sukkos (`cal:01-15`) 75, 3 Tammuz 4, 6 Tishrei 3, 19 Kislev 3 |
| Inyanim | otzer, no `work` | **[V]** 20: by `cal` (Rosh Hashana, Pesach, Shavuos, bein hametzarim) or `topics` (tefila, teshuva) |
| Yiddish (not farbrengens) | `l = yi` | **[V]** 61: hm 52 + otzer 9 |
| Courses | classes (units) with 2+ of his rows | **[V]** 128 class pages; 567 rows sit in a class, 144 in none |

Every row is on at least one list page: sefer pages (602) + farbrengens (85) + inyanim (20) + Yiddish (the 4 hm rows with no work) = 711 **[V]**. No row appears twice on a page.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/ofen/` | `site:home` | hero; six doors with counts (Sefarim 602, Hemshechim 137, Maamarim 455, Farbrengens 85, Inyanim 20, Yiddish 61); continue listening; **Start here** (draft, for owner review): עבודת התפילה (9 parts), תשובה תתאה ותשובה עילאה (3), Kuntres HaAvoda ch. 1 (10), Samach-Vav יו"ט של ר"ה (21 parts, 15 h, the opening of the hemshech), the latest Sukkos farbrengen (picked from the data: `latest`) |
| `/ofen/sefarim/` | `site:shelf` | ten numbered spines: recordings, hours, courses in parts (classes of 2+ of his rows; a single recording is not counted as a course), languages; each opens a page with exactly its rows |
| `/ofen/sefarim/<sefer>/` | `site:sefer` | torah-or, likkutei-torah (by parsha / yom tov), melukat (by volume), sefer-hamaamarim (Rebbe, then year), kuntres-haavoda (chapters 1–6, "not in the archive: chapter 7" from the work's sections), tanya (part, then chapter; he/yi chips), derech-mitzvosecha (by mitzvah), more (by sefer). Each maamar a block of its parts |
| `/ofen/hemshechim/`, `/<key>/` | `site:hemshech` | the coverage strip (taught cells link to the class), "He taught 6 of its 42 maamarim", his classes as closed groups headed by the maamar's number and name in the hemshech (`hemshechim.json` `he` / `en`), then all maamarim of the hemshech in order (taught: parts and hours; not taught: greyed, with a link to other teachers in `/hemshechim/`) |
| `/ofen/maamarim/`, `/<rebbe>/` | `site:maamarim` | his 177 maamarim by Rebbe (closed groups, each maamar linking to its block); a Rebbe's page by sefer (`owner`), or by year when he has one sefer |
| `/ofen/m/<uid>/` | `site:unit` | one course: parts in order with progress and play-all; the text (PDF) and courtesy beside it; "N other teachers on this maamar" → `/maamarim/m/<hash>/`; the sefer page it sits on; prev/next class of the same sefer |
| `/ofen/farbrengens/` | `site:sefer` (by year) | 18 years, latest first; each farbrengen a block of its parts with its occasion (`cal`) |
| `/ofen/inyanim/` | `site:sefer` (by occasion) | the 20 no-sefer classes |
| `/ofen/yiddish/` | `site:sefer` (by sefer) | his Yiddish classes besides farbrengens |
| `/ofen/about/` | `prose` | what the collection holds; **[G]** biography: owner supplies or approves |

150 pages **[V]**. No list is paged: the longest page holds 170 rows (Rashab's maamarim) in closed groups.

## Distinctive features
- **The maamar as a course.** Everywhere a maamar he taught in parts is one block: the ד"ה in big type, "N parts · hours", the parts numbered like a sefer's אותיות (חלק א, ב, ג). A class is `units.json`; where two units hold the same rows (HM files a farbrengen under two category trees: 97 rows), the site takes the one that holds more of his rows, then the smaller uid.
- **Coverage, never "complete".** The hemshech pages say "the maamarim he taught, not a complete course"; no series carries a complete flag.
- **Learn inside.** 87 of his classes have the maamar's text as a PDF (otzer). The collection's CSP allows no frames from other sites, so the text opens in a new tab beside the player.

## Visual theme: the open sefer
A quiet study desk in a beis medrash. Warm page-coloured paper, deep ink-blue type, one ochre accent for the part that is playing. The header is a printed title page (a double rule under the name), not a coloured band, which keeps it apart from reb-yoel's black-and-red notice board, gurari's green classroom and seligson's ink band.

- **Web Awesome:** `default / default / indigo / light`; `brand_key` `#27406b` (passes the brand-scale check).
- **Fonts:** David Libre (headings), Assistant (body).
- **Tokens:** `--of-ink #27406b` (`#a9c0e8` dark), `--of-ochre #a8741a` (`#e0ad55` dark), paper `#f6efe0`, raised `#fdf9f0`, lowered `#ede3cf`, border `#d8c9a9`, text `#1e2638`, quiet `#5b5f6b`; dark `#161a22 / #1e232d / #11141a`. Line height 1.7, radius scale 0.35. Full CSS: `minisites/sites/ofen/theme.css`.

## Data gaps (for the pipeline; the site designs around them)
1. **Farbrengen occasion names.** `hm_event.name` is null on 82 of 85 farbrengen rows. The site shows the `cal` subject's label (סוכות) beside the class title; an occasion field from `hm_event.label` + `cal` would name them properly.
2. **When he taught it.** 297 rows have no `year`, and on maamar rows `year` is the maamar's year, not the class's. A recording-date field (from HM `published` / otzer post date) is needed before any "by year taught" view outside farbrengens.
3. **Series 1004602 mixes two works** (99 Melukat + 74 Sefer HaMaamarim), and the hemshech series' `r` is interleaved (`order: "part"`). Split the series by `work` and order `r` by unit, then part. The site does not use `series` for order.
4. **Hemshech rows have `section: []`** (137 rows). `hemshech.maamar` covers this site; a `sec:` per hemshech maamar would let the hemshechim and maamarim sites share it.
5. **`genre` is missing on 110 rows** (Tanya 58, Derech Mitzvosecha 21, 20 inyanim, Etz HaChaim 8, 3 hm). Pages select by `work`.
6. **Kuntres HaAvoda section labels.** `sec:kuntres_haavoda:1`–`7` all have `label_he` "פרק א - פרק ז" (the range, not the chapter) and no `label_en`; Kuntres Etz HaChaim's have no `label_he`. The site heads them "Chapter n" from `Subject.n`; the labels should be fixed upstream.
7. **Two `section` sids per row in Torah Or / Likkutei Torah** (119 rows: the chumash and the parsha), with no field saying which is the finer level. The site heads a row with the section that has fewer canonical recordings archive-wide; a `level` on section subjects (book / parsha) would make that a read.
8. **Two units per HM farbrengen** (97 rows in two units). A `units[].primary` (or one unit per event) would replace the site's "unit with the most rows" rule.
9. **Biography and `spoken_lang`** (null on all 711). Language comes from `l`, the source label.
10. **No "complete" flag** is justified for any of his series; none is set.
11. **Two HM Yiddish rows with no `work`**: 19965 and 20057 (HM category 29149) are, by their titles, classes on Likkutei Torah (Sukkos) and Torah Or (Chanukah), but carry no `work` or `section`, so they sit under /yiddish/ "Other" instead of on the sefer pages. The pipeline's title classifier should tag them; the site does not read titles.

## Acceptance
- 711 rows reachable, none shown twice on a page **[V]**.
- Hemshech pages show 6 of 42 and 11 of 43 **[V]**.
- Every count opens exactly its rows: door counts equal their page's rows; shelf counts equal their sefer page's **[V]**.
- No list over 2 pages (no page is paged); `npm run check:consumable` passes for the site **[V]**.
