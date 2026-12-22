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
| `/sippurim/memories/`, `/<key>/` | `site:memories` | people's memories (owner decision 2026-12-22), four groups named by the channel's playlist numbers in `site.json`: with the Rebbe 58, Reb Yoel Kahn 51, Reb Yisrael Friedman 21, interviews 21; each a page by teller |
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

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22. The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built 2026-12-22)

**Built**, on data build `ecb833bca9a7d81a`. Owner's answer to Q3 (2026-12-22): memories in their own section, left out of "Tell me a story".

| | Before | After |
|---|---:|---:|
| Recordings / hours | 748 / 255 | 1,069 / 421 (less 6 stubs) |
| Pages / files | 50 / 54 | 76 / 84 |

- **Memories**: 151 recordings, 106 h (the plan said about 155), chosen by `ytchassidus.playlist`. A channel playlist is cut into one `series_id` per teacher (Reb Yoel Kahn's is 22 series), so the playlist number is the stable key.
- **"Tell me a story"** takes stories under 40 minutes, never a memory, and nothing from the two places where the data cannot say which it is: channel stories in no playlist (47) and the 6 chasidut.net ones. `/short/` leaves memories out too.
- **"The Rebbe, in his own voice"** used to mean every story with no speaker, which counted chasidut.net panels as the Rebbe's. It is now the HM clips only (161); the other 65 stories with no name are under "Storyteller not named" on `/tellers/`.
- `/about/more/`: 286 rows on two pages, by person, then the Baal Shem Tov playlist (36), then by teller, all closed. `/english/`: 282, the same way, its memories in groups of their own.
- `/tellers/`: a card for each teller with three stories or more; the rest in one closed list.
- **Data gaps found.** About 35 memories are in no playlist (for example y-2w5, y-7zl, y-9c6, and all 6 chasidut.net stories), so they stay under "More stories": a field saying "memory" would move them. G7 (`persons`) and G4 are as the plan says; when `persons` comes, the Baal Shem Tov playlist joins the chain by itself.

**The plan as written**, measured before the build:

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: medium extend.** Unpin and one new section. **Needs Q3.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 748 / 255 | 1,075 / 421 | 327 / 166 |
| Language | yi 566, en 178, he 4 | yi 719, en 287, he 59, none 10 | yi 153, en 109, he 55, none 10 |
| Pages / files | 50 / 54 | unpinned 74 / 86, planned about 76 / 88 | |

New rows by class year: 5780 42, 5784 39, 5783 37, 5782 30, 5781 29, none 71. 155 rows (105 h) are in playlists of first-person memories: of Reb Yoel Kahn 48, "Zichronos" (R' Leibel Schapiro) 32, of Reb Yisrael Friedman 24, of Tishrei with the Rebbe 23, interviews 21, others 7. The rest are stories in the site's own sense: the Baal Shem Tov and his students 36 (R' Shlomo Zalman Hecht), Chassidishe Stories 20, parables from Reb Yoel Kahn 16.

**What happens if it is only unpinned.** The build passes, but the site's centre, the chain of Rebbeim, gains nothing: no channel story has a `persons` value. All 327 land in `/about/more/` ("stories about no one person"), which goes from 106 to 433 rows and **three pages, over the 2-page rule**. Two pages fail R2 (`/about/more/page/2/` 6,762 and `/english/page/2/` 3,636), and "Tell me a story" would play hour-long memorial evenings.

**What changes.**
1. **New section "Memories" (`/memories/`)**, with a page for each group over 10 rows: of the Rebbe and Tishrei with him; of Reb Yoel Kahn; of Reb Yisrael Friedman; of other chassidim; interviews. The groups are lists of playlist ids in `site.json`, as paltiel does it. These rows leave `/about/more/` and "Tell me a story".
2. The chain and `/about/:person/` take the channel's stories once the data has `persons` (G7). Until then the Baal Shem Tov playlist (36) is a named group on `/about/more/`.
3. `/about/more/` groups by teller, then playlist, all closed; it holds 278 rows and stays within two pages. `/english/` (287 rows) closes its groups on both pages.
4. "Tell me a story" picks only rows under 40 minutes.
5. Six stubs are left out (`ytchassidus_stub`).

**Fields:** `persons`, `series_id`, `speaker_id`, `l`, `duration_s`, `flags`. **Data gaps:** G7 (`persons` on all 327), G4 (64 with no speaker, although titles name many of them).

**Acceptance:** 1,075 rows less stubs; `/memories/` 155 rows; `/about/more/` at most 2 pages; no failure in `mini/sippurim`; the random button never opens a row of 40 minutes or more.

**Effort:** medium, about 30 minutes of agent time.
