# rambam — רמב"ם, פרק ליום ושלושה פרקים

Spec for the mini-site at `/rambam/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People learning the Rebbe's daily Rambam cycle, in English or Yiddish, and people looking up one halacha's shiur. Many are not otherwise Chassidus listeners; this is the most self-contained body in the archive.

## Purpose
The whole Mishneh Torah as a map: fourteen books, their halachos, each chapter with its class in the listener's language.

## Data selection
`has(work, "work:rambam")`.

| Slice | Filter | Count |
|---|---|---|
| All | `has(work,"work:rambam")` | **[V]** 3,440 rec / 1,386 h; English 2,373, Yiddish-library 1,067; 3,028 rows carry a section |
| R' Shloime Schwartzberg (English) | `speaker(214)` | **[V]** 1,017; 1,000 chapter sids |
| R' Elazar Nisan Rubin (Yiddish) | `speaker(99)` | **[V]** 1,018; 1,005 chapter sids |
| R' Berel Bell (English) | `speaker(96)` | **[V]** 517 Rambam rows, 210 chapter sids; also Sefer HaMitzvos 339 / 68 h |
| R' Shimon Neubort (English) | `speaker(92)` | **[V]** 360; 356 chapter sids |
| Others (English) | Citron 180, Winner 96, Y. Avtzon 89, Greenberg 73 | **[V]** |
| Sections | distinct `sec:rambam/…` sids | **[V]** 1,094, of which 1,005 are chapters |
| Sichos and hadranim on the Rambam | `has(work,"work:hadranim")` | **[V]** 73 / 64 h, linked as a shelf |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/rambam/` | `home` | fourteen book tiles; "continue"; today's chapters when the schedule exists |
| `/rambam/<book>/` | `toc` | the halachos of the book with chapter counts |
| `/rambam/<book>/<halachos>/` | `toc` | chapters as a strip; which teachers cover each |
| `/rambam/<book>/<halachos>/<n>/` | `section` | one chapter: one row per teacher; prev/next chapter crosses into the next halachos |
| `/rambam/sefer-hamitzvos/` | `shelf` | R' Bell's classes by mitzvah number |
| `/rambam/hadranim/` | `shelf` | the hadranim classes |
| `/rambam/teachers/<speaker_id>/` | `site:teacher` | one teacher's full cycle with a coverage table per book. Up to 400 classes: the list under halachos headings (one or two pages). The two complete teachers (R' Elazar Nisan Rubin, speaker 99, 1,018, Yiddish; R' Shloime Schwartzberg, speaker 214, 1,017, English) get an outline of the 14 books instead, each count opening `/rambam/teachers/<id>/<book>/` (43–144 classes, halachos headings in the Rambam's order); classes on no halachos stay on the teacher's page |

About 1,100 static pages **[E]** (14 + ~83 halachos + ~1,000 chapters).

## Page layout (owner's rule, 2026-12-10)
Breadcrumbs and prev/next use the framework's `crumbs()` and `siblings()`. A chapter page's strip of chapters is the siblings strip. A teacher's page puts each book in a closed group, with a subhead per halachos, or puts each halachos in a closed group when the page holds one book. A teacher with more than 200 classes runs to page 2, and page 1 says why. `/sefer-hamitzvos/` has its mitzvah index in a closed box, then the classes in runs of 40 (closed groups `p-<from>`, each labelled with its first and last mitzvah). The classes cover two pages because one page would pass the 450 KB limit. The day pages (`/day/<MM-DD>/`) come from the shared `_lib/day.ts`.

