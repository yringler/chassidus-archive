# seligson — Reb Michoel Seligson

Spec for the mini-site at `/seligson/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Source projects: [../../../zichronos/README.md](../../../zichronos/README.md) for the stories; the archive's speaker 98 for the classes. Data reference: [../data-layer.md#zichronos](../data-layer.md#zichronos).

## Audience
People who know Rabbi Seligson from *Zichronos of the Rebbe* (zichronos.app, its podcast and WhatsApp clips): English speakers who want a story for today's date, a story about a yom tov or a sefer, or a long evening recording to listen to start to finish. Also his Hayom Yom listeners, who hear a short Yiddish class each day.

## Purpose
His own site, modelled on `gurari`, `baras` and `reb-yoel`. The stories are the centre: every zichronos recording is a story (owner, 2026-12). They are arranged the way he arranged them: through the Hebrew year, and by his own index. His classes in the archive (Heichal Menachem, Otzer HaChassidus) form a second, smaller part of the site. The site credits him and links zichronos.app on every story page. It has its own look and does not copy zichronos.app's.

## Data selection
`select: {"all":[{"any":[{"speaker":98},{"src":"zichronos"}]},{"not":{"has":["flags","zichronos_copy"]}}],"extra_sources":["zichronos"]}`. Every field read is listed in [data-layer.md#zichronos](../data-layer.md#zichronos); nothing is parsed from titles.

| Slice | Field | Count |
|---|---|---|
| Selection | above | **[V]** 1,314 recordings, 265 h |
| Stories (zichronos, not a copy) | `src`, `flags` | **[V]** 897 rows: 493 counted (no flags), 404 pieces (`zichronos_piece`), 175.9 h counted |
| Copies left out | `flags: zichronos_copy` | **[V]** 19 |
| Stories placed in the year | `cal:` sids (from the site's filing and his index) | **[V]** 240 counted, on 86 days; by month 01:42 02:9 03:30 04:16 05:23 06:18 07:40 08:17 09:26 10:13 11:17 12:8 13:1 |
| His index | `sources/zichronos-subjects.json` (`kind`) | **[V]** 237 subjects: dates 26, occasions 21, months 8, years 17, topics 165 |
| Shelves | `lang == he`, else `zichronos.is_full` | **[V]** full 228 (131 h), short 234 (24 h), Hebrew 31 (21 h) |
| Classes (speaker 98, hm + otzer) | `src`, `work`, `genre` | **[V]** 417, 22.2 h, all Yiddish: Hayom Yom 413 (`work:hayom_yom`, one per day by `cal:MM-DD`), farbrengen 3 (2 Iyar 5758), Likkutei Torah 1 |

Named periods (`cal:shabbos_chazon`, `cal:aseres_yemei_teshuva`, `cal:bein_hametzarim`) have no parent month in the subjects; their months come from the luach (`DayCopy.named`).

## Pages and navigation
| Route | Module | Content | Pages |
|---|---|---|---|
| `/seligson/` | `site:home` | hero with credit and totals; Today box; the year as 13 month tiles; doors to his index (5 kinds) and the 3 shelves; his classes by sefer | 1 |
| `/seligson/year/` | `site:year` | the year as a calendar grid of story days; month list | 1 |
| `/seligson/year/<MM>/` | `site:year` | the month's stories (month as a whole, named periods, days; closed groups); then his classes that month by sefer, closed | 13 |
| `/seligson/day/<MM-DD>/` | `site:day` | every luach day: its stories (or "none, here are the month's and the next three days"), seasonal stories, his classes; index subjects for the day; prev/next | 386 |
| `/seligson/today` | Worker | redirects to today's day page (`today: "/day/:cal/"`) | – |
| `/seligson/index/` | `site:index` | his index's five kinds | 1 |
| `/seligson/index/<kind>/` | `site:index` | the subjects of a kind (topics in closed letter groups) | 5 |
| `/seligson/index/<kind>/<no>/` | `site:index` | a subject's recordings, with his note for each | 237 |
| `/seligson/r/<site id>/` | `site:rec` | one story: player, its parts with start times (tap to seek), description, where it is filed, links to zichronos.app, Spotify and the archive. The site's own pages, a design choice for this curated experience (owner decision #14: every recording must be in the archive with its audio and core fields; beyond that, what each surface shows is a design question) | 493 |
| `/seligson/full/`, `/short/` (+ `/a-z/`) | `site:shelf` | by month; undated ones on the A–Z page in letter groups | 4 |
| `/seligson/hebrew/` | `site:shelf` | the Hebrew stories | 1 |
| `/seligson/classes/` | `site:classes` | his classes by sefer; Hayom Yom (413) as a month index linking `/year/<MM>/#c-hayom-yom` | 1 |
| `/seligson/about/` | `prose` | **[G]** draft, for owner review | 1 |

1,143 pages **[V]**. No list runs past one page: days, months and letter groups split everything.

A piece (`zichronos.piece_of`) is never listed next to its full recording (`oneEach`); its links go to the full recording's page at `#i<n>`.

## Distinctive features
- **Today.** A Today box on the home page and `/today`; `local_date` marks the current month tile.
- **Parts you can jump to.** `zichronos.installments` (`at_sec`) as a numbered list; each start time seeks the player (`data-ms-seek`, a framework hook added for this site).
- **His own index**, shown as he built it, with his notes (`refs[].label`).
- **Two parts, labeled.** "Stories: Zichronos of the Rebbe" and "His classes" have their own headings on the home, month and day pages, so the 413 one-minute Hayom Yom classes never mix into the story lists.
- **Stories elsewhere.** Story rows with a `work:` sid also appear on that sefer's pages in `hemshechim`, `likkutei-torah`, `rambam` and `yomi` (Hayom Yom), under their own heading "Stories about this sefer · Zichronos of the Rebbe" (`sites/_lib/stories.ts`). `sippurim` has the whole collection under `/sippurim/zichronos/`; `moadim` lists the stories for each occasion under a "Zichronos of the Rebbe" subheading.

## Visual theme: an evening notebook
Ink-blue and warm paper, with a candle-gold accent: a story told in the evening, written in a notebook. The year is a row of month tiles; a recording's parts read like a table of contents. It looks nothing like zichronos.app's app-style screens.

- **Web Awesome:** `default / default / blue / light`; `brand_key` `#2e4a7d`.
- **Fonts:** Fraunces (headings), Source Sans 3 (body), Noto Sans Hebrew.
- **Tokens:** `--zk-ink #22365d` (header band; `#0d1424` dark), `--zk-gold #b7862c` (rules, current month; `#d9ab52` dark), paper `#fbf7ef`, raised `#ffffff`, lowered `#f1ebdf`, border `#ddd3c0`, text `#1d2433`, link `#2a4a85`; dark surfaces `#121826 / #1a2234 / #0c111c`. Full CSS: `minisites/sites/seligson/theme.css`.

## Name
His name is the data's speaker record for speaker 98 (`speakers.json`: `Reb Michoel Seligson`, `ר' מיכאל זעליגסאן`) everywhere: the site's name, the about page, and every credit the other sites print (read from the data by `tellerName`, `sites/_lib/stories.ts`). Shorter mentions ("Rabbi Seligson's index") are unchanged.

## Open
- About text and Hebrew name spelling: **[G]** draft, for owner review.
- 253 counted stories are not placed in the year (no `cal:` sid); they are reached by the shelves and the index.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 1,317 → 1,325 recordings, 269 → 277 h. The [V] counts above are from before.
