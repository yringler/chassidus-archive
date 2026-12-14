# jacobson — ר' יוסף יצחק יעקבסאהן

Spec for the mini-site at `/jacobson/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours).

## Audience
English-speaking learners who want to go through Tanya with one teacher, class by class, from the introduction to chapter 53: a finished course of 150 classes. Second, Yiddish listeners who want his sichos and shiurim, which no other site gathers.

## Purpose
The archive's speaker page is one outline of 437 rows, and `/tanya/teachers/23/` shows his Tanya as one teacher among many. Neither treats the English Likkutei Amarim as what it is: a course with a beginning, an order and an end. This site is a course reader (where am I, what is next), an honest second course (Igeres HaTeshuva, unfinished), and a Yiddish door.

## Data selection
`{"speaker": 23}`, canonical rows only. Name from `speakers.json` as is.

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(23)` | **[V]** 437 rec / 345.2 h (462 raw; the 25 copies are otzer Yiddish copies of HM items) |
| English | `l` = en | **[V]** 337 / 258 h |
| Tanya course | `series_id` 55898 | **[V]** 300 / 226 h: Overview unit 10 (intro 6, summations 4), chapters 1–53 with 2–10 rows each |
| Igeres HaTeshuva | `series_id` 56022 | **[V]** 30 / 22 h, chapters 1–6; 9 rows `dead` with `play: null` (ch. 4: 4, ch. 5: 2, ch. 6: 3) |
| More in English | en, not 55898/56022 | **[V]** 7 (Torah Or 2, Emunah 2, through the year 3) |
| Yiddish | `l` = yi | **[V]** 100 / 87 h |
| Likkutei Sichos | yi and `work:likkutei_sichos` | **[V]** 39 / 38 h, 12 volumes |
| Farbrengen 5772 | yi, `genre:farbrengen`, `year:5772` | **[V]** 10 / 7.9 h |
| Shiurim | yi, no `work`, not farbrengen | **[V]** 37 / 24 h; every row has a `cal` or a `topics` tag |
| Sefarim | yi, a `work` other than Likkutei Sichos | **[V]** 14 / 17 h (Tanya 8, Derech Mitzvosecha 2, Reshimos 2, Sefer HaSichos 2) |

