# kol-rabbeinu — קול רבינו, לפי תאריך ושנה

Spec for the mini-site at `/kol-rabbeinu/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
Chassidim who listen to the Rebbe's farbrengens, sichos and maamarim in his own voice: daily listeners who follow "today's farbrengen from year X", people preparing for a date, and those looking for one particular sicha.

## Purpose
The recordings laid out on two axes, the Hebrew calendar and the years 5711–5752, so that any farbrengen is two taps away.

## Data selection
`speaker(87)` (all of these carry `genre:rebbe_voice`).

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(87)` | **[V]** 5,629 rec / 2,363 h (5,958 raw); all but 2 carry a year and a date |
| Farbrengens | `and has(genre,"genre:farbrengen")` | **[V]** 4,017 parts on 1,008 distinct (date, year) events |
| Sichos (HM's לקט שיחות) | `and has(genre,"genre:sicha")` | **[V]** 1,047; 1,034 rows carry a topic |
| Maamarim | `and has(genre,"genre:maamar")` | **[V]** 262 |
| Yechidus | `and has(genre,"genre:yechidus")` | **[V]** 303 / 76 h |
| Years | `year` | **[V]** 5711–5752, from 3 (5713) to 424 (5739) rows a year; a handful earlier |
| Calendar days | `delivered(cal)` day sids | **[V]** 277 distinct days |
| Stories told by the Rebbe | HM path `קול רבינו / סיפורים` | **[V]** 161 story clips, most without `speaker_id`; shown as a shelf and shared with `sippurim` |

A farbrengen's parts (`שיחה א`, `מאמר`, `שיחה ד` …) share HM categories; order comes from the data layer's `order` key.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/kol-rabbeinu/` | `home` | "on this day": every year's farbrengen for today's date; the year ribbon; the month wheel |
| `/kol-rabbeinu/today` | Worker redirect | to today's `/day/<MM-DD>/` |
| `/kol-rabbeinu/day/<MM-DD>/` | `today` | all years for that date, newest first (277 pages) |
| `/kol-rabbeinu/year/<yyyy>/` | `timeline` | the year as a list of events by month (42 pages) |
| `/kol-rabbeinu/f/<yyyy>-<MM-DD>/` | `course` | one farbrengen: its parts in order, total length, play-through (about 1,008 pages) |
| `/kol-rabbeinu/sichos/` | `shelf` | the sicha selections with topic chips; over 400 sichos, so an outline by decade, then year (`"outline": ["decade", "year"]`) |
| `/kol-rabbeinu/maamarim/` | `shelf` | by year; each links to the classes on it in `maamarim` (49 have classes **[V]**) |
| `/kol-rabbeinu/yechidus/` | `shelf` | by date and year |
| `/kol-rabbeinu/about/` | `prose` | sources |

About 1,400 static pages **[E]**.

## Page layout (owner's rule, 2026-12-10)
A farbrengen page (`/f/<yyyy>-<MM-DD>/`) carries the trail Kol Rabbeinu › year › month (the month group on the year page) › day. On a year page each month is a closed group `m-MM`, and the month strip is its index. On a day page, the every-year summary comes first. The other recordings follow as closed year groups, or, past six years, as closed decade groups with a subhead per year (`#y<year>`). `/maamarim/` is one page: a year grid (C5) and closed decade groups. `/calendar/` is the framework's year-mode grid (C4).

## Distinctive features
- **The grid.** A years × months heat map (42 × 13) on the home page; a cell's shade is its hours. It is the whole archive at a glance and the main navigation on desktop.
- **On this day** as the default view, with the Worker computing the date.
- **Play a farbrengen through.** Parts queue in order with the part name on the lock screen.
- **Bridge to the classes.** A maamar with classes shows "שיעורים על המאמר" linking to its `maamarim` page.

## Visual theme: a tape archive
Dark, quiet, exact. Charcoal ground, warm amber for the one thing that matters on each screen, dates set in a monospaced face like labels on tape boxes. Square corners, hairline rules, no decoration. The reason: these are historical recordings; the design should recede, treat them as documents, and be comfortable for hour-long listening at night.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-yellow wa-dark`. Pro alternative: Brutalist.
- **Fonts:** Hebrew headings Noto Serif Hebrew (500, 700); body IBM Plex Sans Hebrew (400, 500); dates and durations IBM Plex Mono.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Noto Serif Hebrew", "IBM Plex Serif", serif;
  --wa-font-family-body: "IBM Plex Sans Hebrew", "IBM Plex Sans", system-ui, sans-serif;
  --wa-font-family-code: "IBM Plex Mono", ui-monospace, monospace;
  --wa-font-size-scale: 1;
  --wa-border-radius-scale: 0;
  --wa-space-scale: 1;
  --ms-brand-key: #d9902f;
  --ms-heat-0: #1b1d21; --ms-heat-1: #3a2f1c; --ms-heat-2: #6b4d1f; --ms-heat-3: #a56f26; --ms-heat-4: #d9902f;
}
.wa-dark, :where(:root) {
  --wa-color-surface-default: #121316; --wa-color-surface-raised: #1b1d21;
  --wa-color-surface-lowered: #0b0c0e; --wa-color-surface-border: #2e3137;
  --wa-color-text-normal: #e9e4d8; --wa-color-text-quiet: #9a968c; --wa-color-text-link: #e6a84e;
  --wa-shadow-s: none; --wa-shadow-m: 0 0 0 1px #2e3137;
}
.wa-light {
  --wa-color-surface-default: #f3f1ec; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #e7e4dc; --wa-color-surface-border: #cfcabd;
  --wa-color-text-normal: #1b1d21; --wa-color-text-quiet: #666258; --wa-color-text-link: #8a5a12;
}
.date, .dur { font-family: var(--wa-font-family-code); letter-spacing: 0.02em; }
wa-card::part(base) { border: 1px solid var(--wa-color-surface-border); box-shadow: none; }
```

Layout personality: wide on desktop (the heat map wants width), list-first on a phone; no hero. Year numbers in Hebrew letters (תשל"ט) with the monospaced Latin year beside them.

## Data needs
Concept items 1 (with `order` and `hm_path`), 3, 5, 8. Specific: an **event** table grouping `speaker(87)` farbrengen rows by (year, delivered day) with the HM category title as the event label (`שבת פרשת … `, `י"ט כסלו`); rows whose `cal` holds an occasion and a delivered day (**[V]** e.g. `cal:06-11` delivered, `cal:06-14` occasion) keep both, so a Purim maamar said on 11 Adar is found under both.

## Acceptance
- The heat map has a cell for every (year, month) with rows; its total equals the site total.
- `/kol-rabbeinu/day/03-19/` lists Yud-Tes Kislev recordings from 38 years **[V]**.
- A farbrengen page plays its parts in order without interaction.
- Default scheme is dark; the light scheme passes contrast.
