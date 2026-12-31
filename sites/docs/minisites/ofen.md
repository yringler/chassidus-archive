# ofen — ר' יוסף יצחק אופן

Spec for the mini-site at `/ofen/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours: he has 681). Built from a planner's draft; every figure below was checked against the data build (`sites/dist/data/v1/`, pipeline d1-11) and the built site.

## Audience
People who learn a maamar of Chassidus in depth and want a teacher who takes one maamar over several hour-long parts: yeshiva bochurim, balebatim at a weekly shiur, and Yiddish speakers who know him from his Sukkos farbrengen.

## Purpose
The archive's speaker page is one flat list of 711 rows, and the topic sites show a slice of him among other teachers. This site shows him as a teacher of maamarim in depth: **the unit of the site is the maamar as a small course** (a class of `units.json`, its parts in `ord` order), grouped under the sefer it belongs to. Three things no other page has:

1. **A hemshech coverage map**: Samach-Vav and Ayin-Beis against the whole hemshech (`hemshechim.json`), which maamarim he taught and which not.
2. **Learn inside** (off since 2026-12-28: the PDFs are on a host we don't link to, owner decision 27): a class page puts the maamar's text (`Unit.pdf`, otzer; with `courtesy`) beside the player.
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
| Sefer HaMaamarim | `work:sefer_hamaamarim`, not Melukat | **[V]** 76, by `sec:sefer_hamaamarim_<rebbe>:<year>` (Rashab 5659: 29) |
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
| `/ofen/farbrengens/` | `site:sefer` (by year) | 18 years, latest first (the year it was given, `class_date.taught_year`: all 85 dated from HM's file names); each farbrengen a block of its parts with its occasion (`occasion`) |
| `/ofen/inyanim/` | `site:sefer` (by occasion) | the 20 no-sefer classes, by their finest `cal` subject (the day, not its month) in `Subject.ord`, else topic |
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
Switched to the data (pipeline d1-12 and d1-13, `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Farbrengen occasion names** (gap 15). **Done**: all 85 farbrengens have `occasion` (method `cal`). The occasion beside a class's title and the farbrengen class pages read it ("Sukkos · 5779" in a class page's subtitle, `lib.ts` `whenHtml`); the old pick of "the first `cal` sid that is a day" by the sid's shape (`/^cal:\d\d-\d\d$/`) and the sort by `calSortKey` are gone: rows with no `occasion` (the inyanim) take their finest `cal` subject (`Subject.parent`) in `Subject.ord`.
2. **When he taught it** (gap 1). **Done in part**: `class_date.taught_year` on 102 of 709 rows (all 85 farbrengens: `hm_filename_farbrengen`; 16 `hm_filename_year`; 1 `filename_year`). The farbrengens page groups by the year given (it was `year`, the same on every farbrengen), the home page's "the latest Sukkos farbrengen" picks by it (it parsed the `year:` sid), and a class page names its year when every part has it. 607 rows have no stated date (otzer gives an upload time only, `ceiling`), so there is no by-year page for the rest (14% dated).
3. **Series 1004602 mixes two works** (99 Melukat + 74 Sefer HaMaamarim). Still one series (`work` Sefer HaMaamarim; Melukat is recorded as the same maamarim in `unified/data/vocab/work_relations.json`, carried to the sites as `Subject.also_in` since 2026-12-14). The hemshech series 1004287 and 1010822 are ordered section → class → part (gap 2), and since row 20 the sections in `Subject.ord` (the hemshech's order), so the hemshech page lists his classes by `series_pos`; its re-sort by the `hemshechim.json` index is gone (`modules/hemshech.ts`). The page still heads each class with its maamar's number and name from `hemshechim.json`.
4. **Hemshech rows have `section: []`** (gap 6). **Done**: all 137 carry their maamar's section (`sec:<work>:<maamar>`, `level` `maamar`), the same maamar as `hemshech.maamar` on every row. The hemshech pages keep reading `hemshech.maamar` with `hemshechim.json` (the occasion and year of each maamar); the section lets the archive and the hemshechim site share it.
5. **`genre` is missing on 88 rows** (was 110; Tanya 65, Derech Mitzvosecha 21, 2 others; gap 9). Pages select by `work`.
6. **Kuntres HaAvoda section labels** (gap 7). **Done**: `פרק א` … `ז` / `Chapter 1` …; Etz HaChaim has Hebrew labels. The site's "Chapter n" from `Subject.n` fallback is gone. 6 of his sections still have no `label_en` (named Derech Mitzvosecha and Torah Or sections; gap 7 **Open**).
7. **Two `section` sids per row in Torah Or / Likkutei Torah** (gap 6). **Done**: `Subject.level` (`book` / `parsha`). The site heads a row with its finest section (`lib.ts` `leaf`: a parent is dropped beside its child by `Subject.parent`, a `book`, `volume` or `rebbe` level beside a finer one), not the one with fewer recordings archive-wide.
8. **Two units per HM farbrengen** (gap 12). **Done in part**: `UnitRef.primary` on all 97 rows, `Unit.primary_parts` per unit. But the flag is set per HM item, and where the two units hold the same items the last tie-break ("the one HM lists first") differs between items of one farbrengen: in 20 of the 29 pairs of units some parts have the other unit as primary (12539's is 38045, its siblings' 48233). Read per row, a farbrengen would split. **Done** (row 19): unified now chooses the primary per class, not per item (`placements.class_uid`; 12539 and its siblings are all 48233), so the site reads `UnitRef.primary` and its "more `primary_parts`, then the smaller uid" rule is gone (`modules/lib.ts` `classes`); the built pages are unchanged. Class page ids changed with the earlier rule (`/m/48233/` for Sukkos 5779, was `/m/38045/`).
9. **Biography** (gap 14): in no source. `spoken_lang` is now set on 594 of 709 (`otzer_lang` 572, `otzer_match` 22); the site still shows `l` (the source's label), which says the same where both are set.
10. **No "complete" flag** is justified for any of his series; none is set.
11. **Two HM Yiddish rows with no `work`. Done upstream** (integration row 24): 20057 has `work:torah_or` and Miketz (gap 9 fill); 19965 (`שיעור חדש! לקו''ת סוכות`) now has `work:likkutei_torah` (`facet_fill_method` `title_work`: the work its title names, with the abbreviation `לקו"ת` added to the works vocabulary), its piece from its subtitle (`ביום השמיני שלח`) and `genre:maamar`, and is on the Likkutei Torah page and the Admur HaZaken maamarim page. No site change. **Open** upstream: on /yiddish/ it is still listed with 20057 under Torah Or, because both are the two parts of one "class", HM's shared weekly shelf 29149 (`units.py`: a shelf category as a class).

## Acceptance
- 711 rows reachable (709 canonical in pipeline d1-13), none shown twice on a page **[V]**.
- Hemshech pages show 6 of 42 and 11 of 43 **[V]**.
- Every count opens exactly its rows: door counts equal their page's rows; shelf counts equal their sefer page's **[V]**.
- No list over 2 pages (no page is paged); `npm run check:consumable` passes for the site **[V]**.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 757 → 779 recordings, 733 → 775 h. The [V] counts above are from before. 18 farbrengens go to `/farbrengens/`. `/inyanim/` now also takes the channel's rows that have no work and are not farbrengens.
