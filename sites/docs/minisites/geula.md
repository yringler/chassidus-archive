# geula — גאולה ומשיח

Spec for the mini-site at `/geula/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People who learn עניני גאולה ומשיח as a daily or weekly study, as the Rebbe asked: shiurim groups, bochurim, English speakers who want short pieces on the topic.

## Purpose
The archive's classes on Moshiach and Geula in one place: the Rebbe's own words, the maamarim that deal with it, and short English digests.

## Data selection
`has(topics, "topic:geula_moshiach")`, with two related topics as side shelves.

| Slice | Filter | Count |
|---|---|---|
| Core | `has(topics,"topic:geula_moshiach")` | **[V]** 445 rec / 287 h; 15 speakers; labels לשון הקודש 197, yi 109, אידיש 90, English 49 |
| By teacher | R' Yoel Kahn 206; R' Gershon Avtzon 48 (English digests); the Rebbe 43; R' Y.Y. Ofen 30; R' Mendel Wechter 26; R' Heschel Greenberg 24 | **[V]** |
| By genre | maamar 248; sicha 58; the Rebbe's voice 43 | **[V]** |
| Maamarim | distinct `piece_sid` | **[V]** 68 |
| Overlap with sugyos | also `topic:sugyos` | **[V]** 128 (R' Yoel Kahn's sugya classes on Melukat maamarim) |
| Side shelves | `topic:beis_hamikdash` 32; `topic:techiyas_hameisim_schar_veonesh` 18; `topic:galus` 31; `cal:bein_hametzarim` 166 | **[V]** counts from the subjects table and the calendar measurement (the three topic counts are raw) |

**[E]** This is the smallest unified-data site that still stands on its own: 287 hours is enough, but 206 of the 445 recordings are one teacher's. It earns its place by audience, not depth. If the owner wants fewer sites, this is the first to fold into `moadim` (Bein HaMetzarim, Yud-Alef Nissan) and `english`.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/geula/` | `home` | "today's piece" (a rotating short item); the three bands |
| `/geula/rebbe/` | `shelf` | the Rebbe's sichos and maamarim on the topic, by year |
| `/geula/maamarim/` | `toc` | the 68 maamarim; each links to `maamarim` |
| `/geula/english/` | `queue` | R' Avtzon's numbered digests (`01 - Moshiach - Ahavas Yisroel` …) and R' Greenberg |
| `/geula/sugyos/` | `shelf` | the in-depth classes |
| `/geula/topics/<topic>/` | `shelf` | Beis HaMikdash, Techiyas HaMeisim, Galus |

About 85 static pages **[E]**.

## Distinctive features
- **A daily piece.** The home page offers one item a day, chosen deterministically from the date so that everyone sees the same one; short items first.
- **Two depths.** A switch between "קצר" (under 15 minutes) and "עיון" (the sugya classes).
- **Seasonal lift.** During Bein HaMetzarim and around Yud-Alef Nissan the site surfaces the related shelves; `moadim` links here in those weeks.

## Visual theme: dawn
Light, open, rising. A pale sky ground that warms to gold toward the top of the page, deep blue text, thin elegant headings; a single horizon line as the only ornament. The reason: the subject is anticipation; the page should feel like early morning, hopeful and uncluttered, and distinct from the heavier study sites.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-blue wa-light`. Pro alternative: Glossy.
- **Fonts:** Hebrew and Latin headings Bellefair (set large and light); body Assistant (400, 600).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Bellefair", serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-font-size-scale: 1.06;
  --wa-font-weight-heading: 400;
  --wa-border-radius-scale: 1.5;
  --wa-space-scale: 1.2;
  --ms-brand-key: #1673ad;
  --ms-gold: #f2b134;
  --ms-sky: linear-gradient(to top, #eaf4fb 0%, #fdf3dc 70%, #fbe3b0 100%);
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f3f9fd; --wa-color-surface-raised: rgb(255 255 255 / 0.85);
  --wa-color-surface-lowered: #e2eff8; --wa-color-surface-border: #cfe2ef;
  --wa-color-text-normal: #12324a; --wa-color-text-quiet: #56758c; --wa-color-text-link: #14679a;
  --wa-shadow-m: 0 10px 30px rgb(30 136 200 / 0.10);
}
.wa-dark, .wa-invert {                      /* before dawn */
  --wa-color-surface-default: #0b1826; --wa-color-surface-raised: #122436;
  --wa-color-surface-lowered: #07101a; --wa-color-surface-border: #1f3a52;
  --wa-color-text-normal: #e6f1f9; --wa-color-text-quiet: #8fabc0; --wa-color-text-link: #f2b134;
  --ms-sky: linear-gradient(to top, #0b1826 0%, #1a2a44 70%, #4a3a3a 100%);
}
body { background: var(--ms-sky) fixed; }
.horizon { block-size: 1px; background: var(--ms-gold); }
```

Layout personality: a tall, airy home page with one item in the centre; shelves below in soft translucent cards.

## Data needs
Concept items 1–3 and 5. Specific: topic subjects with labels in both languages.

## Acceptance
- 445 recordings in the core selection.
- The daily piece is the same for two visitors on the same date and changes the next day.
- The English queue plays R' Avtzon's digests in their numbered order.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 426 → 444 recordings, 278 → 295 h. The [V] counts above are from before. None of the 18 new rows is on a page: the site shows a chosen part of its selection, by design. The Bein HaMetzarim shelf reads `from` the whole archive and shows 53 channel rows (224 → 277).
