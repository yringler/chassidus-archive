# Mini-sites: the collection

One Cloudflare Worker on one subdomain of torahlearningtools.com hosts many small themed sites at paths (`/tanya/`, `/yomi/`, `/kol-rabbeinu/` …). Each mini-site serves one audience with one slice of the archive and has its own look. All of them share one codebase, one data layer and one Web Awesome base. The root `/` is the index of every mini-site.

This page is the architecture. The per-site specs are in [minisites/](minisites/), one file per slug, and the work split is in [minisites/build-plan.md](minisites/build-plan.md). The data the mini-sites read is defined in [data-layer.md](data-layer.md#mini-site-contract), and the Worker, Wrangler and Web Awesome facts shared with the other three sites are in [stack.md](stack.md). This is design only: no site code exists yet.

Markers: **[V]** verified on the data or on a page fetched on 2026-12-10, **[E]** an estimate or judgement, **[G]** a guess that needs checking. Counts come from `unified/data/` (build recorded in `unified/data/summary.json`), `gurari/data/` and `baras/data/`.

## Conventions used in every spec

**Canonical recordings.** Every count in these docs is after de-duplication unless it says "raw". A recording is *canonical* when `cluster_id` is null, or its cluster is not tier A, or `rid` equals the cluster's `canonical_rid` (`unified/data/clusters/`). **[V]** That leaves 31,936 of the 35,149 recordings (17,015 h): 25,047 HM and 6,889 otzer. A mini-site lists canonical recordings only and keeps the other cluster members as fallback audio URLs.

**Default sources.** A site's `select` reads canonical rows of the general multi-teacher sources: Heichal Menachem (`hm`), Otzer HaChassidus (`otzer`), since 2026-12-18 (owner decision) video.chasidut.net (`chasidut`), and since 2026-12-21 (owner decision) the @chassidus YouTube channel (`ytchassidus`) (`select.ts` `DEFAULT_SOURCES`). The teacher archives (`gurari`, `baras`, `mgourarie`) and `zichronos` are added with `extra_sources`. A site that leaves out a default names `sources` outright and says why in `sources_note`; which sites do that today, and what each needs before it takes the new source's rows, is in [minisites/chasidut-default.md](minisites/chasidut-default.md) and [minisites/ytchassidus-default.md](minisites/ytchassidus-default.md).

**Filter notation.** Selections are written over the columns of `unified/data/recordings/`:

- `has(work, "work:tanya")`: the list column `work` contains that sid.
- `occasion(cal)`: the `cal` sids whose `cal_role` is `occasion` or `both`; `delivered(cal)` likewise.
- `lang_en`: the row's language code `l` is `en` (`l` is the spoken language when set, else the source site's language label mapped to a code in `packages/data`; it was `lang in ("en", "אנגלית")`, the raw label, until pipeline d1-6). `spoken_lang` is null on every row today **[V]**, so the two give the same rows.
- `speaker(87)`: `speaker_id == 87`.
- `lt(duration_s, 600)`: a numeric column below a number (null never matches); `taught_year(5785)`: `class_date.taught_year` is that year (a list, or null for rows with none). Both added for wechter (2026-12-17); the full list of operators is in `minisites/build/select.ts`.
- `pass("tanya/likkutei_amarim:58:5772")`: `pass.key` is that key, compared whole and never split (a list; `"*"` for any row with a pass; null for rows with none). Added for series (2026-12-18), so a site can name a pass's rows.
- gurari and baras rows are selected over their own catalogs (`gurari/data/catalog/files/`, `baras/data/catalog/files/`) by the `u_*` sid columns, and play from `public_url` in `data/audio/files/`.

**Hours** are `sum(duration_s) / 3600`, rounded.

## The use cases, measured

Candidates were measured on the data and ranked by audience size (**[E]**, my judgement of how many people look for this) and data depth (**[V]**, counted).

