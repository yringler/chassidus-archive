# baras — Rabbi Baras's classes

Spec for the mini-site at `/baras/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Source project: [../../../baras/README.md](../../../baras/README.md).

## Audience
Rabbi Baras's students, past and present, and English speakers who like a text-based yeshiva class with questions from the room. A small site for a known following.

## Purpose
His recorded classes as he left them: a Tanya stretch chapter by chapter, a long series on the maamar ואתה תצוה, and a few talks.

## Data selection
All of `baras/data/catalog/files/` joined to `baras/data/audio/files/` (`status == "uploaded"`).

| Slice | Filter | Count |
|---|---|---|
| Files | catalog rows | **[V]** 199, all uploaded to R2; 103.2 h of normalized audio |
| Collections | `collection` | **[V]** Tanya 135; Ve'ateh Tetzaveh 51; אמונה ומס"נ 8; farbrengens 3; loose 2 |
| Tanya chapters | `perek` | **[V]** Likkutei Amarim 18–30: from 2 files (ch. 28) to 18 (ch. 24); Shaar HaYichud 5 |
| Dated | `recorded_date` | **[V]** 113 dictaphone files, 2008-12-07 to 2011-06-22 |
| Language | `language` | **[V]** en 189, unknown 10 |

**Decided: included** ([../owner-decisions.md](../owner-decisions.md)). Was: The folder "Farbrengens secretly recorded by bochurim" (3 files): whether these should be public on a named site is the teacher's decision; the spec leaves them out until the owner confirms.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/baras/` | `home` | three doors: Tanya 18–30, Ve'ateh Tetzaveh, talks; continue |
| `/baras/tanya/` | `toc` | chapters 18–30 as a strip, then Shaar HaYichud |
| `/baras/tanya/<n>/` | `course` | a chapter's classes in date order, with the recording date |
| `/baras/veateh-tetzaveh/` | `course` | the 51 classes in order (titles like `Ve'ateh Tetzaveh 37 - 8`) |
| `/baras/talks/` | `shelf` | אמונה ומס"נ and the loose talks, with their full titles |
| `/baras/about/` | `prose` | **[G]** text and full name from the owner |

About 25 static pages **[E]**.

## Distinctive features
- **Dates as the spine.** The Tanya classes are dictaphone recordings with exact dates; the chapter page is a dated log ("Thursday 7 January 2010, 08:29").
- **Titles do the selling** on the talks ("Loving G-d, a guide for dummies"): shown large, one per card.
- **Download and podcast feed** as in `gurari`.
- **Audio caveats shown.** The sync's `warnings` (clipped source, 22 kHz upsampled) appear as a small "recorded on a dictaphone" note, so the listener knows what to expect.
- **Links out**: chapter pages link to the same chapter in `tanya`.

## Visual theme: a dictaphone
Informal, bright, a bit raw. White ground, strong orange, black type; file dates in a typewriter face; chunky buttons like a recorder's keys. The reason: these are live classroom recordings made on a pocket recorder between 2008 and 2011; the look admits that and makes it part of the charm, and it suits a small, direct, English-first site.

- **Web Awesome:** `wa-theme-awesome wa-palette-bright wa-brand-orange wa-light`. Pro alternative: Brutalist.
- **Fonts:** Rubik for Latin and Hebrew (400, 500, 800); dates Space Mono.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Rubik", system-ui, sans-serif;
  --wa-font-family-body: "Rubik", system-ui, sans-serif;
  --wa-font-family-code: "Space Mono", ui-monospace, monospace;
  --wa-font-size-scale: 1.05;
  --wa-font-weight-heading: 800;
  --wa-border-radius-scale: 0.5;
  --wa-space-scale: 1.05;
  --ms-brand-key: #e85d04;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #ffffff; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f3f1ee; --wa-color-surface-border: #161616;
  --wa-color-text-normal: #161616; --wa-color-text-quiet: #5c5852; --wa-color-text-link: #b84300;
  --wa-shadow-m: 0 4px 0 #161616;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #151311; --wa-color-surface-raised: #1f1c19;
  --wa-color-surface-lowered: #0d0c0b; --wa-color-surface-border: #f3f1ee;
  --wa-color-text-normal: #f6f3ee; --wa-color-text-quiet: #aaa39a; --wa-color-text-link: #ff9a4d;
  --wa-shadow-m: 0 4px 0 #f3f1ee;
}
.rec-date { font-family: var(--wa-font-family-code); font-size: 0.85em; }
wa-button::part(base) { border: 2px solid var(--wa-color-surface-border); box-shadow: var(--wa-shadow-m); }
wa-button::part(base):active { transform: translateY(4px); box-shadow: none; }
```

Layout personality: big keys, short lists, one column; English and LTR by default with Hebrew titles inline.

## Data needs
Concept item 7 for baras (speaker `9001` in the data layer), plus the catalog columns that are not facets: `collection`, `series`, `recorded_date`, `perek`, `part_number`, `part_suffix`, and the audio `warnings`. See the **[G]** in the concept's "Data needs".

## Acceptance
- 196 playable rows with the farbrengen folder held back (199 if the owner releases it).
- Chapter 24 lists 18 classes in date order.
- The Ve'ateh Tetzaveh course lists 51 classes in natural order.
- Audio plays from `chassidus.torahlearningtools.com/baras/audio/…`.
