# reb-zushe — ר' זושא אלפרוביץ

Spec for the mini-site at `/reb-zushe/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site folder: [../../minisites/sites/reb-zushe/](../../minisites/sites/reb-zushe/README.md).

## Audience
Listeners who want to learn a maamar of the Rebbeim properly: one maamar, line by line, over many classes of about an hour, with the text open beside them. They come for one course and stay with it, often ahead of the Yom Tov the maamar belongs to. Reb Zushe Alperovitz (unified speaker 27) is over the 250-hour line of the speaker mini-site rule (AGENTS.md).

## Purpose
The archive speaker page gives counts, the series site gives one 244-row otzer series, and the maamarim and moadim sites show him as one teacher among several. None shows him as what he mostly is: a shelf of thirteen finished line-by-line courses, each one maamar, with the maamar's PDF. This site does that: each course plays in order with progress (by hours) and next-up; the courses are grouped by occasion, so a listener can pick one for the coming Yom Tov; his summaries, each a whole maamar in one class, are a shelf beside them.

## Data selection
`{"speaker": 27}`, canonical rows. Every count below was measured on the data build `6643e28c6a227950` **[V]**.

| Slice | Rule (fields) | Count |
|---|---|---|
| All | `speaker(27)` | **[V]** 275 rec / 284.5 h; otzer 271, HM 4; `l` he 271, yi 4; all playable |
| Courses | a `units.json` unit with 8 or more of his rows (`min: 8`), in `units[].ord` order | **[V]** 13 courses, 241 rec / 250 h: 44, 31, 22, 22, 21, 19, 16, 15, 13, 13, 9, 8, 8 classes; each is one `piece_sid`; all 13 units have `pdf` |
| By sefer | rows' `rebbe` + `pieces.json` `owner` | **[V]** Rashab · Sefer HaMaamarim 6 (5659 ×2, 5661 ×2, 5664, 5668); Rayatz · Sefer HaMaamarim 2 (5703); the Rebbe · Melukat 5 (5728 ×2, 5731, 5741 ×2) |
| Summaries | `class_kind.kind` `summary` (unified `recording_facts.class_kind`, method `title`) | **[V]** 17: Samach-Vav 13 rows on 12 maamarim (`hemshech.maamar`; והי' אור הלבנה has two parts), Melukat 3, HM 487 (Yiddish, Sefer HaMaamarim 5659, no piece) |
| More | not a summary, not in a course | **[V]** 17: Tanya ch. 1–5 9 (`section`), `genre:ideas` 6 (3 concept shiurim, תפילת הנפש ותפילת הגוף ×2, and HM's Tishrei talk in Yiddish), `genre:farbrengen` 2 (HM, Gimmel Tammuz 5770) |
| Occasions | `cal` with `cal_role` "occasion"; a month dropped when one of its days (Subject.parent) is also on the row | **[V]** 252 rows on 10 occasions: Rosh Hashana 154 (7 courses + 1), Sukkos 23, Shmini Atzeres 1, 11 Nisan 19, Shavuos 25, 3 Tammuz 10, 12 Tammuz 15, Elul 2, 18 Elul 1, Sefiras HaOmer 2; 23 rows have none |

241 + 17 + 17 = 275: the build fails if a row of `/summaries/` or `/more/` falls in no group or in two.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | hero; what a course is (one line); continue; four doors (Courses 241, By occasion 252, Summaries 17, More 17); "start here" (3 hand-picked steps, draft for owner review; a step's `then` links the courses to go on to); the 13 courses under occasion headings (closed groups, Rosh Hashana open), each linking to its occasion page |
| `/courses/` | `site:courses` | the 13 by Rebbe and sefer, then the maamar's year; a contents line per course (name, year, sefer, classes, hours, PDF mark) and a tick bar of progress, one tick per class |
| `/courses/:unit/` | `site:course` → framework `course` `by: "unit"` | one course in part order, progress by hours, next-up, mark-heard; chips: the PDF, the text online (`Piece.ext_url`), its occasion, its sefer group; out: the same maamar on `/maamarim/m/<sha10>/`, the occasion on `/moadim/<slug>/` |
| `/occasions/`, `/occasions/:cal/` | `site:occasions` | the 10 occasions in calendar order with counts; each page: its courses, then single classes; link to moadim. `:cal` is `ctx.sectionKey(sid)`, the key moadim uses for the same occasion (`01-01`, `sefiras-haomer`, `12`) |
| `/summaries/` | `site:groups` (`kind: "summary"`) | Samach-Vav (by place in the hemshech, "N of 42", each linking to `/hemshechim/samach-vav/m/<key>/`), Melukat (each linking to the maamarim site), and the one HM summary; closed groups, small ones open |
| `/more/` | `site:groups` (`kind: "other"`) | Tanya by chapter (linking `/tanya/likkutei-amarim/<n>/`), classes on concepts (`genre:ideas`), the farbrengen (`genre:farbrengen`) |
| `/about/` | `prose` | draft, for owner review |

29 pages. Breadcrumbs from the URL: Home → Courses → maamar, Home → Occasions → occasion. No list over 44 rows; no `page/` directory.

Not built, on purpose: a "by language" page (271/4: a chip on each row is enough) and a "by year taught" page (5 of 275 rows have a stated date, see gaps).

## Visual theme: a page of a sefer under a lamp
Quiet and narrow (54 rem column); cream paper, a plum header band with a lamp-gold rule; headings in David Libre, body Assistant; courses as table-of-contents lines with dotted rules; the progress bar is a row of ticks, one per class. No other site uses this plum.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-purple wa-light`; `brand_key` `#5c2d6b` (brand-scale passes).
- **Fonts:** `david-libre`, `assistant`.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "David Libre", "Frank Ruhl Libre", serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-font-size-scale: 1.04; --wa-border-radius-scale: 0.4;
  --ms-column: 54rem; --ms-plum: #5c2d6b; --ms-lamp: #b8862e;
}
:where(:root), .wa-light {
  --wa-color-surface-default: #f8f3e8; --wa-color-surface-raised: #fffcf4;
  --wa-color-surface-lowered: #efe7d6; --wa-color-surface-border: #ddd1ba;
  --wa-color-text-normal: #2a2230; --wa-color-text-quiet: #6b6070; --wa-color-text-link: #5c2d6b;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #1b1620; --wa-color-surface-raised: #241d2a;
  --wa-color-text-normal: #eee6da; --wa-color-text-link: #d3b1df; --ms-plum: #c9a2d8;
}
```

## Data gaps (fix upstream, never in the site)
Switched to the new fields on 2026-12-14 (pipeline d1-13; `../integration-todo.md` "Data gaps from the speaker mini-sites"):

1. **Class kind: done.** `/summaries/` and its door are the rows with `class_kind.kind` `summary` (17: the 16 otzer summaries by the title marker, and HM 487 by its title; method `title`), not "a piece and no course" any more; the shelf is called Summaries. Every course row is `course_part` (`class_parts`). Since 2026-12-14 the pages select them with the framework's select operator `{"class_kind": "summary"}` (and `{"not": …}` for `/more/`; integration-todo row 25); the site's own `kind` parameter and `byKind` filter are gone. Pages unchanged.
2. **Recording date: done upstream, too few to use.** `class_date` states a year on 5 of 275 rows (HM 4 by file name, otzer 1 by ID3: 5768, 5770 ×2, 5772, 5779); the 271 otzer rows have only an upload `ceiling` (2014). Still no "years he taught" view and no chronological course order.
3. **Hemshech position is there, the piece link is not. Open.** Rows carry `hemshech.maamar` (all 13 Samach-Vav rows), so the site orders them and prints "N of 42" from it; but `hemshechim.json` maamar entries carry no `piece_sid`. Add `piece_sid` to each maamar entry (the hemshechim spec has the same gap).
4. **HM 487 "סיכום - 1"** has section 5659 and no `piece_sid`: which maamar it summarizes is unknown. Now on `/summaries/` under its own heading, which says so. **Open.**
5. **Pieces have no English label. Open** (`label_en` is null on his 28 pieces: no English source); English chrome shows Hebrew maamar names (bidi-isolated).
6. **No speaker bio field. Open** (no source has one, gap 14). `/about/` is hand content, marked draft.
7. **Genre on the non-maamar rows: done.** The 5 otzer rows are `genre:ideas` (`facet_fill_method` `oz_subject_ideas`); `/more/` now groups by genre: Tanya, `genre:ideas` (6, with HM's Tishrei talk), `genre:farbrengen` (2).
8. **Piece owner mix. Open** (owner decision 4: owners stay). לך אמר ליבי תש"כ is owned by `work:kuntresim` and אני לדודי תשל"ב by `rebbe:rebbe` though both rows carry `work:sefer_hamaamarim_melukat`; the summaries shelf shows the owner as given.
9. **Piece label with gershayim: done upstream.** `piece:rayatz:5703:יוט_של_רה` is `יו"ט של ר"ה` (`pieces.label_from_titles`); the course card and page print it as given, no site change.
10. **Spoken language: done upstream.** `spoken_lang` `he` on the 271 otzer rows (`otzer_lang`); the 4 HM rows are null. The row chip still shows `l` (he 271, yi 4), which agrees.

## Acceptance
- 275 rows, 284.5 h (build prints 275 / 285 h).
- 13 course pages with 44, 31, 22, 22, 21, 19, 16, 15, 13, 13, 9, 8, 8 classes in part order, each with a PDF link. **[V]**
- `/occasions/01-01/` holds 154 rows: 7 courses (153) plus 1 single class. **[V]**
- No `page/` directory; `check:consumable`, `check:pages`, `check:links` and `check:mini` pass. **[V]**
- Phone (390 px): course cards stack the name over the sefer and the counts, so long maamar names keep the full width. **[V]**

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 308 → 354 recordings, 354 → 416 h. The [V] counts above are from before. All 46 new rows go to `/more/`.

## His Google Drives (2026-12-25)

The `alperowitz` project became a default source ([drives-default.md](drives-default.md)): 352 → 1,093 recordings, 418 → 1,222 h. A folder of his Drive that is a series is a course, so the thirteen courses above are now 58. `/courses/` groups them by Rebbe and sefer, closed. `site.json` `series_min` is the fewest recordings a Drive series needs to be a course (4); the rest are in `/more/`.
