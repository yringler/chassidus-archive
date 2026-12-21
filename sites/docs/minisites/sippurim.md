# sippurim — סיפורים

Spec for the mini-site at `/sippurim/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
The widest of any mini-site: families in the car, people who do not sit and learn but will listen to a story, teachers looking for a story about a Rebbe for a farbrengen, English listeners new to Chassidus. The closest thing in the archive to family listening (no children's content as such exists **[V]**).

## Purpose
Stories of the Baal Shem Tov, the Maggid, the Rebbeim and their chassidim, arranged by whom they are about, easy to play one after another.

## Data selection
`has(genre, "genre:story")`.

| Slice | Filter | Count |
|---|---|---|
| All | `has(genre,"genre:story")` | **[V]** 742 rec / 250 h; Yiddish library 565, English 177; median 22 minutes; 149 under ten minutes |
| With a person | `len(persons) > 0` | **[V]** 642 |
| About | Alter Rebbe 149; Rebbe Rayatz 109; Baal Shem Tov 80; the Rebbe 74; Tzemach Tzedek 70; Rebbe Rashab 64; Rebbe Maharash 42; Mitteler Rebbe 21; the Maggid 19; R' Yosef the wagon driver 9; R' Baruch, the Alter Rebbe's father 8 | **[V]** |
| Tellers | R' Yosef Wineberg 402 (Yiddish; סידרת תולדות וסיפורים מנשיאי חב"ד); the Rebbe's own stories 161 (clips from farbrengens, no `speaker_id`); R' Sholom Ber Wineberg 96 (English); R' Shlomo Majeski 80 (English) | **[V]** |
| Numbered series | titles ending `#n` | **[V]** 404 rows in 89 series |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/sippurim/` | `home` | "a story now" (random, by language); the chain of the Rebbeim; the tellers |
| `/sippurim/about/<person>/` | `shelf` | stories about one person, series kept in order (**[V]** 14 persons have 3 or more stories; the rest share one "more" page) |
| `/sippurim/tellers/<id>/` | `course` | one teller's series, by HM shelf; a teller over 400 stories (R' Yosef Wineberg, 402) is outlined by the person the story is about, each linking to `/sippurim/tellers/<id>/<person>/` (persons under 10 stories inline) |
| `/sippurim/rebbe/` | `shelf` | stories the Rebbe told, with their topics |
| `/sippurim/english/` | `shelf` | the 177 English stories |
| `/sippurim/short/` | `queue` | under ten minutes, play-through |
| `/sippurim/zichronos/` | `site:zichronos` | *Zichronos of the Rebbe*, Reb Michoel Seligson's stories (zichronos.app), as its own source: **[V]** 493 counted stories (`src` = zichronos, `genre:story`, no `zichronos_piece`/`zichronos_copy` flag), by month of the year and, for those not tied to a date, by shelf (full, short, Hebrew); links to `/seligson/` for his index and recording pages |
| `/sippurim/zichronos/<MM>/`, `/full/`, `/short/`, `/hebrew/` | `site:zichronos` | a month's stories in closed groups by day or season (13 pages); an undated shelf in letter groups (3 pages) |

About 30 static pages **[E]**.

## Distinctive features
- **The chain.** The home page's centre is the lineage as a vertical chain: Baal Shem Tov → Maggid → Alter Rebbe → … → the Rebbe, each link showing its story count. This is where the collection's "Rebbeim" axis lives for a general audience.
- **"Tell me a story"**: one large button that plays a random story in the chosen language and queues the next in its series.
- **Sleep timer** in the player (15 / 30 / 60 minutes): this is bedtime and car listening.
- **Topic tags** on the Rebbe's stories (אהבת ישראל, נשמה …) as chips.

## Visual theme: by the fire
Warm, round, inviting. Cream ground, ember orange, soft brown text; large rounded cards, a hand-drawn chain motif, big tap targets. The reason: this is the one site meant for people who did not come to study; it must feel safe and easy for a child or a newcomer, the opposite of the reading-room sites.

- **Web Awesome:** `wa-theme-awesome wa-palette-bright wa-brand-orange wa-light`. Pro alternative: Playful.
- **Fonts:** Hebrew and Latin headings Fredoka (500, 600); body Varela Round.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Fredoka", system-ui, sans-serif;
  --wa-font-family-body: "Varela Round", "Fredoka", system-ui, sans-serif;
  --wa-font-size-scale: 1.1;
  --wa-font-weight-heading: 600;
  --wa-border-radius-scale: 2;
  --wa-space-scale: 1.2;
  --ms-brand-key: #c2571a;
  --ms-chain: #8a5a3c;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #fff6e9; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #fbe9d0; --wa-color-surface-border: #f0d5b0;
  --wa-color-text-normal: #3b2516; --wa-color-text-quiet: #80624c; --wa-color-text-link: #a84510;
  --wa-shadow-m: 0 8px 0 #f0d5b0;
}
.wa-dark, .wa-invert {                       /* night mode: embers */
  --wa-color-surface-default: #1c130d; --wa-color-surface-raised: #281b12;
  --wa-color-surface-lowered: #120c08; --wa-color-surface-border: #45301f;
  --wa-color-text-normal: #fbe9d0; --wa-color-text-quiet: #b89a80; --wa-color-text-link: #ff9a57;
  --wa-shadow-m: 0 8px 0 #120c08;
}
wa-button.story-now::part(base) { min-block-size: 5rem; font-size: 1.4em; border-radius: 999px; }
```

Layout personality: one big button, then the chain; cards are large with one line of text; nothing dense anywhere.

## Data needs
Concept items 1 (with `hm_path` for the Rebbe's stories and series grouping), 2, 3 (the `person` facet with labels in both languages, in lineage order).

## Acceptance
- The chain shows the nine links with counts that sum, with the other persons, to at most 642 distinct recordings.
- "Tell me a story" in English plays one of the 177 English stories.
- A numbered series plays `#1`, `#2`, `#3` in order.
- Rows without a speaker render with the HM collection name instead of a blank.

## Layout (2026-12-10)
- Every grouped list (about, tellers, stories): closed groups with an index; compact rows over 12; page 1 of a paged list says why.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site is **pinned** to hm, otzer and chasidut (`sources_note`), so the [V] counts above stand. The channel would add 301 stories (+41%), 297 with no work. Replan first.
