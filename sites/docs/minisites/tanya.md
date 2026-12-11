# tanya — תניא, פרק אחר פרק

Spec for the mini-site at `/tanya/`. Conventions (canonical recordings, filter notation, markers, theming rules): [../concept-minisites.md](../concept-minisites.md).

## Audience
People learning Tanya in order: a chavrusa that wants a shiur on the chapter it is up to, a yeshiva student comparing how different mashpi'im explain one chapter, an English speaker starting from chapter 1. The largest single audience in the archive **[E]**.

## Purpose
Open a chapter and see every class on it, grouped by teacher, in order. Pick one teacher and follow him through the whole sefer.

## Data selection
`has(work, "work:tanya") and not has(work, "work:tanya/daily")`, plus the Tanya rows of gurari and baras. The daily-portion recordings belong to `yomi`.

| Slice | Filter | Count |
|---|---|---|
| All Tanya (with daily) | `has(work,"work:tanya")` | **[V]** 5,242 rec / 3,102 h; 29 speakers; 119 series |
| This site (without daily) | above `and not has(work,"work:tanya/daily")` | **[V]** 3,755 rec / 2,705 h |
| Likkutei Amarim | `has(work,"work:tanya/likkutei_amarim")` | **[V]** 2,624 / 1,887 h; 25 speakers; all 53 chapters, between 2 and 119 recordings each, median 10 speakers per chapter; 30 rows carry no chapter |
| Shaar HaYichud VehaEmunah | `…/shaar_hayichud` | **[V]** 534 / 390 h |
| Igeres HaTeshuva | `…/igeres_hateshuva` | **[V]** 249 / 156 h |
| Igeres HaKodesh | `…/igeres_hakodesh` | **[V]** 297 / 245 h; 32 section sids |
| Kuntres Acharon | `…/kuntres_acharon` | **[V]** 34 / 21 h |
| English | `lang_en` in this site | **[V]** 411 / 287 h; every one of the 53 chapters has an English class |
| gurari | `u_work` contains `work:tanya` | **[V]** 278 files (203 Likkutei Amarim, 43 Shaar HaYichud, 28 Igeres HaTeshuva, 4 Igeres HaKodesh) |
| baras | same | **[V]** 139 files (134 Likkutei Amarim chapters 18–30, 5 Shaar HaYichud) |

