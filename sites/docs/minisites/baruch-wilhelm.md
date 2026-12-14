# baruch-wilhelm — הרב ברוך וילהלם

Spec for the mini-site at `/baruch-wilhelm/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Speaker 1587 in `speakers.json`; every recording is from Otzar HaChassidus. Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours).

## Audience
Hebrew-speaking learners who want one teacher for a whole course of Chassidus: Tanya from the title page to Kuntres Acharon, then the maamarim of Torah Or and Likkutei Torah on the parsha. Also a listener who wants something short (a talk on emuna or bitachon) to start with.

## Purpose
One teacher, one syllabus. The archive's speaker page is a flat list, and the `tanya` and `likkutei-torah` sites each show half of him. Here the class is the unit: each chapter or maamar is one entry with its parts in order and its otzer source sheet (`Unit.pdf`) beside it, which no other page shows. Progress is kept per course in the browser.

## Data selection
`select: {"speaker": 1587}`. Fields read: `series_id`, `Series.work` / `series_ord` / `r` / `sections_covered` / `start_section` / `end_section`, `units[]` (`uid`, `ord`), `part_no`, `Unit.title` / `pdf` / `r`, `section`, `parsha`, `topics`, `cal`, `piece_sid` → `Piece.label_he` / `ext_url`, `canonical` / `cluster`. Nothing is parsed from a title or label.

| Slice | Field | Count |
|---|---|---|
| Selection (canonical) | `speaker` | **[V]** 715 recordings, 344.1 h (716 raw: 1013273 is a byte-identical copy of 1013259); all otzer, all `l=he`, none dated |
| Tanya | his 5 series on `work:tanya/*` (`series_ord` 459–463) | **[V]** 262 rec, 207.4 h: Likkutei Amarim 126 (55 classes), Shaar HaYichud 32, Igeres HaTeshuva 29, Igeres HaKodesh 61, Kuntres Acharon 14 |
| Chassidus on the parsha | series 1013182 (`work:torah_or`, 292 canonical) + 1013151 (`work:likkutei_torah`, 125) | **[V]** 417 rec, 114 h; 28 parshiyos (`parsha`) + Megillas Esther (`sec:torah_or:megillas_esther`, 26) |
| Pirkei Avos | series 1008228 | **[V]** 14 rec, 8.6 h, chapters 1–6 + one intro with no `section` |
| Talks | `series_id` null | **[V]** 22 rec, 14 h, 18 talks; headings from `topics` (emuna, bitachon, simcha, ahavas Hashem, ahavas Yisrael, tefila, geula) and `cal:06-14` (2) |
| Classes | `units[0].uid`, else the row | **[V]** 187 units, 164 with `Unit.pdf` |

## Pages and navigation
| Route | Module | Content | Pages |
|---|---|---|---|
| `/` | `site:home` | start here (first class of the first Tanya series), this week's parsha (`/today`), continue listening, the syllabus: א Tanya (each book with progress and next part), ב Chassidus on the parsha (progress), ג Pirkei Avos, ד talks. Every count links to the page that holds exactly its rows | 1 |
| `/tanya/` | `site:tanya` | the five books: count, hours, classes, sections taught (ticks per section of the work), progress | 1 |
| `/tanya/<book>/` | `site:tanya` | one book as one queue: chapter groups in `Series.r` order (books over 16 sections in runs of 10, with chapters as headings); per class: parts (`units[].ord`, else `part_no`), PDF, link to the `tanya` site's chapter page for other teachers; prev/next book | 5 |
| `/parsha/` | `site:parsha` | grid by chumash and parsha (`Subject.ord`), each cell its count and sefer (`work`); grey cells for parshiyos with none of his; Megillas Esther after Tetzaveh (`params.extra`); a chumash with nothing is one line | 1 |
| `/parsha/<parsha>/` | `site:parsha` | one group per class: the maamar (`Piece.label_he`, or `Unit.title` when two classes share a maamar), full class title, PDF, the maamar's text (`ext_url`), the archive's page for the maamar; prev/next parsha. Target of `/baruch-wilhelm/today` (`today: "/parsha/:parsha/"`) | 29 |
| `/avos/` | `site:course` | Pirkei Avos by chapter | 1 |
| `/talks/` | `site:talks` | the talks by subject, multi-part talks kept together | 1 |
| `/about/` | `prose` | who he is, not R' Leima Wilhelm. **[G]** draft, for owner review | 1 |

40 pages **[V]**. The largest list is Likkutei Amarim at 126 rows; no list is paged.

## Distinctive features
- **A syllabus with a progress rail.** The only speaker site built around completion: numbered stages, a progress bar and a "next part" link per Tanya book.
- **The class as the unit**, with its source sheet.
- **Honest gaps.** Grey parshiyos; a note that the maamarim inside a parsha are alphabetical; parts the data did not join are shown together and marked; a part hidden as a copy of another file is named with a link.

## Visual theme: a seder limud (a bound course-book)
Indigo ink on warm off-white, a brass accent for progress and "next". The header is paper with an indigo spine on its start edge and a brass rule (unlike seligson's ink band and tanya's navy).

- **Web Awesome:** `default / default / indigo / light`; `brand_key` `#283593` (light 6.5:1, dark 6.5:1).
- **Fonts:** Frank Ruhl Libre (headings), Assistant (body).
- **Tokens:** `--bw-ink #283593` (`#aab6f2` dark), `--bw-brass #9a7224` (`#d6ad5c` dark), rail `#d8cfbd`; paper `#faf7f0`, raised `#fffdf8`, lowered `#f0ebdf`, border `#d8cfbd`, text `#1c1f2e`; dark surfaces `#13141c / #1b1d29 / #0e0f15`. Full CSS: `minisites/sites/baruch-wilhelm/theme.css`.

## Data gaps (fix upstream in `unified/`, never in the site)
1. **Row order of the parsha series.** `Series.r` of 1013182 and 1013151 is alphabetical by title (all part 1s of a parsha, then all part 2s). It should be section → class → `units[].ord`. The site orders by the `parsha` facet and by part, and says the maamarim are alphabetical.
2. **Maamar order inside a parsha.** No field gives the printed order (`Piece` has no order within its section). Needed for 118 pieces.
3. **Tanya front matter order.** `sec:tanya/likkutei_amarim:דף_השער` (ord 57) sorts after `הקדמת_המלקט` (ord 56), and both after chapter 53; `Series.r` of 1006848 also puts the הקדמה first. So "start here" opens הקדמת המלקט, not the title page.
4. **Three unjoined parts.** 1013300–1013302 (Miketz, "מי כה' אלקינו") are in no unit and all have `part_no` 1; shown together, marked, in source order (ג, א, ב).
5. **Two introductions with no `section`.** 1006989 (Shaar HaYichud הקדמה) and 1008228 (הקדמה לפרקי אבות); shown first under "Not filed under a chapter".
6. **A wrong file at the source.** 1013273 (Vayeshev "וישב יעקב" part ב') is byte-identical to 1013259 (Vayishlach part ב'); the Vayeshev class loses its part 2 and the page names it.
7. **Section labels in Igeres HaKodesh.** Some sections are labelled "פרק" and others "סימן" (`Subject.label_he`).
8. **Megillas Esther** (26 rows) has no `parsha` or `cal` tag; a Purim `cal` would surface it at Purim.
9. **Speaker record.** `name_en` is null and `slug` empty for speaker 1587; the site's English name is a draft. — **Done** (data-gaps team 1): `name_en` "Rabbi Boruch Wilhelm" (method `id3_artist`, the spelling on his files' ID3 tags), slug `rabbi-boruch-wilhelm`; the site's name now matches (it had guessed "Baruch").
10. **No dates.** No class has a date, so there is no "new" or "by year" page.
11. **No short label for a class.** The 7 maamarim with two classes each (a maamar and its ביאור, or הא'/הב') share one `piece_sid`, and `Piece.label_he` drops what tells the two apart; the site shows `Unit.title` whole for those. Needs a unit-level short label (with a `*_method`) or a piece sid per class.
12. **English section labels.** `Subject.label_en` is null for `sec:torah_or:megillas_esther` (and for the Tanya front-matter sections such as `sec:tanya/likkutei_amarim:דף_השער`). The parsha grid takes "Megillas Esther" from `params.extra[].label.en` in `site.json` until the subject has it.

## Acceptance
- The home total is 715 recordings and 344.1 h. **[V]**
- `find dist/mini/baruch-wilhelm -type d -name page` is empty. **[V]**
- Each Tanya book plays from its first class to its last in order (one queue per book page). **[V]** (title page order: gap 3)
- Every count opens exactly its rows. **[V]**
- `npm run check:consumable` passes. **[V]**

## Review (2026-12-14)
A second pass over the built site (desktop 1366 and phone 390 screenshots, en and he; all checks rerun):
- Part labels read the part's place in its unit (`units[].ord` of `Unit.r.length`), so the Vayeshev class with its copy left out says "Part 1 of 3", "Part 3 of 3", not "1 of 2", "2 of 2".
- The Megillas Esther cell and page had a Hebrew-only name in the English chrome; it now has a configured English label (gap 12).
- A parsha page's chumash in its subtitle links to that chumash on the grid (`/parsha/#<chumash>`), the missing breadcrumb level.
- "classes" in Hebrew was "שיעורים", the same word as "recordings" beside it; it is now "יחידות לימוד".
- On a phone the five Tanya books on the home page are compact rows, not tall cards (home 2,690 px → 2,350 px).
- No site code splits or matches a title or label: the only string work is on sids and route paths (the Tanya book slug from its `work` sid, which matches the tanya site's book routes).

## Verdict
Built (2026-12-14). The `speaker-review.md` verdict file is not in this branch; the verdict is recorded here.
