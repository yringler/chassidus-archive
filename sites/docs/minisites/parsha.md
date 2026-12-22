# parsha — פרשת השבוע בחסידות

Spec for the mini-site at `/parsha/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People who learn a maamar or sicha on the week's parsha: a mashpia preparing a shiur, someone who wants an hour of Chassidus on the sedra before Shabbos, an English listener who wants a short parsha thought.

## Purpose
Each week, one page: the maamarim of Torah Or and Likkutei Torah on the parsha, the Rebbe's maamarim and sichos on it, and every class on them, with the Rebbe's own recordings on top.

## Data selection
`parsha` is not empty.

| Slice | Filter | Count |
|---|---|---|
| All | `len(parsha) > 0` | **[V]** 3,988 rec / 2,432 h; all 54 parshiyos; fewest 21 (וילך), median 69, most 159 |
| By work | Torah Or 754, Likkutei Torah 693, Sefer HaMaamarim Melukat 624, Sefer HaMaamarim 355, Likkutei Sichos 222, Samach-Vav 199, Ayin-Beis 78 | **[V]** |
| By genre | maamar 2,602; sicha 457; the Rebbe's voice 312; ideas 268 | **[V]** |
| Top teachers | R' Yoel Kahn 1,002; R' Boruch Wilhelm 391; the Rebbe 308; R' Y.Y. Ofen 220; R' Leibel Altein 192 | **[V]** |
| English | `and lang_en` | **[V]** 273 / 85 h; all 54 parshiyos; R' Berel Bell 108, R' Manis Friedman 54, R' Immanuel Schochet 54, R' Leibel Schapiro 53 |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/parsha/` | `today` | this week's parsha (and next week's as a teaser) |
| `/parsha/today` | Worker redirect | to the sedra for the visitor's region and date |
| `/parsha/<slug>/` | `section` | one parsha in four bands: the Rebbe's voice; maamarim grouped by ד"ה (each group links to `maamarim`); sichos; short ideas |
| `/parsha/<chumash>/` | `toc` | the parshiyos of one chumash |
| `/parsha/all/` | `toc` | all 54 with counts |
| `/parsha/english/` | `site:english` | the English classes as an outline by chumash (framework `outline.ts`, `rootMax: 0`): each chumash's count opens `/parsha/english/<chumash>/` (53–62 classes, one page), which lists exactly those classes by parsha; each parsha heading shows its English count, with a separate link to the parsha's page (all languages) |

About 65 static pages **[E]**.

## Page layout (owner's rule, 2026-12-10)
On a reading page each band (the Rebbe's voice, maamarim, sichos, short ideas, more) is a closed group `g-<part>-<band>` under the page's own index. On a single parsha, the Rebbe's band opens when it holds 10 rows or fewer. Inside the maamarim band, each ד"ה stays a closed block. A reading over 200 rows (`/chukas-balak/`) runs to page 2, and page 1 says why. On `/english/<chumash>/`, each parsha is a closed group.

## Distinctive features
- **By length.** Chips for "under 20 minutes", "an hour", "a series": the same parsha serves a quick listen and a week of learning.
- **Maamar groups.** Recordings that share a `piece_sid` collapse into one block with the teachers listed, so the page shows a few dozen maamarim instead of a hundred rows.
- **Double parshiyos** show both pages joined; the Worker knows the year's combination.
- **Israel / diaspora** switch for the weeks the two differ (default from the time zone; owner question).

## Visual theme: a weekly magazine
Fresh, editorial, a new cover every week. White page, a strong masthead with the parsha name set very large, and one hue per chumash so that the year has five seasons of colour. The reason: the visit is weekly and the content changes weekly; the site should feel like this week's issue has arrived.

- **Web Awesome:** `wa-theme-awesome wa-palette-bright wa-brand-blue wa-light`. Pro alternative: Mellow.
- **Fonts:** Hebrew display Suez One (masthead only); headings and body Assistant (400, 600, 800); Latin display DM Serif Display.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Assistant", system-ui, sans-serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --ms-font-display: "Suez One", "DM Serif Display", serif;
  --wa-font-size-scale: 1.05;
  --wa-font-weight-heading: 800;
  --wa-border-radius-scale: 1;
  --wa-space-scale: 1.15;
  --ms-chumash-bereishis: #2f6fdb; --ms-chumash-shemos: #c2452d; --ms-chumash-vayikra: #7a4fc4;
  --ms-chumash-bamidbar: #c58a17; --ms-chumash-devarim: #1f8f6a;
  --ms-brand-key: var(--ms-chumash-current, #2f6fdb);  /* build writes one brand scale per chumash */
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #ffffff; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f3f5f9; --wa-color-surface-border: #e1e5ee;
  --wa-color-text-normal: #151a24; --wa-color-text-quiet: #5f6878;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #10131a; --wa-color-surface-raised: #181c26;
  --wa-color-surface-lowered: #0b0d12; --wa-color-surface-border: #2a3040;
  --wa-color-text-normal: #eef1f7; --wa-color-text-quiet: #9aa3b5;
}
.masthead { font-family: var(--ms-font-display); font-size: clamp(3rem, 12vw, 8rem); line-height: 1; }
[data-chumash="shemos"] { --ms-chumash-current: var(--ms-chumash-shemos); }  /* and the other four */
```

`build/brand-scale.mjs` emits five brand scales, selected by `data-chumash` on `<html>`.

Layout personality: a tall masthead, then bands with clear section heads; two columns of maamar blocks on desktop; lots of whitespace.

## Data needs
Concept items 1–3, 5, 8. Specific: parsha order with chumash, and the weekly sedra function (double parshiyos, Israel/diaspora, weeks when a yom tov displaces the parsha → the page then points to `moadim`).

## Acceptance
- All 54 parsha pages exist and none is empty.
- `/parsha/today` is right for a diaspora and an Israel time zone in a week when they differ.
- A maamar taught by three teachers appears as one block with three names.
- The brand colour changes between a Bereishis and a Shemos parsha.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 5,661 → 6,991 recordings, 3,704 → 4,603 h. The [V] counts above are from before. Each parsha's page holds about 25 more rows (Lech Lecha 128 → 188, Vayera 141 → 193). The largest is Yisro, 226 → 264. 9 of the new rows are tier-B audio matches still in review, and may repeat a recording on the same page.
