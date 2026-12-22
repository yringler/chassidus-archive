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
| Selection (canonical) | `speaker` | **[V]** 716 recordings, 344.4 h (pipeline d1-13: 1013273, byte-identical to 1013259, is kept and flagged, not merged); all otzer, all `l=he`, none dated |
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
| `/tanya/<book>/` | `site:tanya` | one book as one queue: chapter groups in book order (`Subject.ord`: the title page first), classes and parts in `Series.r` (books over 16 sections in runs of 10, with chapters as headings); per class: parts (`units[].ord`, else `part_no`), PDF, link to the `tanya` site's chapter page for other teachers; prev/next book | 5 |
| `/parsha/` | `site:parsha` | grid by chumash and parsha (`Subject.ord`), each cell its count and sefer (`work`); grey cells for parshiyos with none of his; Megillas Esther after Tetzaveh (`params.extra`); a chumash with nothing is one line | 1 |
| `/parsha/<parsha>/` | `site:parsha` | one group per class, in the maamar's `Subject.ord` (the day of the year it is for, then the sefer's order where chabad.org's table of contents has it, then the name), then `Series.r`: the maamar (`Piece.label_he`, or `Unit.title` when two classes share a maamar), full class title, PDF, the maamar's text (`ext_url`), the archive's page for the maamar; prev/next parsha. Target of `/baruch-wilhelm/today` (`today: "/parsha/:parsha/"`) | 29 |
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
Switched to the data (pipeline d1-12 and d1-13, `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **Row order of the parsha series** (gap 2). **Done**: `Series.r` of 1013182 and 1013151 follows `series_pos` (`order_method` `parsha_class_part`: parsha → class → part); the note "the maamarim are alphabetical" is gone.
2. **Maamar order inside a parsha** (gap 11). **Done in part**: the piece's `Subject.ord` (`ord_method` `occasion`, team 5) orders the classes: the day of the year the maamar is for, then chabad.org's table of contents (`ext_ord`; 91 of his 118 pieces have a chabad.org text, `ext_url`), then the name. So a Chanukah maamar comes before the parsha's own in Miketz, and a maamar the table of contents does not list comes after the others, by name; the parsha page says so. The parsha page reads `Piece.ord` (unified pieces `ord`, carried with `section` / `section_method` and `ord_method` since 2026-12-14, integration-todo row 22; the same value as the piece's `Subject.ord`, so no page changed). **Open**: the printed order where the occasion differs from the page order, and for the maamarim with no `ext_ord` (`unified/docs/maamarim.md` 5).
3. **Tanya front matter order** (gap 7). **Done**: `Subject.ord` puts דף השער (1) and the introductions before chapter 1, and the Tanya pages order chapters by it, so "start here" opens the title page. `Series.r` of 1006848 still has הקדמת המלקט before דף השער (`series_pos` uses the pre-d1-13 section order: an upstream fix); the site no longer orders chapters by `Series.r`.
4. **Three unjoined parts** (gap 2). **Done**: 1013300–1013302 are one class (`chelek_run`, unit 1013300, parts א, ב, ג by `units[].ord`). The site's `unjoined` / `mergeUnjoined` and their note are gone.
5. **Two introductions with no `section`. Done upstream** (integration row 24, `section_method` `title`): 1006989 (`שער היחוד והאמונה (הקדמה)`) is `sec:tanya/shaar_hayichud:חינוך_קטן`, the gate's introduction; 1008228 (`הקדמה לפרקי אבות`) is the new front-matter section `sec:pirkei_avos:הקדמה` (Introduction, `ord` 1). Both pages now open with them under their own heading, in `Subject.ord`; the "Not filed under a chapter" group is empty for him and stays only as a guard.
6. **A wrong file at the source** (gap 10). **Done**: 1013273 and 1013259 carry `otzer_same_bytes_different_title` and are both kept (not merged); the class page notes the flagged part (the flag, not a hand list), and the Vayeshev class shows all three parts.
7. **Section labels in Igeres HaKodesh** (gap 7). **Done**: all 32 read `סימן`.
8. **Megillas Esther** now has `cal:06-14` (Purim) (gap 9 fills), so the archive's day pages reach it.
9. **Speaker record** (gap 18). **Done**: `name_en` "Rabbi Boruch Wilhelm" (`name_en_method` `id3_artist`), slug `rabbi-boruch-wilhelm`. The home page's heading reads the record (`ctx.speakerHtml`), and since 2026-12-14 so does the site's name (header, titles, registry): `site.json` sets `name_from: "speaker"` (framework option, `build/config.ts` `resolveName`, integration-todo row 25) instead of a hand-set `name`, and the warning that compared the two is gone.
10. **No dates** (gap 1). Still none: 0 of his 716 rows has a stated date (`class_date.taught_year`); every row has a ceiling (the otzer upload), which is not a class date. No "new" or "by year" page.
11. **No short label for a class.** The 4 maamarim with two classes each (a maamar and its ביאור, or הא'/הב': בהעלותך את הנרות, מים רבים, ואלה המשפטים, לויתן זה יצרת) share one `piece_sid`; the site shows `Unit.title` whole for those. **Open**: a unit-level short label (with a `*_method`) or a piece sid per class.
12. **English section labels** (gap 7). **Done**: `sec:torah_or:megillas_esther` is "Megillas Esther", the Tanya front matter has English labels; the parsha grid's hand-set English label (`params.extra[].label`) is gone. `params.extra` still places Megillas Esther after Tetzaveh in the chumash grid (a section with no parsha).
13. **English labels on his pieces** (gap 11 **Open**): no English source for Torah Or / Likkutei Torah maamar names.

## Acceptance
- The home total is 716 recordings and 344.4 h (pipeline d1-13). **[V]**
- `find dist/mini/baruch-wilhelm -type d -name page` is empty. **[V]**
- Each Tanya book plays from its first class to its last in order (one queue per book page), the title page first. **[V]**
- Every count opens exactly its rows. **[V]**
- `npm run check:consumable` passes. **[V]**

## Review (2026-12-14)
A second pass over the built site (desktop 1366 and phone 390 screenshots, en and he; all checks rerun):
- Part labels read the part's place in its unit (`units[].ord` of `Unit.r.length`), so the Vayeshev class with its copy left out says "Part 1 of 3", "Part 3 of 3", not "1 of 2", "2 of 2".
- The Megillas Esther cell and page had a Hebrew-only name in the English chrome; it had a configured English label until the subject got one (gap 12, now the data's).
- A parsha page's chumash in its subtitle links to that chumash on the grid (`/parsha/#<chumash>`), the missing breadcrumb level.
- "classes" in Hebrew was "שיעורים", the same word as "recordings" beside it; it is now "יחידות לימוד".
- On a phone the five Tanya books on the home page are compact rows, not tall cards (home 2,690 px → 2,350 px).
- No site code splits or matches a title or label: the only string work is on sids and route paths (the Tanya book slug from its `work` sid, which matches the tanya site's book routes).

## Verdict
Built (2026-12-14). The `speaker-review.md` verdict file is not in this branch; the verdict is recorded here.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 735 → 781 recordings, 353 → 365 h. The [V] counts above are from before. His 46 channel talks are on `/talks/` (`lib.ts` `talkRows`). Those with no topic or occasion go under "Short talks on the @chassidus YouTube channel".
