# hemshechim — המשך תרס"ו והמשך תער"ב

Spec for the mini-site at `/hemshechim/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Advanced learners working through the Rebbe Rashab's two great hemshechim, usually over years, usually with one teacher. A small audience, but each person listens for hundreds of hours.

## Purpose
A map of each hemshech, maamar by maamar, and a way to follow one teacher's course through it without losing the place.

## Data selection
`has(work,"work:hemshech_samach_vav") or has(work,"work:hemshech_ayin_beis")`, plus gurari's Samach-Vav.

| Slice | Filter | Count |
|---|---|---|
| Both | as above | **[V]** 1,269 rec / 1,079 h |
| Samach-Vav | `has(work,"work:hemshech_samach_vav")` | **[V]** 876 / 725 h; R' Yoel Kahn 243, R' Meilich Zwiebel 219, R' Zalman Gopin 178, R' Leibel Altein 119, R' Y.Y. Ofen 60, R' Shlomo Kaplan 41 (English); 9 series; 62 pieces; 199 rows carry a parsha |
| Ayin-Beis | `has(work,"work:hemshech_ayin_beis")` | **[V]** 393 / 354 h; R' Leima Wilhelm 231, R' Yoel Kahn 77, R' Y.Y. Ofen 77; 2 series; 26 pieces |
| gurari Samach-Vav | `u_work` contains `work:hemshech_samach_vav` | **[V]** 84 files: 66 English עיון classes, 9 Nyack Yiddish, and 9 yeshiva-Yiddish MP3 copies that `gurari/data/overrides.json` excludes (75 playable) |
| Sections | `section` | **[V]** none: the hemshechim have no section sids. Order comes from series order and from pieces |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/hemshechim/` | `home` | two doors; "continue"; the teachers |
| `/hemshechim/samach-vav/`, `/ayin-beis/` | `toc` | the hemshech as an ordered list of maamarim (pieces) with the teachers who reach each |
| `/hemshechim/<h>/m/<piece>/` | `piece` | one maamar of the hemshech across teachers |
| `/hemshechim/<h>/course/<ser_id>/` | `course` | one teacher's course, in order, with hours done and hours left |
| `/hemshechim/about/` | `prose` | what a hemshech is, for the curious |

About 110 static pages **[E]**.

## Distinctive features
- **The depth gauge.** Each course shows total hours (R' Gopin's Samach-Vav is 117 h in one series **[V]**) and a progress bar in hours, not items: honest about the commitment.
- **Where teachers are.** The maamar list marks how far each teacher's recordings reach, so a learner can choose one who finishes.
- **Resume is the home page.** A returning listener sees one large "continue: שיעור 47, 38:12" button before anything else.
- **[G]** The order of maamarim inside each hemshech is not in the data as sections; it must come from the piece years/parshiyos and series order, checked against the printed table of contents by the builder or the owner.

## Visual theme: a long expedition
Deep and steady. A dark teal hero like deep water, then a calm light page; a vertical route line runs down the maamar list with a marker at the learner's position. The reason: this is a multi-year course; the design's one job is to show how far you have come and to make returning feel like picking up a trail.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-cyan wa-light`, with `wa-dark` on the hero block. Pro alternative: Matter.
- **Fonts:** Hebrew headings Noto Serif Hebrew (600); body Alef (400, 700); Latin Source Serif 4 / Source Sans 3.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Noto Serif Hebrew", "Source Serif 4", serif;
  --wa-font-family-body: "Alef", "Source Sans 3", system-ui, sans-serif;
  --wa-font-size-scale: 1.03;
  --wa-border-radius-scale: 0.75;
  --wa-space-scale: 1.1;
  --ms-brand-key: #0f5c6e;
  --ms-route: #0f5c6e; --ms-route-done: #e3a53a;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f3f7f8; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #e4edef; --wa-color-surface-border: #cbdade;
  --wa-color-text-normal: #10262c; --wa-color-text-quiet: #55707a; --wa-color-text-link: #0f5c6e;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #06222a; --wa-color-surface-raised: #0b3039;
  --wa-color-surface-lowered: #041920; --wa-color-surface-border: #174652;
  --wa-color-text-normal: #e4f1f4; --wa-color-text-quiet: #8fb0b9; --wa-color-text-link: #7fd0e0;
}
.route { border-inline-start: 3px solid var(--ms-route); }
.route .done { border-color: var(--ms-route-done); }
wa-progress-bar { --indicator-color: var(--ms-route-done); }
```

Layout personality: a narrow list with the route line on the start side; large hour counts; very little else.

## Data needs
Concept items 1 (with `order`), 4, 5, 7. Specific: an ordered piece list per hemshech (see the [G] above).

## Acceptance
- Both hemshech pages list their maamarim in an order the owner accepts.
- A course page's hours equal the series' hours in the data layer.
- After listening to part of a class and reloading, the home page offers to resume at that position.

## Layout (2026-12-10)
- Course pages: one closed group per maamar (runs of about 8 when over 12), hours in each summary, a link to every teacher on the maamar. Teacher tags on the route are inline chips.
