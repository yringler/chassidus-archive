# reb-yoel — ר' יואל כהן

Spec for the mini-site at `/reb-yoel/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Students of Reb Yoel Kahn: yeshiva bochurim and mashpi'im who learn a maamar "with Reb Yoel", and listeners who want his farbrengens and his explanations of concepts. He is the largest single teacher in the archive after the Rebbe.

## Purpose
Everything he taught, arranged the way his students think of it: by sefer and maamar, by sugya, by farbrengen, with his long courses as courses.

## Data selection
`speaker(8)`.

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(8)` | **[V]** 4,787 rec / 3,443 h (5,887 raw: 1,100 are cross-site or in-site duplicates); HM 3,682, otzer 1,105; labels yi 3,681, אידיש 723, לשון הקודש 382 |
| Tanya | `and has(work,"work:tanya")` | **[V]** 1,165; the four phone-class series are complete cycles (HM 717, 690, 664, 651) |
| Sefer HaMaamarim Melukat | `…/sefer_hamaamarim_melukat` | **[V]** 1,147 |
| Sefer HaMaamarim | `…/sefer_hamaamarim` | **[V]** 748; the largest series in the archive is his: 639 rec / 415 h raw |
| Derech Mitzvosecha | | **[V]** 257 |
| Samach-Vav | | **[V]** 243 |
| Farbrengens | `and has(genre,"genre:farbrengen")` | **[V]** 546 |
| Concepts (HM "נושאים", `genre:ideas`) | | **[V]** 233 |
| Sugyos | `and has(topics,"topic:sugyos")` | **[V]** 176, with named sugya topics (`topic:sugya_*`) |
| Niggunim | `and has(genre,"genre:niggun")` | **[V]** 150 |
| Series | distinct `series_id` | **[V]** 289; 30 of them 10 h or more |
| Maamarim | distinct `piece_sid` | **[V]** 272 |
| Unsorted | no work and no genre | **[V]** 359, shown under "more" |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/reb-yoel/` | `home` | five doors (ספרים, מאמרים, סוגיות, התוועדויות, ניגונים); "continue"; the long courses |
| `/reb-yoel/sefarim/` and `/<work>/` | `toc`, `shelf` | his classes per sefer, by section. Sefer HaMaamarim (748) is an outline by decade of the maamar (`/sefarim/sefer-hamaamarim/5730s/`); each decade lists its maamarim, a maamar whose `/reb-yoel/maamarim/<piece>/` page holds exactly the classes counted linking there, the rest listed in place under the maamar's name |
| `/reb-yoel/courses/` and `/<ser_id>/` | `course` | the 30 long series, ordered, with hours |
| `/reb-yoel/maamarim/` | `toc` | the 272 maamarim by Rebbe and year; each links to `maamarim` for other teachers |
| `/reb-yoel/sugyos/` and `/<topic>/` | `shelf` | by named sugya |
| `/reb-yoel/farbrengens/` | `timeline` | by date and year (dated 5736–5787 across the farbrengen genre **[V]**) |
| `/reb-yoel/niggunim/` | `queue` | his niggunim, shuffle or by album |
| `/reb-yoel/about/` | `prose` | who he was; sources. **[G]** Biography text is not in the data: the owner supplies or approves it |

About 400 static pages **[E]**.

## Distinctive features
- **The courses shelf**: the complete cycles first, each with "N שיעורים · N שעות" and local progress.
- **Sugya index.** The named sugyos (שם אלקים ושם הוי', נס וטבע, ג' אופנים בהשפעת האור …) as a concept index: his signature way of teaching **[E]**.
- **Other copies collapsed.** Because 1,100 raw rows are duplicates, every row is the canonical one with fallback URLs; the page never shows the same class twice.
- **Template for more teachers.** This site's `site.json` with another `speaker_id` and theme is a new teacher site.

## Visual theme: a yeshiva notice board
Plain, strong, black on white. Heavy Hebrew headlines, a single red used for the playing item, no gradients, no rounded softness. Lists are tight and numbered. The reason: his teaching is exact and unadorned, and his listeners are yeshiva people who want the list, not a brochure.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-red wa-light`. Pro alternative: Brutalist.
- **Fonts:** Hebrew headings Secular One; body Assistant (400, 700); Latin Archivo (700) / Assistant.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Secular One", "Archivo", sans-serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-font-size-scale: 1;
  --wa-font-weight-heading: 400;       /* Secular One has one weight */
  --wa-border-radius-scale: 0.1;
  --wa-space-scale: 0.95;
  --ms-brand-key: #c62828;             /* the one red */
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #ffffff; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f2f2f2; --wa-color-surface-border: #1c1c1c;
  --wa-color-text-normal: #111111; --wa-color-text-quiet: #555555; --wa-color-text-link: #111111;
  --wa-shadow-s: none; --wa-shadow-m: 4px 4px 0 #1c1c1c;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #0e0e0e; --wa-color-surface-raised: #0e0e0e;
  --wa-color-surface-lowered: #1a1a1a; --wa-color-surface-border: #f2f2f2;
  --wa-color-text-normal: #f5f5f5; --wa-color-text-quiet: #aaaaaa; --wa-color-text-link: #f5f5f5;
  --wa-shadow-m: 4px 4px 0 #f2f2f2;
}
a { text-decoration-thickness: 2px; text-underline-offset: 0.2em; }
wa-card::part(base) { border: 2px solid var(--wa-color-surface-border); }
.playing { color: var(--wa-color-brand-50); }
```

Layout personality: a strict grid, big numbers on courses, hard offset shadows on the five doors; nothing floats.

## Data needs
Concept items 1–5. Specific: the `topic:sugya_*` subjects with labels; series labels cleaned for display (HM labels are full category paths).

## Acceptance
- The home page total is 4,787 (canonical), not 5,887.
- The four Tanya phone-class series appear as complete courses and play in order.
- A maamar page links to a `maamarim` page that exists.
- No class appears twice on any shelf.

## Layout (2026-12-10)
- Section pages over 200 recordings say why they are paged (the framework section does not).

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 5,055 → 5,252 recordings, 3,743 → 3,994 h. The [V] counts above are from before. Of the new rows, 120 go to `/maamarim/` and 77 to `/farbrengens/`.

## Chazara section (2026-12-23)

The owner decided that a chazara is not a farbrengen and that this site should have a section for it ([owner decision 20](../owner-decisions.md)). `/chazara/`, `/chazara/<year>/` and `/chazara/undated/` hold his 386 reviews of the Rebbe's farbrengens (346 h), by the farbrengen each reviews; `/farbrengens/` keeps the 410 recordings (487 h) of farbrengens he held. The home has six doors and the navigation eight entries. How it is laid out: [yoelchazara-default.md](yoelchazara-default.md#the-chazara-section-of-reb-yoel).