## Distinctive features
- **Fourteen colours.** Each book has its own hue, used on its tile, its chapter strip and the progress ring; the palette is the site's identity.
- **Cycle progress.** A ring per book and a total out of 1,000 chapters from the local "heard" set.
- **Today's chapters.** From `@hebcal/learning` (`rambam1`, `rambam3`) through the calendar output; see [../owner-decisions.md](../owner-decisions.md).
- **Language is the first choice**, remembered: English (four teachers, one complete) or Yiddish (one complete).
- **Mitzvah index.** Sefer HaMitzvos titles are parsed (`P159`, `N323`) into positive/negative numbers for lookup **[G: 339 titles, format seen on a sample]**. (Pipeline d1-6: the parse is unified's `recordings.mitzvos`, method `title`, **[V]** 333 of 339 titles; the site reads `RecordingDetail.mitzvos`.)

## Visual theme: a codex
Ordered, dense, exact. A light grey-white ground, slate text, crimson brand, and fourteen book hues as thin rules and tabs. Tables rather than cards; small radius; numerals prominent. The reason: this is a legal code with a fixed structure of 14 / 83 / 1,000; the design should make position in that structure obvious at every moment.

- **Web Awesome:** `wa-theme-shoelace wa-palette-shoelace wa-brand-red wa-light`. Pro alternative: Matter.
- **Fonts:** Hebrew headings David Libre (500, 700); body Assistant (400, 600); Latin Source Serif 4 for headings.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "David Libre", "Source Serif 4", serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-font-size-scale: 0.975;
  --wa-border-radius-scale: 0.3;
  --wa-space-scale: 0.9;
  --ms-brand-key: #8c1c2c;
  /* the fourteen books, Mada … Shoftim */
  --ms-book-1: #8c1c2c; --ms-book-2: #b5473a; --ms-book-3: #c97b2a; --ms-book-4: #b79a22;
  --ms-book-5: #6f8f2f; --ms-book-6: #2f8f5b; --ms-book-7: #1f8a8a; --ms-book-8: #2b78b8;
  --ms-book-9: #3a5bb8; --ms-book-10: #5a48b0; --ms-book-11: #7d3fa6; --ms-book-12: #a03a8c;
  --ms-book-13: #a8325f; --ms-book-14: #5b6472;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f6f7f9; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #eceef2; --wa-color-surface-border: #d4d8e0;
  --wa-color-text-normal: #1e2530; --wa-color-text-quiet: #5b6472; --wa-color-text-link: #8c1c2c;
  --wa-shadow-m: 0 1px 3px rgb(30 37 48 / 0.12);
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #15181d; --wa-color-surface-raised: #1d2128;
  --wa-color-surface-lowered: #0f1115; --wa-color-surface-border: #303641;
  --wa-color-text-normal: #e9ecf1; --wa-color-text-quiet: #9aa3b2; --wa-color-text-link: #f08a96;
}
[data-book] { --book: var(--ms-book-1); border-inline-start: 4px solid var(--book); }
wa-tab::part(base) { border-radius: 0; }
```

Layout personality: a persistent three-level breadcrumb (book › halachos › chapter); chapter strips as numbered squares; desktop shows the book list as a fixed side column.

## Data needs
Concept items 1–3. Specific: Rambam sections in canonical order (books 1–14, halachos in the Rambam's order, chapters numeric) with Hebrew and English labels; HM's English book names appear in `hm_path` (`Sefer MaDah`) and can seed `label_en` **[E]**. 412 Rambam rows have no section (the Rebbe's sichos on the Rambam, introductions): they go to a "more" shelf.

## Acceptance
- Fourteen books; each chapter page of a spot-checked halachos (Shabbos, 30 chapters) offers an English and a Yiddish class.
- The total chapter count on the home page is 1,000 for the English complete cycle.
- Next-chapter from the last chapter of one halachos opens the first of the next.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 3,520 → 3,585 recordings, 1,455 → 1,479 h. The [V] counts above are from before. 56 of the 65 new rows are R' Bluming's, in `/more/`.

<a id="follow-along"></a>
## Follow along in the text (2026-12-24)

The owner asked for it on 2026-12-24. `/<book>/<halachos>/<n>/text/` (`site:text`, `modules/text.ts`) shows a chapter as printed and marks the place while a class that reads from it plays. It is the page of the Tanya site ([tanya.md](tanya.md#follow-along)) with this site's look. The text and the places come from the texts' Worker. How the classes were matched, and how accurately: [texts/docs/follow-rambam.md](../../../texts/docs/follow-rambam.md).

- **Yiddish classes only** are marked, and the pages say so: Reb Elazar Nisan Rubin's cycle, and some from the @chassidus channel. The transcripts of the English classes can't be compared with the Hebrew text.
- **Reb Shloime Schwartzberg's classes, in English, play beside the text with nothing marked** (asked for by the owner, 2026-12-24): 1,000 classes, one on each of 1,000 chapters. He is listed after the marked classes, and the page and the player say "The place is not marked in this class". His 17 other classes are on no chapter. The switch is `unmarked` in `config/follow.json`; the other English teachers are not in it.
- `/text/` (`site:texts`) lists the 1,009 chapters and texts of the introduction in 15 closed groups, by halachos, as strips of numbers. All of them have a class now; a chapter without one would be grey.
- The four texts of the introduction have pages under `/hakdamah/<text>/text/`. They are Wikisource's, under CC-BY-SA, and each page credits its own edition.
- **Ways in:** the menu, a chapter's page, "Follow in the text" on every row that has it, the player on every collection and in explore, the archive's pages of the chapter and of the class, and `/study-aids/`.