**[V]** 263 gurari files are the same recordings as HM items (`gurari/data/crosswalk/hm/`). Where a gurari file has a tier-A crosswalk rid, show one row and play the R2 copy (normalized, on our host).

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/tanya/` | `home` | the five parts as doors; "continue from chapter N"; teachers strip |
| `/tanya/likkutei-amarim/` | `toc` | 53 chapters as a grid with recordings and speaker counts; front matter (דף השער, הקדמת המלקט) as a row above |
| `/tanya/likkutei-amarim/<n>/` | `site:section` | one chapter: teachers as collapsible groups, each with its parts in order; language chips; prev/next chapter; then the daily Tanya portions inside the chapter (below) |
| `/tanya/shaar-hayichud/`, `/igeres-hateshuva/`, `/igeres-hakodesh/`, `/kuntres-acharon/` and `/<n>/` under each | `site:toc`, `site:section` | same pattern per part |
| `/tanya/teachers/` | `people` | every teacher with hours and which parts he covers |
| `/tanya/teachers/<speaker_id>/` | `course` | his series as courses, with a chapter coverage bar (which of the 53 he taught). Over 400 classes (R' Yoel Kahn 1,165, R' Gurary 494): the framework outline, part of the sefer first (`/tanya/teachers/8/likkutei-amarim/`), then, for a part still over 400 (R' Kahn's Likkutei Amarim, 717), his series (`…/likkutei-amarim/s717/`), small series inline with series subheadings. Series (outline entries, subheadings and course groups) are in the order of their numbers (Series # 1, 2, 3 … 16), not by size |
| `/tanya/english/` | `shelf` | the English classes (524): outline by part of the sefer, Likkutei Amarim (461) then by teacher |
| `/tanya/about/` | `prose` | sources and credits |

About 230 static pages **[E]**.

## Distinctive features
- **Chapter coverage bars.** On a teacher's page, 53 ticks show which chapters he covers, so a learner can see who goes all the way through. R' Yoel Kahn's phone classes (HM series 717, 690, 664, 651) are flagged as complete cycles **[V]** (`unified/docs/findings.md`).
- **"My teacher" mode.** Choose a teacher once; every chapter page then opens on his classes and "next" follows his series.
- **Progress in the sefer.** A thin 53-step progress line in the header, filled from the local "heard" set.
- **Link to today's portion** in `yomi`.
- **Daily portions on a chapter page.** `site:section` (`sites/tanya/modules/section.ts`, the framework `section` plus one block) lists, under the chapter's classes, "Daily Tanya portions in this chapter": the Tanya Yomi portions that fall in it (`calendar/tanya-yomi.json` `by_sid`), as two closed groups, Regular year then Leap year, each with its count of classes; one entry per portion (`id="ty-<tyid>"`, the anchor the archive and home link to) in cycle order, headed by its day(s) linked to `/yomi/d/<MM-DD>/`, the part of this chapter it is (start / middle / end / whole) and the other chapter it spans, then its classes (`portion.r`). A note says they are parts of the chapter, filed under the daily learning and not counted in the chapter's classes; the hero and the chapter counts are unchanged (the daily rows stay out of the selection). A line under the page head links to the block. A build without `tanya-yomi.json` shows no block.

## Visual theme: a sefer on the shtender
Calm, bookish, serious. Parchment page, ink-blue type, a single gilt accent used only for the current chapter and the play button. Generous margins and a centred column like a printed page; chapter numbers in large Hebrew letters (א, ב … נג). The reason: this audience sits down to learn, often for an hour; the site should feel like opening the sefer, not like a media app.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-blue wa-light`. Pro alternative: Premium.
- **Fonts:** Hebrew headings and long text Frank Ruhl Libre (500, 700); UI and body Heebo (400, 500); Latin Literata for headings, Heebo's Latin for body.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Frank Ruhl Libre", "Literata", serif;
  --wa-font-family-longform: "Frank Ruhl Libre", "Literata", serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.0625;
  --wa-font-weight-heading: 700;
  --wa-line-height-normal: 1.7;
  --wa-border-radius-scale: 0.5;
  --wa-space-scale: 1.1;
  /* brand key #1f3a5f, expanded to --wa-color-brand-95…05 by build/brand-scale.mjs */
  --ms-brand-key: #1f3a5f;
  --ms-accent: #b08d2f;            /* gilt: current chapter, play button */
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f7f2e7;   /* parchment */
  --wa-color-surface-raised: #fffdf7;
  --wa-color-surface-lowered: #efe7d6;
  --wa-color-surface-border: #d9cdb4;
  --wa-color-text-normal: #1d2433;
  --wa-color-text-quiet: #5d6475;
  --wa-color-text-link: #1f3a5f;
  --wa-shadow-s: 0 1px 0 #d9cdb4;
  --wa-shadow-m: 0 2px 10px rgb(60 45 20 / 0.10);
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #14181f;
  --wa-color-surface-raised: #1c222c;
  --wa-color-surface-lowered: #0f1217;
  --wa-color-surface-border: #2c3542;
  --wa-color-text-normal: #ece6d8;
  --wa-color-text-quiet: #a59f90;
  --wa-color-text-link: #9db8e0;
}
wa-card::part(base) { border-inline-start: 3px solid var(--ms-accent); }
ms-player::part(play) { background: var(--ms-accent); color: #1d2433; }
```

Layout personality: one centred column (max 44rem) on chapter pages; the chapter grid is 6 across on desktop, 3 on a phone; no hero image, a large chapter letter instead.

## Data needs
Items 1–4, 6 and 7 of the list in the concept doc. Specific: Likkutei Amarim section sids in numeric order with labels; the front-matter sids (`דף_השער`, `הקדמת_המלקט`, `בלאט_הקדמה`, `הקדמה_פרק`, `v1`) mapped to one "front matter" row **[G: `v1` needs a look]**; gurari/baras `perek` ranges expanded to chapters.

## Acceptance
- `/tanya/likkutei-amarim/` shows 53 chapters, none with zero recordings; the totals match the table above within the build's printed counts.
- Chapter 1 lists at least 10 teachers; an English chip narrows every chapter to at least one class.
- A gurari row with a tier-A HM crosswalk appears once and plays from `chassidus.torahlearningtools.com/gurari/`.
- Audio keeps playing while moving from chapter 3 to chapter 4.
