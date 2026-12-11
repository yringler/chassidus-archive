# niggunim — ניגונים

Spec for the mini-site at `/niggunim/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Anyone who wants Chabad niggunim playing: at a farbrengen, in the kitchen before Shabbos, a bochur learning a niggun, a listener who wants only music. Language hardly matters.

## Purpose
A music player: albums, collections by kind of niggun, shuffle, play-through.

## Data selection
`has(genre, "genre:niggun")`.

| Slice | Filter | Count |
|---|---|---|
| All | `has(genre,"genre:niggun")` | **[V]** 1,399 rec / 118 h (1,882 raw); median 4 minutes; 1,230 rows have no `speaker_id` |
| Collections (HM path) | Heichal Negina (Yiddish library) 355; Heichal Negina (English library) 332; Zalman Goldstein albums 284; Nichoach volumes 204; R' Yoel Kahn 153; the Rebbe's farbrengens (קול רבינו / ניגונים) 52; Yossi Cohen Kapelle 13 | **[V]** counts of category memberships; 101 distinct albums/sub-collections |
| Kinds (Heichal Negina sub-collections) | ניגוני התוועדות, ניגוני שמחה וריקוד, ניגוני חסידי אדמו"ר הזקן, ניגוני אדמו"ר מהר"ש וחסידיו, Nikolayev … | **[V]** present as HM categories |

**[G]** The Yiddish- and English-library Heichal Negina trees look like the same recordings catalogued twice (355 against 332, matching sub-collections). The 483 raw rows already removed are tier-A duplicate clusters; whether more pairs remain needs a check by title and duration before launch.

**Decided:** the Zalman Goldstein and Nichoach albums are featured like everything else in the data ([../owner-decisions.md](../owner-decisions.md)).

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/niggunim/` | `home` | shuffle-all; collections as record sleeves; kinds as chips |
| `/niggunim/album/<id>/` | `queue` | one album or sub-collection, in track order (about 100 pages) |
| `/niggunim/kind/<slug>/` | `queue` | התוועדות, שמחה, דביקות, by Rebbe … (about 15 pages) |
| `/niggunim/rebbe/` | `queue` | niggunim sung at the Rebbe's farbrengens |
| `/niggunim/all/` | `site:tracks` | every niggun (~1,170, over the 400 a list may show): the albums under their collections, each linking to its album page with that page's track count, and the few tracks in no album listed below with a title filter |

About 120 static pages **[E]**.

## Distinctive features
- **It is a music player.** Shuffle, repeat, queue, previous/next on the lock screen; the docked player is larger here and shows the album.
- **Track order** from HM's track positions (`category_positions`: the unit `ord`, and `UnitRef.pos` as the track number); they agree with the titles' leading numbers (`5 - Nigun L'Shabbos V'Yom Tov`) on every numbered album, which the site does not read.
- **Sleeves from type.** No cover art exists in the data; each album gets a generated sleeve: its name set large on a colour derived from its id.
- **Cross-links**: a niggun kind links to farbrengens in `farbrengen`; the Rebbe's niggunim to `kol-rabbeinu`.

## Visual theme: a record sleeve
Dark, rich, a little theatrical. Deep plum ground, brass accents, tall condensed display type like an old concert poster; square sleeves in a grid. The reason: this is the one site about sound rather than words; it should look like a record shelf at night and nothing like a study hall.

- **Web Awesome:** `wa-theme-awesome wa-palette-bright wa-brand-yellow wa-dark`. Pro alternative: Glossy.
- **Fonts:** Hebrew display Karantina (400, 700); body Heebo (400, 500); Latin display Bebas Neue.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Karantina", "Bebas Neue", sans-serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.05;
  --wa-font-weight-heading: 700;
  --wa-border-radius-scale: 0.4;
  --wa-space-scale: 1;
  --ms-brand-key: #b8860b;
  --ms-sleeve-hues: 285 320 20 45 200;   /* build picks one per album id */
}
.wa-dark, :where(:root) {
  --wa-color-surface-default: #1a0f1f; --wa-color-surface-raised: #26172d;
  --wa-color-surface-lowered: #110915; --wa-color-surface-border: #40294a;
  --wa-color-text-normal: #f4e9d2; --wa-color-text-quiet: #b3a0b8; --wa-color-text-link: #e0b23c;
  --wa-shadow-m: 0 10px 30px rgb(0 0 0 / 0.5);
}
.wa-light {
  --wa-color-surface-default: #f7f0e3; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #ece2cf; --wa-color-surface-border: #d6c7a8;
  --wa-color-text-normal: #26172d; --wa-color-text-quiet: #6d5a73; --wa-color-text-link: #7a5a07;
}
h1, h2 { letter-spacing: 0.03em; text-transform: uppercase; }
.sleeve { aspect-ratio: 1; display: grid; place-items: end start; padding: var(--wa-space-m); }
ms-player { --ms-player-height: 5.5rem; }
```

Layout personality: a wall of square sleeves; track lists are simple numbered rows; the player dominates the bottom of the screen.

## Data needs
Concept item 1 with `hm_path` and `order` (albums exist only as HM categories), and 6. Specific: an **album** table: HM category id, title, parent collection, track rids in order.

## Acceptance
- Shuffle-all plays three tracks in a row without interaction.
- An album page lists its tracks in HM's track order (the same as their leading numbers).
- No track appears twice in "all" (after the duplicate check above).
- Rows without a speaker show the album name.

## Layout (2026-12-10)
- Track lists by kind: one closed group per album. Albums over 40 tracks: runs of 20. Home: each collection a closed group. Lists over 12 tracks use compact rows.
