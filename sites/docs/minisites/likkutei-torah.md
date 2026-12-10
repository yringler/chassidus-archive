# likkutei-torah — תורה אור ולקוטי תורה

Spec for the mini-site at `/likkutei-torah/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People who learn "the Chassidishe parsha": a maamar of Torah Or or Likkutei Torah each week. It overlaps `parsha`, but this audience follows the *sefer* (its own order, its own maamarim, its own favourite teachers) and wants every maamar of it, including Shir HaShirim, Megillas Esther and the yom tov sections.

## Purpose
The two sefarim as one table of contents, maamar by maamar, with every class on each.

## Data selection
`has(work,"work:torah_or") or has(work,"work:likkutei_torah")`, plus gurari's rows for the two works.

| Slice | Filter | Count |
|---|---|---|
| Both | as above | **[V]** 1,674 rec / 1,109 h; 42 speakers; 304 maamarim (pieces); 1,665 rows carry a piece; 52 parshiyos; 683 rows carry a calendar sid |
| Torah Or | `has(work,"work:torah_or")` | **[V]** 877 / 537 h; 146 pieces; R' Boruch Wilhelm 292, R' Ch. Sh. Deutsch 122, R' Yoel Kahn 77, R' Fishel Oster 74, R' Zalman Gopin 69 |
| Likkutei Torah | `has(work,"work:likkutei_torah")` | **[V]** 802 / 576 h; 160 pieces; R' Boruch Wilhelm 125, R' Fishel Oster 79, R' Y.Y. Ofen 76, R' Yoel Kahn 75, R' Ch. Sh. Deutsch 74 |
| Sections | `sec:torah_or:*`, `sec:likkutei_torah:*` | **[V]** 32 and 47 sids (chumash level and parsha level; `megillas_esther` 123 rows) |
| gurari | `u_work` | **[V]** 14 Torah Or, 9 Likkutei Torah |
| English | | **[V]** almost none (2 rows): the site is Hebrew/Yiddish |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/likkutei-torah/` | `home` | the two sefarim side by side as two "title pages"; each part's count opens that part in the sefer's table of contents (`/likkutei-torah/<sefer>/#part-<n>`, the block whose heading carries the same count); this week's maamarim |
| `/likkutei-torah/torah-or/`, `/likkutei-torah/lt/` | `toc` | sections in the sefer's order, each with its maamarim |
| `/likkutei-torah/<sefer>/<section>/` | `toc` | the maamarim of one parsha or section; under each, its teachers with their counts, each opening that teacher's group on the maamar page (`#t<id>`), not his whole run |
| `/likkutei-torah/<sefer>/<section>/<piece>/` | `piece` | one maamar: teachers and their parts |
| `/likkutei-torah/teachers/<speaker_id>/` | `site:teacher` | one teacher's run through the sefer in printed order, a heading per section (series subheadings when a section mixes his series). Over 400 classes (R' Wilhelm, 417): an outline by sefer, each count opening `/likkutei-torah/teachers/<id>/torah-or/` or `/lt/` (292 and 125) |

About 400 static pages **[E]**.

## Distinctive features
- **The sefer's order**, not the calendar's: Torah Or runs Bereishis–Shemos with Chanuka, Purim and Megillas Esther; Likkutei Torah runs Vayikra–Devarim with Shir HaShirim and the yamim tovim. **[G]** The section order must be supplied as a list; the sids do not encode it.
- **Coverage map.** The table of contents marks which maamarim have no class yet (the gaps are information for teachers and for the owner).
- **"This week in the sefer"** links from `parsha` and back.

## Visual theme: an old printed page
Sepia and letterpress. Cream paper, brown-black ink, the table of contents set in two justified columns like the printed sefer, with dotted leaders to the counts. Ornament is limited to one printer's rule. The reason: this audience knows the physical sefer intimately; echoing its page makes the site familiar and sets it apart from `parsha`'s magazine.

- **Web Awesome:** `wa-theme-shoelace wa-palette-shoelace wa-brand-yellow wa-light`. Pro alternative: Premium.
- **Fonts:** Hebrew and Latin headings and contents Tinos (400, 700); UI Heebo (400, 500).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Tinos", serif;
  --wa-font-family-longform: "Tinos", serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.04;
  --wa-border-radius-scale: 0.15;
  --wa-space-scale: 1;
  --ms-brand-key: #5a3a1e;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f4ecd9; --wa-color-surface-raised: #faf4e6;
  --wa-color-surface-lowered: #eadfc6; --wa-color-surface-border: #cdbb96;
  --wa-color-text-normal: #2a1d10; --wa-color-text-quiet: #6f5d45; --wa-color-text-link: #5a3a1e;
  --wa-shadow-s: none; --wa-shadow-m: none;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #1b1611; --wa-color-surface-raised: #241d16;
  --wa-color-surface-lowered: #120f0b; --wa-color-surface-border: #3d3226;
  --wa-color-text-normal: #eee2c9; --wa-color-text-quiet: #a8997c; --wa-color-text-link: #d9b47a;
}
.toc { columns: 2; column-rule: 1px solid var(--wa-color-surface-border); font-family: var(--wa-font-family-longform); }
.toc li { display: flex; } .toc li::after { content: ""; flex: 1; border-block-end: 1px dotted currentColor; order: 1; }
```

Layout personality: two "pages" side by side on desktop like an open book; one column on a phone; counts at the line ends.

## Data needs
Concept items 1–3, 5, 7. Specific: an ordered section list per sefer (the [G] above) and each piece's section.

## Acceptance
- The two tables of contents follow the printed order.
- 304 maamar pages; a maamar with several teachers shows them grouped.
- A maamar with no recordings is not listed as a link (or is listed greyed, if the section list includes it).

## Layout (2026-12-10)
- Teacher pages: one closed group per section (over 12 sections: runs of about 8, the sections nested), with a link to every teacher on that section; a run of mostly one-class sections stays one plain list.
- Sefer tables of contents: one closed group per chumash.