## Pages and navigation
| Route | Module | Content | Fields |
|---|---|---|---|
| `/jacobson/` | `site:home` | hero; "Start Tanya from the beginning" (Historical Overview → General Overview → Author's Forward → Chapter 1), course progress and next-up; a Yiddish entry "אידיש: שיחות און שיעורים"; continue listening; the English courses (3 doors, each counting its own page; no English total, since no page holds all 337) and the Yiddish room (4 doors; its total links to `/yiddish/`) | `l`, `series_id`, `duration_s` |
| `/tanya/` | `site:course` grid | intro card, 53-cell chapter grid (count and hours per cell, a bar that fills as the visitor listens), summations card; hours progress; next-up across the whole course | `series_id`, `section` → Subject `n`, `units[].ord` |
| `/tanya/intro/`, `/tanya/summations/` | `site:course` | the Overview unit's two halves, from two rid lists in `site.json` (gap 1) | `id` |
| `/tanya/<n>/` | `site:course` | the chapter's recordings in `units[].ord` order, mark heard, chapter progress; "Next: Chapter n+1" after the last; chapter strip and prev/next; other teachers on the `tanya` site (labeled with the course and chapter); his Yiddish class where one has the chapter's `section` (ch. 1–2) | `units[].ord`, `section` |
| `/igeres-hateshuva/`, `/<n>/` | `site:course` | as above; cells 7–12 "not recorded"; dead rows are source links | `dead`, `play`, `link` |
| `/yiddish/` | `site:yiddish` | four doors, each count the rows of its page; the build fails when a row is on two pages or none | the pages' `where` |
| `/yiddish/likkutei-sichos/` | `site:shelf` | 12 volume groups; a sicha's parts together; link to `/parsha/<key>/` | `section`, `title_part`, otzer `units`, `parsha` |
| `/yiddish/farbrengen-5772/` | `site:shelf` flat | 10 parts, play through | `title_part.n` |
| `/yiddish/shiurim/` | `site:shelf` | Pesach, Bein HaMetzarim, 15 Av, Tishrei (by `cal`); Geula and Moshiach, Techiyas HaMeisim, Nisyonos (by `topics`) | `cal`, `topics` |
| `/yiddish/sefarim/` | `site:shelf` | by sefer | `work` |
| `/more/` | `site:shelf` | Torah Or, Emunah, through the year | `work`, `topics`, `cal` |
| `/about/` | `prose` | short bio, **draft for owner review** (owner decision 2); sources |

71 static pages **[V]**, 1.6 MB. No list over 60 rows, nothing paged. Breadcrumbs on every page (Reb Yossi Jacobson → Tanya: Likkutei Amarim → Chapter 12).

## Distinctive features
- **The chapter grid**: 53 numbered squares that fill (`--p`, client hook `data-ms-ids-groups`) as classes are heard.
- **Next class across chapters**: the course's next-up shard carries each stop's URL (`u`, an additive option of the shared `data-ms-next` hook), so "Next up" from the last class of chapter N opens chapter N+1.
- **Honest gaps**: Igeres HaTeshuva says it stops at chapter 6, shows 7–12 as unrecorded and the 9 dead files as source links.

## Visual theme: the lecture hall
English-first, `dir_default: "ltr"` (75% of the hours are English); Hebrew chrome via the toggle (owner decision 9), which also turns the Yiddish rooms RTL.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-cyan wa-light`.
- **Fonts:** Source Serif 4 (headings, class titles), Source Sans 3 (body), Frank Ruhl Libre (Hebrew and Yiddish headings and Yiddish row titles), Assistant (Hebrew body).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Source Serif 4", "Frank Ruhl Libre", Georgia, serif;
  --wa-font-family-body: "Source Sans 3", "Assistant", system-ui, sans-serif;
  --wa-border-radius-scale: 0.8;
  --jc-ink: #12504a;    /* brand key */
  --jc-amber: #c98a1b;  /* playing row, progress, cell bars */
  --jc-paper: #faf6ee;
}
```

Layout: an ink header with an amber rule; the start-here block as an ink panel with numbered amber steps; doors with an ink top edge; the chapter grid in 11 columns on desktop.

## Data needs (fix upstream in `unified/`, never in the site)
1. **Intro and summations have no place in the sefer.** The 10 rows of unit 56006 ("Overview") carry no `section`. Add a hakdama section and a summation marker (or split the unit) so order is hakdama → 1–53 → summations by field. Until then `site.json` names the two halves as rid lists.
2. **Two sides of one class.** No field joins side a and side b or numbers the lessons (150 title pairs in 55898, 15 in 56022, no `title_part`); lesson number and side exist only in the audio filename. Add lesson/side fields with a `*_method`, documented and tested. Until then the rows are listed unjoined in `units[].ord` order.
3. **`part_no` is wrong on the 4 summation rows** (25, 25, 53, 53), apparently read from "Chapters 1-25" / "Chapters 26-53".
4. **Likkutei Sichos.** (a) No sicha id: `piece_sid` on 4 of 39 rows; a (volume, parsha, sicha) id would also join the otzer Va'era copy (3 rows, series 1006807) to the HM one. (b) `parsha` missing on the 3 otzer Va'era rows. (c) The volume subjects `sec:likkutei_sichos:vNN` have `n: null` and HM labels with a stray sicha suffix (`חלק ט"ז - שיחה ד` on v16; 20 of 35 volume subjects); the site names its 12 volumes in `site.json`.
5. **Yiddish Tanya hakdama** (2 rows, series 627) has no `section`; same fix as 1.
6. **Igeres HaTeshuva dead audio**: 9 rows with `play: null` and no `alts`; check other hosts.
7. **Series names** of 55898 and 56022 end in "/ Reb Yossi Jacobson"; the site sets its own titles in `site.json`.
8. **Parts of a Yiddish shiur.** 11 Yiddish rows are parts of 4 shiurim that share one title but have no `title_part` (3 "מיכלא דמהימנותא", 3 "מהותה של גלות", 3 "מט"ו באב סגולת לימוד התורה בלילה", 2 "קרבן פסח ברוחניות"), so `/yiddish/shiurim/` lists them unjoined. Their HM units are "ideas" categories (19243, 47770, ...) that mix unrelated items, so `units` cannot join them either. Add `title_part` (stem, n, with its `*_method`) from the HM source for these rows.

## Acceptance
- Home total 437 / 345 h. **[V]**
- `/tanya/` shows 53 chapters, none empty, counts summing to 300 with intro and summations. **[V]**
- Next-up after the last class of chapter 12 links `/jacobson/tanya/13/#r11362` (checked in a browser with chapters up to 12 marked heard). **[V]**
- Igeres HaTeshuva: 6 chapters, the "not finished" note, no player on the 9 dead rows. **[V]**
- No recording on two Yiddish pages (the build checks it). **[V]**
- `find dist/mini/jacobson -type d -name page` empty; `check:consumable`, `check:pages`, `check:links`, `check:mini` pass. **[V]**
