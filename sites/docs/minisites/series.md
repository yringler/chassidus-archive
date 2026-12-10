# series — קורסים שלמים, מתחילה ועד סוף

Spec for the mini-site at `/series/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Listeners who want to commit to one teacher and one sefer from the first class to the last: commuters, people returning to learning, anyone who asks "what should I listen to next?" and wants the answer to last a year.

## Purpose
A catalogue of the complete long courses in the archive, with honest sizes and a place-keeper.

## Data selection
Canonical recordings with a `series_id`, grouped by series; a series is listed when its canonical hours are 20 or more.

| Slice | Filter | Count |
|---|---|---|
| Series with canonical recordings | distinct `series_id` | **[V]** 527 (628 raw rows in `unified/data/series/`) |
| 20 h or more | sum of `duration_s` ≥ 72,000 | **[V]** 74 series; 6,916 rec / 4,864 h; 21 teachers |
| 10 h or more | | **[V]** 122 series (listed under "shorter courses") |
| By sefer (20 h+) | Likkutei Amarim 23; Sefer HaMaamarim 12; Shaar HaYichud 7; Igeres HaKodesh 5; Samach-Vav 5; Igeres HaTeshuva 3; Torah Or 3; Likkutei Torah 3; Derech Mitzvosecha 3; Kuntres HaAvoda 2; Siddur 1; Or HaTorah 1 | **[V]** |
| By label | לשון הקודש 4,208; yi 1,446; אידיש 837; English 425 | **[V]** rows in the 74 |
| Part numbers | `part_no` set | **[V]** 6,536 of the 6,916 rows |
| Largest (raw) | R' Yoel Kahn, Sefer HaMaamarim (Yiddish): 639 rec / 415 h; R' Zushe Alperovitz, Sefer HaMaamarim: 244 / 253 h; R' Y.Y. Jacobson, Likkutei Amarim (English): 300 / 226 h | **[V]** `unified/data/series/` |

**[V]** otzer series are groups by (speaker, work, language), so one "series" can hold several separate courses (R' Yoel Kahn's 154 Sefer HaMaamarim classes are many maamarim, not one course). **[E]** Such groups are shown as a *library* (sub-courses by class) rather than one progress bar; the rule is: more than 40 classes in an otzer group → library.

**[V]** 15 otzer series link to an HM series at tier A (`unified/data/series_links/`); after de-duplication they appear once.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/series/` | `home` | "continue" row; the catalogue with filters (sefer, teacher, language, length) |
| `/series/c/<ser_id>/` | `course` | the course: classes in order, hours, progress, next-up. 200 listed classes a page (gap and copy stations do not count), so every course is one or two pages. A course over 200 classes whose classes fall in runs of 10 or more per volume gets volume headings and a "Volumes" contents line (today only R' Yoel Kahn's Sefer HaMaamarim library, `/series/c/1001575/`, 314 classes in 7 runs) |
| `/series/sefer/<work>/` | `shelf` | the courses on one sefer compared: teacher, hours, classes, language |
| `/series/teacher/<speaker_id>/` | `shelf` | one teacher's courses |
| `/series/how/` | `prose` | how progress is kept (in this browser only) |

About 170 static pages **[E]**.

## Distinctive features
- **Compare before committing.** A sefer page is a table: Likkutei Amarim has 23 courses of 20 to 226 hours; the table shows hours, average class length, language, and whether the recording set has gaps in its part numbers.
- **Progress as the product.** Each course has a rail of stations (classes); heard ones fill in; "next up" is always one tap. Export/import of progress as a small JSON file, since there are no accounts.
- **Pace calculator.** "At 30 minutes a day you finish in 14 months."
- **Gap honesty.** Missing part numbers are shown as empty stations, not hidden.

## Visual theme: a course catalogue with transit rails
Clear, systematic, encouraging. Cool white ground, violet brand, each course a coloured line with stations like a metro map. Tabular numerals, plain sans type. The reason: the promise here is structure and completion; a rail with stations is the most direct picture of "where am I, how far to go".

- **Web Awesome:** `wa-theme-shoelace wa-palette-shoelace wa-brand-purple wa-light`. Pro alternative: Tailspin.
- **Fonts:** IBM Plex Sans Hebrew for headings and body (400, 500, 700); numerals IBM Plex Mono.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "IBM Plex Sans Hebrew", "IBM Plex Sans", system-ui, sans-serif;
  --wa-font-family-body: "IBM Plex Sans Hebrew", "IBM Plex Sans", system-ui, sans-serif;
  --wa-font-family-code: "IBM Plex Mono", ui-monospace, monospace;
  --wa-font-size-scale: 1;
  --wa-font-weight-heading: 700;
  --wa-border-radius-scale: 0.6;
  --wa-space-scale: 1;
  --ms-brand-key: #5b3fd1;
  --ms-line-1: #5b3fd1; --ms-line-2: #0d9488; --ms-line-3: #d9480f; --ms-line-4: #2563eb;
  --ms-line-5: #be185d; --ms-line-6: #4d7c0f;      /* a course's line colour = hash(ser_id) mod 6 */
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f8f8fc; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #eeeef6; --wa-color-surface-border: #dcdcec;
  --wa-color-text-normal: #1a1a2b; --wa-color-text-quiet: #5f5f78; --wa-color-text-link: #4c33b8;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #111120; --wa-color-surface-raised: #1a1a2e;
  --wa-color-surface-lowered: #0b0b16; --wa-color-surface-border: #2d2d48;
  --wa-color-text-normal: #ededfa; --wa-color-text-quiet: #a1a1bd; --wa-color-text-link: #b3a4f5;
}
.rail { border-inline-start: 4px solid var(--line); }
.station { inline-size: 0.9rem; block-size: 0.9rem; border-radius: 50%; border: 3px solid var(--line); background: var(--wa-color-surface-raised); }
.station.heard { background: var(--line); }
.num { font-family: var(--wa-font-family-code); font-variant-numeric: tabular-nums; }
```

Layout personality: the catalogue is a sortable table on desktop and stacked cards on a phone; course pages are one rail down the start edge.

## Data needs
Concept items 1 (with `order`), 2, 4. Specific: per series the canonical member rids in order, gaps in `part_no`, a cleaned display label (HM labels are category paths; otzer labels are `work | lang | N classes`), and for otzer groups the class boundaries (`otzer_shiur_id`).

## Acceptance
- 74 courses of 20 h or more are listed; the Likkutei Amarim sefer page compares 23.
- A course's hours equal the sum of its listed classes.
- Progress survives a reload and can be exported and re-imported.
- An otzer group of more than 40 classes renders as a library of sub-courses.

## Layout (2026-12-10)
- A course with volumes has an overview page (volume index) and one page per volume (`v<k>/`, `v<k>/page/2/`), with a parts strip and prev/next between volumes. Classes are closed groups; over 8 classes they come in buckets ("Classes a–b"). The next-up link uses the page URLs in the course shard (`u`).
- Home: the catalogue grouped by sefer, each group closed, with an index.