| # | Use case | Slug | Recordings / hours [V] | Audience [E] | Verdict |
|---|---|---|---|---|---|
| 1 | Tanya, chapter by chapter, many teachers | `tanya` | 5,242 / 3,102 h; all 53 chapters covered (extended 2026-12 with chasidut.net: 7,086 / 4,463 h, R' Chaim Shalom's yearly passes; spec [minisites/tanya.md](minisites/tanya.md) "Built 2026-12") | very large | build |
| 2 | Today's daily study (Tanya, Hayom Yom, Sicha Yomi, Rambam) | `yomi` | 2,898 / 595 h daily-genre, plus Rambam | very large, returns daily | build |
| 3 | The Rebbe's own voice by date and year | `kol-rabbeinu` | 5,629 / 2,363 h; 1,008 farbrengen dates; 5711–5752 | very large | build |
| 4 | Weekly parsha companion | `parsha` | 3,988 / 2,432 h; all 54 parshiyos, fewest 21 | large, returns weekly | build |
| 5 | Yom tov and Chassidic dates | `moadim` | 10,158 / 5,813 h tied to an occasion | large, seasonal peaks | build |
| 6 | Rambam, chapter by chapter | `rambam` | 3,440 / 1,386 h; 1,000 chapters in English and in Yiddish | large | build |
| 7 | Stories of the Rebbeim and chassidim | `sippurim` | 742 / 250 h; 642 name a person | large, broadest age range | build |
| 8 | Reb Yoel Kahn | `reb-yoel` | 4,787 / 3,443 h; 289 series | large | build |
| 9 | English entry point | `english` | 5,133 / 2,204 h in the English library without niggunim; 29 speakers | large | build |
| 10 | A maamar and every class on it | `maamarim` | 7,727 / 5,658 h on 1,154 named maamarim; 356 taught by 2+ speakers, 49 with the Rebbe's recording and a class | medium-large | build |
| 11 | Chassidim's farbrengens | `farbrengen` | 1,923 / 1,235 h; 148 speakers; 671 for Yud-Tes Kislev | medium-large | build |
| 12 | Niggunim | `niggunim` | 1,399 / 118 h | medium-large | build |
| 13 | Torah Or and Likkutei Torah | `likkutei-torah` | 1,674 / 1,109 h; 304 maamarim; 42 speakers | medium | build |
| 14 | Hemshech Samach-Vav and Ayin-Beis | `hemshechim` | 1,269 / 1,079 h | medium, very committed | build |
| 15 | Complete courses to follow start to finish | `series` | 74 series of 20 h or more: 6,916 / 4,864 h | medium | build |
| 16 | Rabbi Gurari's shiurim | `gurari` | 679 files, 487 h in R2 | medium, an existing following | build |
| 17 | Moshiach and Geula | `geula` | 445 / 287 h | medium | build |
| 18 | Rabbi Baras's classes | `baras` | 199 files, about 103 h [E] | small, an existing following | build |
| 19 | Reb Michoel Seligson: *Zichronos of the Rebbe* stories through the year, and his Hayom Yom classes | `seligson` | 1,314 rows / 265 h: 493 counted stories (176 h) from zichronos.app + 417 archive classes (22 h) | medium-large, an existing following (podcast, WhatsApp) | build (2026-12-14; spec [minisites/seligson.md](minisites/seligson.md)) |
| 20 | Reb Chaim Shalom Deitch: his yearly Tanya cycle, the sefarim and maamarim of his second shiur, Tehillim, halacha, farbrengens and Hayom Yom, by program, sefer and year | `reb-chaim-shalom` | 8,318 / 4,475 h | medium, Hebrew and Yiddish learners | build (2026-12-14), rebuilt 2026-12 on the chasidut.net data (spec [minisites/reb-chaim-shalom.md](minisites/reb-chaim-shalom.md)) |
| 21 | Reb Zalman Gopin: his classes as courses (Tanya, Samach-Vav, Sefer HaMaamarim) in Yiddish and Hebrew | `gopin` | 1,186 / 1,018 h | medium | build (2026-12-14; replan built 2026-12-18 with chasidut.net; spec [minisites/gopin.md](minisites/gopin.md)) |
| 22 | Reb Yosef Yitzchok Ofen: maamarim in depth, each a short course, by sefer, maamar and part | `ofen` | 711 / 681 h | medium, very committed | build (2026-12-14; spec [minisites/ofen.md](minisites/ofen.md)) |
| 23 | Reb Leibel Altein: his courses in order (Tanya, the Rashab's kuntresim, Samach-Vav) in Yiddish | `reb-leibel` | 825 / 596 h | medium | build (2026-12-14; spec [minisites/reb-leibel.md](minisites/reb-leibel.md)) |
| 24 | Reb Mendel Wechter: Tanya, maamarim and Likkutei Sichos by sefer, chapter and part | `wechter` | 820 / 444 h | medium | build (2026-12-14; spec [minisites/wechter.md](minisites/wechter.md)) |
| 25 | Reb Shlomo Kaplan: one maamar at a time, session by session, in Yiddish, English and Hebrew | `reb-shlomo-kaplan` | 625 / 657 h | medium | build (2026-12-14; replans built 2026-12-18 with chasidut.net and 2026-12-22 with the @chassidus channel; spec [minisites/reb-shlomo-kaplan.md](minisites/reb-shlomo-kaplan.md)) |
| 26 | Reb Fishel Oster: the weekly Torah Or and Likkutei Torah shiur, the Rebbe's maamarim and sichos, farbrengens | `reb-fishel` | 587 / 396 h (about 28 h are unmarked duplicates) | medium, returns weekly | build (2026-12-14; spec [minisites/reb-fishel.md](minisites/reb-fishel.md)) |
| 27 | Reb Yossi Jacobson: the English Tanya as a course reader (introduction, chapters 1–53, summations), Igeres HaTeshuva 1–6, and a Yiddish door | `jacobson` | 437 / 345 h: English 337 / 258 h, Yiddish 100 / 87 h | medium, English learners of Tanya | build (2026-12-14; spec [minisites/jacobson.md](minisites/jacobson.md)) |
| 28 | Rabbi Baruch Wilhelm: one course of study, Tanya from start to finish, then Chassidus on the parsha | `baruch-wilhelm` | 715 / 344 h | medium | build (2026-12-14; spec [minisites/baruch-wilhelm.md](minisites/baruch-wilhelm.md)) |
| 29 | Reb Meilich Zwiebel: maamarim line by line in Yiddish (Samach-Vav, 5665, the Rebbe's maamarim, Tanya) | `reb-meilich` | 572 / 319 h (about 211 distinct h: many classes are counted twice) | medium | build (2026-12-14; spec [minisites/reb-meilich.md](minisites/reb-meilich.md)) |
| 30 | Reb Asher Farkash: his courses (a whole year of the Rashab's maamarim, Tanya by chapter, Yiddish parsha talks) | `farkash` | 531 / 309 h | medium | build (2026-12-14; spec [minisites/farkash.md](minisites/farkash.md)) |
| 31 | Reb Zushe Alperovitz: one maamar line by line, thirteen whole courses and single-class maamarim | `reb-zushe` | 275 / 285 h | small-medium | build (2026-12-14; spec [minisites/reb-zushe.md](minisites/reb-zushe.md)) |
| 32 | Reb Sholom Ber Levin: the weekly halacha shiur by area and subject, his classes before each Yom Tov, and talks on the Chabad library (the first site on chasidut.net data) | `reb-sholom-ber` | 833 / 454 h | medium | build (2026-12-17; spec [minisites/reb-sholom-ber.md](minisites/reb-sholom-ber.md)) |

Rows 20–31 are the speaker sites: every speaker with more than 250 counted hours has one or is covered by another site. The review, with the three speakers who do not get one and why, is [minisites/speaker-review.md](minisites/speaker-review.md).

### Dropped, and why

| Candidate | Measured [V] | Why it does not stand alone |
|---|---|---|
| Yiddish-language listeners | `lang` yi/אידיש labels 20,842 rows | `lang` is the site's label; HM's `yi` library mixes Yiddish and Hebrew and `spoken_lang` is empty. A "Yiddish site" would be wrong on many rows **[E]**. It becomes a language chip on every mini-site once `overrides/language.json` fills in |
| Women's content | `topic:women` 72 / 12 h, two speakers | Too thin. A shelf inside `english` |
| Children's content | none found: no genre, topic or category for it | Nothing to build on. `sippurim` is the closest family listening |
| Chinuch | `topic:chinuch` 134 / 29 h | Thin; a shelf inside `english` and `kol-rabbeinu` |
| Tefila / davening | `topic:tefila` 374 / 208 h, 193 of them one speaker | One series dominates; it is a course in `series`, not a site |
| Pirkei Avos | 207 / 131 h | Seasonal and small; a summer block inside `moadim` |
| Derech Mitzvosecha | 670 / 496 h, 20 sections | Left out of the first round. Built 2026-12-24 as `derech-mitzvosecha`: [minisites/derech-mitzvosecha.md](minisites/derech-mitzvosecha.md) |
| Derech Chaim | 259 / 129 h, 17 sections | Built 2026-12-27 as `derech-chaim`, asked for by the owner: [minisites/derech-chaim.md](minisites/derech-chaim.md) |
| Shaar HaYichud (the Mitteler Rebbe) | 471 / 172 h, 54 sections | Built 2026-12-30 as `shaar-hayichud`, asked for by the owner: [minisites/shaar-hayichud.md](minisites/shaar-hayichud.md) |
| Likkutei Sichos | 430 / 327 h | Lives inside `parsha` (222 carry a parsha) |
| The Rebbeim's lineage | `rebbe` facet covers 7 Rebbeim, but 102 / 52 h for the Mitteler Rebbe and 55 / 33 h for the Rebbe Maharash | Too uneven for a site of its own. The lineage is the navigation spine of `sippurim` and a view in `maamarim` |
| Yechidus | 303 / 76 h | A section of `kol-rabbeinu` |

## The root index (`/`)

The index is itself a small themed page, neutral on purpose so that the mini-sites carry the colour. Built by `sites/minisites/sites/_index/` (its README has the commands and checks). It holds 31 sites (2026-12-14: 15 topic collections and 16 teachers, every speaker over 250 hours among them) and is designed for more; nothing on it is written per site.

From top to bottom:

- **Hero.** Kicker with the number of collections (from `sites.json`), a one-line headline with no number, one sentence of lede, and beside it a **filter** and a link to search every recording on Explore.
- **"All collections", the directory.** One row per group: the group's label and count (linking to its section), then a **pill per site**: a swatch in the site's brand colour and its `short_name`, linking to the site. This replaced the old colour bar (one unlabelled stripe per site, which said nothing about where it went) and the group chips. On a wide screen, once a group has 10 or more sites (the teachers) it takes a second column of its own, so the directory stays about 350 px tall at 31 sites and at 35. On a phone such a group shows its first four pills (the most hours) and a "Show all N" button (16 today) that opens the rest in place, so the directory stays one screen; the filter and the page without JS show every pill, and every teacher also has a card in the Teachers section.
- **Today.** Four tiles (today's learning in `yomi`, this week's parsha in `parsha`, the coming date in `moadim`, "on this day" in `kol-rabbeinu`), each led by a chip in its site's colour and name; the calendar slot's rule is in `config.json` `rotate`. A 2 × 2 grid on a phone.
- **Groups.** Mini-sites are grouped by *why you came*, not by data type. A site's own `site.json` `group` puts it in a group; `config.json` names the groups, orders them and orders inside them (`order`, or `sort: "hours"`). Each group is a closed `<details>`: its summary shows the label, a generated count and the blurb, and opening it shows the cards. On a wide screen the closed groups sit three to a row, and an open group takes the whole row. A pill's group link (`#g-<key>`) and a hash in the URL open that group; typing in the filter opens every group while it has text and restores them when cleared. Without JS the groups are closed `<details>` the reader opens by hand, every card in the DOM.

  | Group (`key`) | Mini-sites | Inside the group |
  |---|---|---|
  | Every day, לימוד יומי (`daily`) | `yomi`, `rambam` | `order` |
  | By the calendar, לפי הזמן (`calendar`) | `parsha`, `moadim` | `order` |
  | A sefer, start to finish, ספרים (`sefarim`) | `tanya`, `likkutei-torah`, `hemshechim`, `maamarim`, `series` | `order` |
  | The Rebbe, הרבי (`rebbe`) | `kol-rabbeinu` | |
  | Around the table, התוועדות (`table`) | `farbrengen`, `sippurim`, `niggunim` | `order` |
  | Teachers, מגידי שיעור (`voices`) | `reb-yoel`, `reb-chaim-shalom`, `gopin`, `ofen`, `reb-leibel`, `gurari`, `reb-sholom-ber`, `wechter`, `reb-shlomo-kaplan`, `reb-fishel`, `jacobson`, `baruch-wilhelm`, `reb-meilich`, `farkash`, `reb-zushe`, `seligson`, `baras` (17, in hours order) | `sort: "hours"`, most first |
  | In English, or by theme, באנגלית, או לפי נושא (`start`) | `english`, `geula` | `order` |

  The teachers keep the key `voices` (the speaker sites copy it from the existing ones); the Rebbe has his own group. The teachers are ordered by hours, not A–Z: an alphabetical order would mean parsing surnames out of names; if one is wanted, add a sort field to `site.json`.
- **Cards.** Each mini-site is a card drawn *in its own theme* (the registry's ~1 KB card tokens, dark tokens from its `theme.css`, its heading font), so the index previews the place you are about to enter. A **full card** shows the name, the other language's name, the tagline (3 lines at most) and "5,268 recordings · 1,485 h · EN · עב". The teachers get a **compact card**: a brand bar on the leading edge, the name, the other name and the hours on one line, two lines of tagline (none on a phone); four a row on a desktop, two on a phone. Featured sites (`featured` rank 1–4) say "Start here" in words.
- **Search.** The page's filter matches the collections only: `name`, `short_name`, `aka` (other spellings, e.g. "זליגסון") and `tagline` in both languages, whatever the interface language. When nothing matches it links to Explore's `/browse?q=`; search over the recordings themselves belongs to Explore, linked from the hero, the header and the end of the page. Without JS there is no field and every pill and card shows.
- **Language.** English chrome by default with a Hebrew toggle (`?lang=he`, remembered), RTL with logical properties throughout. Each card says which interface languages its site has.
- **Footer.** "The recordings come from Heichal Menachem, Otzer HaChassidus, zichronos.app, chasidut.net, the @chassidus YouTube channel and archives kept by the teachers' students; every recording links to its source", with a link to the archive's sources page. The list is generated from `manifest.json` `counts.by_src` (`build.ts` `sourceList`, which warns on a source it has no name for), so a new source appears without a hand edit.

`site.json` fields the index reads besides `name`, `tagline`, `group`, `featured` and `rotate`: `short_name` (optional, at most 22 characters, defaults to `name`; the index warns when the default is longer) and `aka` (optional). See `_template/README.md`.

**Size budgets** (checked by `_index/test/check.mjs --shots`, at 1280 × 800 and 390 × 664, English and Hebrew; `_index/test/synthetic.ts` builds the page with 16 made-up teachers to check them at 35 sites):

| Measure | Desktop | Phone | At 31 sites, 2026-12-14 (EN desktop / phone) |
|---|---|---|---|
| Hero | ≤ 240 | ≤ 220 | within |
| Directory | ≤ 380 | ≤ 560 | within (teachers folded to 4 pills + "Show all 16" on a phone) |
| Today | ≤ 220 | ≤ 260 | within |
| First pill at y | < 500 | < 560 | within |
| Teachers section (open) | ≤ 700 | ≤ 1,350 | 545 / within |
| Whole page | ≤ 1,600 | ≤ 3,000 | 1,540 (HE 1,507) / 2,364 (HE 2,219) |

The whole-page budget was 4,200 / 7,500 while the groups were open; closing them brought the page under the collection's 1,600 px desktop limit of the time (2,400 since 2026-12-18, owner decision #16) (`check:heights`, [checks.md](checks.md)). The card measures are taken with every group opened by the check.

## One codebase: modules, site configs, themes

### Page modules

A mini-site is a list of routes; each route names a *module* and its parameters. The framework ships these modules:

| Module | What it renders | Used by |
|---|---|---|
| `home` | hero, "continue listening", featured shelves | all |
| `toc` | a work's sections as a table of contents (chapters, parshiyos, books) with counts | tanya, rambam, likkutei-torah, hemshechim |
| `section` | one section: recordings grouped by speaker, then series, in part order | tanya, rambam, likkutei-torah, hemshechim |
| `shelf` | a filtered, sortable recording list with facet chips | all |
| `people` | speakers or persons as a grid with counts | tanya, sippurim, farbrengen, english |
| `course` | one series as an ordered course with progress | series, reb-yoel, gurari, baras, hemshechim |
| `today` | resolves the Hebrew date or the week's parsha to content | yomi, parsha, moadim, kol-rabbeinu |
| `calendar` | month grid / year wheel of dates with counts | moadim, yomi, kol-rabbeinu, farbrengen |
| `timeline` | years on one axis, events on it | kol-rabbeinu, farbrengen, maamarim |
| `piece` | one maamar: the source recording, then every class on it, side by side | maamarim, likkutei-torah, hemshechim |
| `queue` | shuffle / play-through list for short items | niggunim, sippurim |
| `prose` | a Markdown page from the site's `content/` | all (about, how to use) |

Shared chrome around every module: header with the site name and a "כל האתרים" link back to `/`, the persistent player, the footer with source credits (and, above them, the speaker's own websites from the data, `speakers.json` `sites`, and any links site.json sets in `footer_links`).

### The player

One custom element, `<ms-player>`, is a shell over the shared player core in `@tlt/ui` (the same core as the archive's `<tlt-player>`: position store, speed, Media Session, fallback through `alts`), with Web Awesome controls. It is docked at the bottom and survives navigation inside a mini-site: links inside a site swap `<main>` by fetch (with the View Transitions API where available) instead of reloading. It keeps speed, position per recording and a "heard" set in `localStorage`, namespaced per site; there are no accounts. If the primary source fails it tries the row's `alts`. A row whose `play` is null gets a link to the source site instead of a play button.

### Site config

Everything that makes a mini-site lives in one folder:

```
sites/minisites/sites/<slug>/
  site.json      identity, selection, routes, labels, index card
  theme.css      Web Awesome class choice is in site.json; this file holds the token overrides
  content/*.md   about page and any hand-written copy (he + en)
  modules/       optional: a module only this site uses
```

`site.json` in outline:

```json
{
  "slug": "tanya",
  "name": {"he": "תניא", "en": "Tanya"},
  "tagline": {"he": "...", "en": "..."},
  "group": "sefarim",
  "ui_langs": ["he", "en"], "dir_default": "rtl",
  "wa": {"theme": "default", "palette": "default", "brand": "blue", "scheme": "light"},
  "fonts": ["frank-ruhl-libre", "heebo"],
  "select": {"all": [{"has": ["work", "work:tanya"]}], "extra_sources": ["gurari", "baras"]},
  "routes": [
    {"path": "/", "module": "home", "params": {...}},
    {"path": "/likkutei-amarim/", "module": "toc", "params": {"work": "work:tanya/likkutei_amarim"}},
    {"path": "/likkutei-amarim/:n/", "module": "section", "params": {...}}
  ]
}
```

`select` is the filter notation above as JSON (`all`, `any`, `not`, `has`, `eq`, `in`, `occasion`, `speaker`). The build resolves it once into the site's recording set; routes then narrow it.

### Theming with Web Awesome

**Decision: use Web Awesome for all mini-sites: one shared base, a stock theme per site, and a token-override file per site.** The owner's point decides it: Web Awesome themes are built from `--wa-*` design tokens, so one component set can look like thirty-one different places. The alternative (hand-rolled CSS per site) would give no more identity and would cost every builder a player, drawers, tabs and dialogs of their own.

What was checked on webawesome.com on 2026-12-10 **[V]**:

- Current version **3.16.0**.
- Stock themes: **Default, Awesome, Shoelace** (free) and **Active, Brutalist, Glossy, Matter, Mellow, Playful, Premium, Tailspin** (Pro).
- A theme is one stylesheet (`styles/themes/<name>.css`) plus classes on `<html>`: `wa-theme-<name>`, a palette class (`wa-palette-default`, `-bright`, `-shoelace`) and a brand class (`wa-brand-blue` …).
- Colour scheme classes: `wa-light`, `wa-dark`, `wa-invert`. Overrides are scoped with `:where(:root), .wa-light, .wa-dark, .wa-invert` (both schemes) or the light-only / dark-only subsets.
- Tokens: `--wa-font-family-body|heading|longform|code`, `--wa-font-size-scale`, `--wa-font-weight-*`, `--wa-line-height-*`, `--wa-border-radius-scale`, `--wa-space-scale`, `--wa-shadow-s|m`, palette tints `--wa-color-<hue>-<95…05>`, variant tints `--wa-color-brand-<95…05>` (also `neutral`, `success`, `warning`, `danger`), semantic `--wa-color-<variant>-<fill|border|on>-<quiet|normal|loud>`, surfaces `--wa-color-surface-default|raised|lowered|border`, text `--wa-color-text-normal|quiet|link`.
- Component internals are styled with `::part()` and `:state()`.
- **[V]** `wa-brand-<hue>` exists for all ten palette hues (red, orange, yellow, green, cyan, blue, indigo, purple, pink, gray), as do `wa-neutral-<hue>` and the other role classes (stack.md, from the unpacked package). Every site also overrides the brand scale from its own key colour, so the class is only the starting point.
- **[G]** `::part()` names in the specs (`base`, `play`) are illustrative; builders take the real names from the package's `dist/custom-elements.json` (**[V]** button has `base`, `label`, `start`, `end`; card has `header`, `body`, `footer`, so `wa-card::part(base)` in the specs becomes a rule on the host or on `body`), and `<ms-player>` defines its own.

How the mini-sites use it:

1. **One base.** Web Awesome is installed from npm (`@awesome.me/webawesome`, pinned to 3.16.0) and bundled once; only the components the framework uses are imported (button, card, tab-group, details, drawer, dialog, select, input, badge, tag, breadcrumb, progress-bar, slider, tooltip, icon, callout, skeleton, divider, dropdown, tree). **[V]** Twenty components bundle to about 91 KB gzip ([stack.md](stack.md#web-awesome)). Nothing is loaded from a CDN at run time: the Awesome theme's remote font `@import` is stripped and icons come from the local icon library, both as stack.md specifies. Each page also gets the theme's native styles, so lists and tables are styled before the bundle arrives.
2. **A stock theme per site.** Every spec names a **free** stock theme as the baseline, so the collection builds without a Pro licence, and a **Pro alternative** where one fits the site better. If the owner has Pro, switching is one line in `site.json`; the token overrides stay as they are **[E]**.
3. **A token-override file per site** (`theme.css`), written in the spec so the builder can paste it. It sets, in this order: fonts (Hebrew first in each stack), `--wa-font-size-scale`, `--wa-border-radius-scale`, `--wa-space-scale`, the brand scale, surfaces and text colours, then `::part()` tweaks and the site's own `--ms-*` tokens (hero pattern, accent, player colours).
4. **Brand scale.** Each spec gives one *brand key* colour. A shared build script (`build/brand-scale.mjs`) expands it in OKLCH to the eleven tints `--wa-color-brand-95 … -05` and writes them into the built theme, checking 4.5:1 contrast for `--wa-color-brand-on-*` pairs. Surfaces and text colours are given outright in each spec.
5. **Dark mode.** A site declares its default scheme; every site also ships the other scheme (the spec gives the dark or light surfaces where they are not obvious), toggled by a header button that swaps `wa-light`/`wa-dark` on `<html>`.
6. **RTL.** Hebrew pages set `dir="rtl"` and `lang="he"`; English pages `dir="ltr"`. Layout uses logical properties only. **[V]** Web Awesome components support RTL and ship a Hebrew translation (stack.md); the framework package still checks each imported component in RTL.

Theme assignments (details and the token files are in each spec):

| Slug | Free baseline | Pro alternative | Default scheme | Brand key | Hebrew fonts (heading / body) | Feel |
|---|---|---|---|---|---|---|
| `tanya` | Default | Premium | light | `#1f3a5f` ink blue + gilt accent | Frank Ruhl Libre / Heebo | a sefer on the shtender |
| `yomi` | Awesome | Active | light | `#0e9f6e` green | Rubik / Rubik | a daily app |
| `rambam` | Shoelace | Matter | light | `#8c1c2c` crimson | David Libre / Assistant | a codex, fourteen colour-coded books |
| `kol-rabbeinu` | Default | Brutalist | dark | `#d9902f` amber | Noto Serif Hebrew / IBM Plex Sans Hebrew | a tape archive |
| `parsha` | Awesome | Mellow | light | `#2f6fdb` blue, one hue per chumash | Suez One / Assistant | a weekly magazine |
| `moadim` | Default | Mellow | light | changes with the month | Bellefair / Heebo | the wheel of the year |
| `maamarim` | Shoelace | Premium | light | `#7a2e2e` oxblood | Bona Nova / Noto Sans Hebrew | a reading room |
| `hemshechim` | Default | Matter | light with a dark hero | `#0f5c6e` deep teal | Noto Serif Hebrew / Alef | a long expedition |
| `likkutei-torah` | Shoelace | Premium | light | `#5a3a1e` sepia | Tinos / Heebo | an old printed page |
| `reb-yoel` | Default | Brutalist | light | `#1c1c1c` black + one red | Secular One / Assistant | a yeshiva notice board |
| `sippurim` | Awesome | Playful | light | `#c2571a` ember orange | Fredoka / Varela Round | by the fire |
| `niggunim` | Awesome | Glossy | dark | `#b8860b` brass on plum | Karantina / Heebo | a record sleeve |
| `farbrengen` | Default | Mellow | dark-warm | `#a8472a` copper | Miriam Libre / Alef | a table late at night |
| `english` | Awesome | Tailspin | light | `#4f46e5` indigo | Fraunces + Frank Ruhl Libre / Source Sans 3 + Heebo | a friendly front door |
| `series` | Shoelace | Tailspin | light | `#5b3fd1` violet | IBM Plex Sans Hebrew / same | a course catalogue |
| `gurari` | Default | Premium | light | `#2d5a3d` blackboard green | Frank Ruhl Libre / Assistant | a classroom |
| `baras` | Awesome | Brutalist | light | `#e85d04` orange | Rubik / Rubik + Space Mono | a dictaphone |
| `geula` | Default | Glossy | light | `#1e88c8` sky to `#f2b134` gold | Bellefair / Assistant | dawn |
| `seligson` | Default | Default | light | `#2e4a7d` ink blue + `#b7862c` candle gold | Fraunces / Source Sans 3 + Noto Sans Hebrew | an evening notebook |
| `reb-chaim-shalom` | Default | Default | light | `#25386b` navy | Frank Ruhl Libre / Assistant | a study hall's seder limud: the Tanya cycle grid and program doors |
| `gopin` | Default | Default | light | `#5b2a86` violet | David Libre / Heebo | a lecture series |
| `ofen` | Default | Default | light | `#27406b` slate blue | David Libre / Assistant | a maamar opened on the table |
| `reb-leibel` | Default | Default | light | `#1f3a6b` deep blue | Frank Ruhl Libre / Assistant | a shelf of kuntresim |
| `wechter` | Default | Default | light | `#1d4e5f` petrol | David Libre / Assistant | a quiet study page, a sefer's shaar |
| `reb-shlomo-kaplan` | Default | Default | light | `#3d405b` slate | David Libre / Assistant | one maamar, session by session |
| `reb-fishel` | Default | Default | light | `#1d5a4c` green | Frank Ruhl Libre / Source Serif 4 | the weekly shiur |
| `jacobson` | Default | Default | light | `#12504a` ink teal + `#c98a1b` amber | Source Serif 4 + Frank Ruhl Libre / Source Sans 3 + Assistant | a lecture hall |
| `baruch-wilhelm` | Default | Default | light | `#283593` indigo + `#9a7224` brass | Frank Ruhl Libre / Assistant | one course, start to finish |
| `reb-meilich` | Default | Default | light | `#55602a` olive | David Libre / Heebo | line by line |
| `farkash` | Default | Default | light | `#4a2545` plum ink + `#8a5d00` gold | Frank Ruhl Libre / Assistant | a sefer's table of contents |
| `reb-zushe` | Default | Default | light | `#5c2d6b` plum | David Libre / Assistant | one maamar at a time |
| `reb-sholom-ber` | Default | Default | light | `#8a3b12` rust | Frank Ruhl Libre / Heebo | a library's card catalogue |

**Fonts.** All are open fonts with Hebrew coverage (Latin companions named in the specs). They are self-hosted as `woff2` subsets (Hebrew, Latin) under `/_shared/fonts/`, so no page calls a third-party font host. The thirty-one sites use Hebrew-capable families between them, several shared; a site loads only its own two or three files.

### Long lists

The owner's rule (AGENTS.md "Pagination and counts", owner decisions #10–12) holds on every mini-site: **200 rows a page, no list past 2 pages, and a count links to exactly what it counts.** The framework does it for its own modules (`shelf`, `course`, `queue`, `piece`, `section`, `today`); a site module that lists rows uses the same helpers.

- **Up to 400 rows: the full list.** `util.PAGE_SIZE` is 200 for every list; no route sets a page size (the old `page_size` param is gone from every site.json and module). `util.chunkGroups(ctx, groups, PAGE_SIZE)` splits groups of rows into as few pages as a greedy fill needs, splitting a group (marked "continued") rather than pushing it to a third page, so 400 ordinary rows always fit on two pages; page 2 is at `<path>page/2/`. A page holds at most `util.PAGE_BYTES` (420 KB) of row HTML; the build fails any page over 450 KB.
- **Over 400 rows: an outline** (`framework/modules/outline.ts`). The first *level* that splits the rows (at least two groups of 10 or more holding at least half of them; failing that, two such groups whose leftovers fit on the page) gives one entry per group: its label, its count, a link to a narrower page at `<path><key>/` that lists exactly those rows. Groups under 10 rows and rows the level does not tag stay on the outline page under labeled headings (series subheadings when a group mixes series), on at most two pages; if those leftovers pass 400 they get a page of their own (`<path>other/`). A narrower page over 400 rows is outlined again with the levels not used yet. Every narrower page has a breadcrumb through the outline pages above it. **The one exception** (owner): rows that no level can divide (no book, series, teacher, year, date … to split them) are paged plainly, 200 a page, with a note on the page saying why (`at.unsplit`; `trailHtml(ctx, trail, unsplit)` writes the note). The build prints each such list as `warning: unsplit list … /<slug><path> N rows`, for the page guard's allow-list.
- **Levels:** `month`, `day`, `decade`, `year`, `speaker`, `series`, `part` (the top section under a work: hilchos in Rambam, the chapter in Tanya), `book` (or `sefer`: the sub-work, Likkutei Amarim, Sefer Ahavah), `album` (HM leaf category), `person`, `genre`, `letter` (first letter of the title). Without a choice a module tries its default order and skips levels that do not split (on a speaker's page `speaker` never splits).
- **Choosing levels in site.json:** every list module takes `"outline": ["month", "day"]`. An entry `{"level": "day", "href": "/d/:key/"}` links an existing page of the site (`:key` is the level's URL key, here `03-19`) instead of making one; use it only when that page holds exactly the rows counted.

In a site module:

```ts
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml } from '../../../framework/modules/outline';
import { chunkGroups, PAGE_SIZE, pagePath, pageTitle, pagerHtml } from '../../../framework/modules/util';

pages(route, ctx) {
  const p = route.params ?? {};
  return outlinePages(ctx, rows, {
    path: route.path, title: route.title ?? ctx.site.name,
    levels: outlineLevels(ctx, p, ['month', 'day']),    // the route's `outline`, else these
    leaf: (rs, at) => chunkGroups(ctx, [{ group: 0, rows: rs }], PAGE_SIZE).map((c, i, all) => ({
      path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1),
      data: { rows: c.flatMap((x) => x.rows), all: rs, trail: at.trail, unsplit: at.unsplit, paging: { base: at.path, page: i + 1, pages: all.length } },
    })),
  });
},
render(page, route, ctx) {
  if (isOutline(page.data)) return renderOutline(ctx, page);   // or pageHead(...) + outlineHtml(ctx, page.data)
  const d = page.data as MyData;
  return pageHead(ctx, …) + trailHtml(ctx, d.trail, d.unsplit) + ctx.list(d.rows) + pagerHtml(ctx, d.paging);
}
```

`leaf` gets at most 400 rows (or a list no level splits, with `at.unsplit` true) and `at` (`path`, `title`, `vars`, `trail`, `keys`: level → key for every level that narrowed it, `label`: HTML of the last key, `unsplit`). Pass `trailHtml(ctx, at.trail, at.unsplit)` into the leaf page. `rootMax: n` outlines the top list from `n` rows instead of 400, for a list that fits on two pages but reads better split (parsha's `/english/`, 284 rows, by chumash with `rootMax: 0`); pages under it still use 400. `stamp: {…}` copies fields onto every outline page's data, for wrappers that read a wrapped module's data (`key`, `sid`, `course`). The `series` level, the series subheadings and `course`'s series groups are in natural order of the series' names (`util.seriesOrder`: Series # 2 before Series # 10), not by size. A site can pass its own `Level` (`{name, keys(r), label(k), title(k), slug(k), order?, href?}`) in `levels`, e.g. `letterLevel((r) => pieceTitle(r))`, or a maamar level whose `href` links the existing piece pages. `splitRows(rows, levels)` gives one split without pages. Unit tests: `framework/modules/outline.test.ts`.

### Pages a reader can take in (sections, indexes, trails)

Owner decisions #9–13 and the design for consumable pages: a page opens within about three screens (2,400 px at 1280×800; two screens, 1,600 px, until owner decision #16 on 2026-12-18), showing the next level down with counts; rows appear when a reader opens a group or goes to a narrower page. The framework does most of it in the build, so every module and site module that renders `group()` follows it; `npm run check:consumable` (sites/test/consumable.ts) checks the result.

- **The build's pass over `<main>`** (`build/sections.ts`, run on every page): groups made with `group()` and no explicit `open` start **closed** when the page triggers (more than `TRIGGER_ROWS` = 20 rows, or rows plus group chrome over about 900 px) and there are two or more of them; a lone group stays open. Their headings (`h2`, `h3` nested) sit inside `<summary>`; each gets a stable id (`t-<speaker>` for a teacher group, else `g-<title>`); four or more closed groups in a row lay out two to a line. A page with more than 8 groups gets an "On this page" index (C1) of its top-level groups with their row counts, and where a page has an index of its own, one for the groups it leaves out. "Expand all" appears beside Play all. Every list on a page of more than 12 rows has compact one-line rows (`ms-list-c`, C9).
- **Breadcrumb on every page** below a site home: the build makes it from the page's URL ancestors that are pages (labels: `PageSpec.crumb`, else the title). A module overrides it with `PageSpec.trail`, or renders `crumbs()` itself. The outline's "up" trail is gone; the breadcrumb covers it.
- **No dead URL parents**: every folder above a page that is not a page gets a redirect stub (meta refresh, a visible link, `rel=canonical`, `noindex`) to site.json `parents["/f/"]`, else to its nearest ancestor page.
- **Header**: the nav item whose path is the longest prefix of the page's is marked (`aria-current="page"` on an exact match, `"true"` below it). The site home's item only on itself.
- **Components** in `framework/modules/util.ts` (markup contract in the design: `[data-sec-index]`, `details[data-sec][id]`, `[data-sec-all]`, `[data-sec-out]`, `nav[aria-label="Breadcrumb"]`, `rel=prev/next`, `main[data-long="ordered"]`, `[data-paged-why]`): `sections()` and `sectionIndex()` (C1 + C2: groups closed by the same rule, an index over 8, `href` groups as out-links), `group()`, `whoTable()` and `pieceTable()` (C3), `monthGrid()` and `yearCalGrid()` (C4, 30 cells in rows of 10, Hebrew day letters in the Hebrew interface), `yearGrid()` (C5, decades of 10 years), `partStrip()` (C6, ranges of 20), `crumbs()` (C7), `siblings()` and `related()` (C8: prev/next written out with "12 of 53", a numbered strip up to 60, else a closed list of all). The client (`client/page.ts`) opens the groups around a link's target, runs Expand all, opens groups holding filter matches, marks today's grid cell from `html[data-cal]`, and the next-up link opens the range that holds the next part.
- **What the framework modules do with them**: `section` folds teachers with one recording (two, past 12 teachers) into a trailing group, gives teacher groups hours and ids, and has prev/next with the chapter strip; `course` shows a flat course as closed ranges of 20 parts with a part strip, a course with natural parts (series, sections) as closed groups with long parts in ranges; `shelf` shows a month of one-a-day rows as a day grid over ten-day groups, else groups in place by the first level that divides the page (neighbours merge into runs past 16 groups), else ranges of 20; `timeline` uses the year grid on axes of 12+ years, prev/next with position, and splits an undated year like a shelf; `people` keeps cards for teachers with 10+ recordings and folds the rest into closed bands; outline pages render their loose rows as closed groups.
- **Shelves and courses over 200 rows** become outlines (`max: PAGE_SIZE`) when a level divides them; a list nothing divides is paged with the note (`data-paged-why`).

## Routing inside one Worker

- **Static first.** Every page is pre-rendered at build time into `dist/<slug>/…/index.html` and served by Workers Static Assets. The Worker script runs only for the dynamic cases below.
- **Paths.** `/` index; `/<slug>/…` a mini-site; `/_shared/…` framework JS, Web Awesome bundle, fonts, icons (hashed, immutable); `/<slug>/_/…` that site's built theme CSS, card tokens and data JSON. The Wrangler form is in [stack.md](stack.md#wrangler) (`minisites/wrangler.jsonc`, assets in `dist/mini/`, placeholder host `collections.shiurim.torahlearningtools.com`).
- **Dynamic routes in the Worker** (all small):
  - `/<slug>/today` and `/today` (the only paths in `run_worker_first`): take the civil date in the visitor's time zone (`request.cf.timezone`, rolling to the next day at 18:00 local as an approximation of sunset **[E]**), look it up in `calendar/luach.json` through the `ASSETS` binding, and redirect to the static page the site's `today` rule names: the day in `yomi` and `kol-rabbeinu`, the week's parsha in `parsha`, the nearest coming occasion in `moadim` and `farbrengen`. No Hebrew date is computed at run time, in the Worker or the browser.
  - A page a site no longer builds: `/<slug>/_/data/moved.json` (`ctx.shard('moved', {exact, patterns})`) names where its content is now; the script answers 302 (2026-12-22).
  - Unknown `/<slug>/…`: that site's themed 404; unknown slug: the index 404 (`not_found_handling: "none"` sends misses to the script).
  - `/<slug>` → `/<slug>/` is done by the asset handler (`force-trailing-slash`), not the script.
- **`/sites.json`** is a static file the build writes (`dist/mini/sites.json`): per site `slug`, `name.he|en`, `tagline.he|en` (at most 90 characters), `group`, `recordings`, `hours`, `card` (the card's token subset), `featured` (a rank or null) and `rotate`. The index and the landing page's build both read it.
- **Calendar data is shared.** `calendar/luach.json` gives, per civil date, the `cal` sid and the parsha for both schedules. The mini-site build adds what it alone needs to its own copy: whether the Hebrew year is a leap year (for the two daily-Tanya cycles) and each date's nearest coming occasion.
- **Page budget.** Mini-sites do not own a page per recording. A recording is a row in a list, playable in place, with a stable anchor (`#r<id>`) and a "full details" link to the archive's page for it, `<archive host>/r/<id>`. Static pages across the 31 sites: 10,688 HTML pages, 11,760 files in `dist/mini` **[V]** (2026-12-14). (The largest are `rambam` at ~1,100, `kol-rabbeinu` at ~1,400 and `maamarim` at ~1,300.) **What a site shows is a design question** (owner decision #14, [owner-decisions.md](owner-decisions.md)). The only fixed part: every recording must be in the archive, with its audio and core fields. Beyond that, what each surface shows is decided case by case, by whoever designs it (agent, UX/design review), for what best serves that experience. A mini-site may be leaner than the archive (`tanya`'s chapter page, `/tanya/shaar-hayichud/8/`, is deliberately streamlined) or richer (`seligson` owns a page per counted story, `/seligson/r/<id>/`, 493, with its description, timed parts and index entries). The archive likewise shows what serves it: descriptions make sense there; whether it needs timed parts is a design call. **[V]** The limit is 20,000 files per Worker version on Workers Free and 100,000 on Paid (stack.md), so the collection fits either plan; the build fails if it passes 15,000.

## Shared and per-site assets

| Shared (`/_shared/`, built once) | Per site (`/<slug>/_/`) |
|---|---|
| Framework JS: router/`<main>` swap, `<ms-player>`, progress store, filter chips | `theme.css` (stock theme classes + token overrides, brand scale expanded) |
| Web Awesome bundle (components + the three free theme stylesheets, or the Pro ones if licensed) | `card.css` (the ~1 KB token subset the index uses) |
| Fonts (`woff2` subsets), the local icon library | `data/*.json` shards the site's client code reads (recordings in the selection, facets) |
| The collection's copy of `calendar/luach.json`, i18n strings for chrome (he, en) | `content/` rendered pages, the site's hero art (SVG, drawn from tokens) |

Hero art is SVG that reads the site's tokens, so a theme change recolours it. No photographs of people are used anywhere: none are in the data, and a spec that wants a portrait says so as an owner question.

## Data needs

The mini-site build reads only `dist/data/v1/`, the output of the shared data layer, and writes its own per-site selections. [data-layer.md](data-layer.md#mini-site-contract) maps each need to a file; the specs' "Data needs" sections refer to these numbers.

| # | Need | Where the data layer puts it |
|---|---|---|
| 1 | Recordings with all facets, plus a play source, fallbacks, order within a class, and the HM category path | `recordings/detail/*` (`play`, `alts`, `units[].ord`, `hm_paths`), `recordings/index.json`; canonical = the `c` column is empty |
| 2 | Speakers with canonical counts and hours | `speakers.json` (gurari is speaker 73; Rabbi Baras is `9001`) |
| 3 | Subjects with labels in both languages, parents and sibling order | `subjects.json` (`ord`) |
| 4 | Series with ordered members | `series.json` (628 series + the teacher folders) |
| 5 | Pieces: label, owner, year, canonical recordings, speakers | `pieces.json` |
| 6 | Duplicate clusters | `alts` on each row; `clusters.json` |
| 7 | gurari and baras as ordinary rows (`src` `gurari` / `baras`, ids `g-…` / `b-…`), with facets from `u_*`, `play` from `public_url`; a gurari file with a tier-A HM crosswalk joins the HM row's cluster and the R2 copy becomes the play source | `recordings/*` |
| 8 | Hebrew date and weekly parsha per civil date; counts per date | `calendar/luach.json` (built with `@hebcal/core`, three years ahead), `calendar/counts.json` |
| 9 | Per-site selections | the mini-site build itself, from `site.json` `select` |

What the mini-site build still derives on its own, because it is specific to one or two sites: farbrengen **events** (`kol-rabbeinu`, `farbrengen`), niggun **albums** and the daily Tanya's regular/leap **cycle** (all three from `hm_paths` and `sources/hm-categories.json`), the ordered maamar lists of `hemshechim` and `likkutei-torah`, and the catalogue fields of gurari and baras that are not facets (`collection`, `track`, `part_ref`, `recorded_date`, sync `warnings`). **[G]** The last group is not in the data layer's model as described; either its detail rows carry the teacher-catalog columns, or the mini-site build may read `../gurari/data` and `../baras/data` for those two sites only. This is a question for the data-layer owner.

Three facts from the data layer that shape every mini-site:

- **Audio policy.** A row is playable only when its `play` is not null. The committed default in `config/audio-policy.json` is `link` for HM and otzer until the owner has permission, which leaves **only the 868 gurari and baras recordings playable** **[V]**; every other row shows a "listen at the source" link. With `link`, every mini-site but `gurari` and `baras` is a player in name only; the owner has since chosen `play` everywhere (owner decision 6). All modules must render both states, and the specs' playback acceptance checks run on a build with the policy set to `play` (or on R2 rows).
- **Speaker-less rows.** 2,446 raw rows have no `speaker_id` (mostly niggunim and קול רבינו stories). Modules must render without a speaker.
- **Titles are Hebrew/Yiddish.** English interface pages keep Hebrew titles and translate only chrome and subject labels (`label_en`), which many section and piece subjects lack. No spec promises English titles.

## Adding a mini-site

1. Copy `sites/_template/` to `sites/<slug>/`.
2. Fill `site.json`: names, group, `select`, routes from the module table, the `wa` block.
3. Write `theme.css` (the token overrides) and pick two fonts already in `/_shared/fonts/` or add one.
4. Optional: `content/about.he.md`, `about.en.md`.
5. `npm run build -- --site <slug>` prints the measured counts for the selection and every route's page count; the site appears on `/` through the registry.

A new site needs code only when it needs a module that does not exist; that module starts in the site's own `modules/` folder and is promoted to the framework when a second site wants it. Examples that need config only: `derech-mitzvosecha` (`toc` + `section`), a further speaker site (`home` + `course` + `shelf`, as in `reb-yoel`). The twelve speaker sites of 2026-12-14 each added a few site-local modules instead, for the shape of their teacher's work.

## What the landing page should feature

Four, chosen to show the range and to give a reason to come back:

1. **`yomi`**: "today's shiur" is a reason to return every day, and it works for Hebrew, Yiddish and English listeners.
2. **`tanya`**: the deepest single body in the archive (3,102 h) and the most recognisable.
3. **`kol-rabbeinu`**: 2,363 h of the Rebbe's own voice by date; nothing else in the collection is like it.
4. **`sippurim`**: the owner's first example, and the lowest barrier to entry.

A fifth, rotating slot should follow the calendar: `moadim` in the weeks before a yom tov, `parsha` otherwise. `/sites.json` carries a `featured` flag and the rotation rule so that the landing page does not hard-code it.

## Open questions for the owner

Questions 1 and 3 are answered in [owner-decisions.md](owner-decisions.md) (no Pro licence; assume consent).

1. **Web Awesome Pro.** Is there a Pro licence? The specs work on the three free themes; eight sites would look better on a Pro theme (table above).
2. **Playback rights** for HM and otzer audio (stack.md, owner decision 1). Until the audio policy says `play`, only `gurari` and `baras` are real players; the other sites list recordings and link to the source.
3. **Naming the teachers.** gurari is unified speaker 73 (ר' משה אליהו גורארי' **[V]**, `gurari/sync.json`); Rabbi Baras has no entry in unified. The sites need the names and titles they want shown, a short text about each, and their consent to a site in their name. The same for any further single-speaker site.
4. **Which further speakers** should get a site. Answered: every speaker over 300 counted hours (250 until 2026-12-21) has one or is covered by another site ([minisites/speaker-review.md](minisites/speaker-review.md)); the owner confirms names, titles and consent per teacher (question 3).
5. **Israel or diaspora parsha schedule** as the default in `parsha` (the spec defaults to the visitor's time zone).
6. **The subdomain name** for the mini-sites Worker (`mini.` is stack.md's placeholder), and the interface default: these specs are Hebrew-first except `english` and `baras`, while stack.md proposes English-first for the three main sites.
7. **Portraits and artwork.** None exist in the data. The specs use typographic and SVG heroes; real images need a source and permission.
