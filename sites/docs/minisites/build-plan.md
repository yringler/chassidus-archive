# Mini-sites: build plan

Work packages for a team of parallel Opus agents building the mini-site collection designed in [../concept-minisites.md](../concept-minisites.md) and the eighteen specs in this folder. One package builds the framework, then one package per mini-site (two small sites share a package), then one integrates.

This plan covers only the fourth Worker. The repo-wide plan is [../build-plan.md](../build-plan.md): its phases P0 (workspace, types, fixture), D1 (data pipeline), D2 (data client) and U1 (UI kit, player core) come first and are not repeated here. All paths below are under `sites/`.

**Note for the lead.** `../build-plan.md` still describes the collection as package "M1. Mini-site shell" under `apps/mini/` with a `registry.json` and `minis/_example/`. That predates the concept; [../data-layer.md](../data-layer.md) and [../stack.md](../stack.md#wrangler) already place the code in `minisites/`. Packages MF0–MF2 below replace M1. The other document's owner should update its M1 entry and its order diagram; nothing else in it changes.

## Rules for every package

**Long lists (2026-12-10).** Every list follows AGENTS.md "Pagination and counts": 200 rows a page, at most 2 pages, longer lists as outlines of narrower pages whose counts open exactly what they count. The framework's list modules do it themselves (there is no page-size param; `outline` chooses levels); a site module that lists rows uses `util.chunkGroups` / `util.PAGE_SIZE` and `framework/modules/outline.ts` (see "Long lists" in [../concept-minisites.md](../concept-minisites.md#long-lists)). The build fails a page over 450 KB. Before finishing, `find dist/mini/<slug> -type d -name page` must show no list with more than 2 pages.

The rules of `../build-plan.md` apply (strict TypeScript, no reading of other projects' folders, every data string escaped, nothing under `dist/` committed, no commit or push unless the lead says so). In addition:

- A site package edits **only its own folder**, `minisites/sites/<slug>/`. It never edits `minisites/framework/`, `minisites/build/`, another site's folder, or `packages/`.
- If a site needs something the framework lacks, it first tries a site-local module in `minisites/sites/<slug>/modules/`. If the need is a change to a shared module, it stops and files a request in `minisites/REQUESTS.md` (append-only, one line: slug, module, what, why). The framework owner answers requests in batches.
- Every count shown on a page comes from the build, never typed in. The build prints each site's selection count; the package compares it with the **[V]** number in its spec and explains any difference in its closing note (the data moves: gurari and baras are live mirrors).
- Playback checks run on a build with `config/audio-policy.json` set to `play` in a local, uncommitted copy, or on R2 rows. Every site is also checked once with the committed policy (`link`): no broken players, a source link on every row.
- Each site ships Hebrew and English chrome unless its spec says otherwise, light and dark schemes, and passes AA contrast for text/surface and brand/on-brand pairs.
- Each package ends with its acceptance check passing and a short note of what was not done.

## Folder ownership

```
minisites/
  wrangler.jsonc  src/worker.ts                MF0
  build/                                       MF0   (select DSL, page generator, brand-scale, registry, budgets)
  framework/                                   MF0   (router/<main> swap, <ms-player> shell, progress store, chips, i18n)
  framework/modules/<module>/                  MF0   (home, toc, section, shelf, people, course, today, calendar,
                                                      timeline, piece, queue, prose)
  shared/fonts/  shared/icons/                 MF0
  sites/_template/                             MF0
  sites/_index/                                MF2   (the root index page: its site.json-like config, theme, cards)
  sites/<slug>/                                the site's package: site.json, theme.css, content/, modules/, test/
  REQUESTS.md                                  append-only, everyone; resolved by MF0's owner
  test/                                        MF3
```

## Phase A: framework (one agent, then a second joins)

**MF0. Framework core**

- Starts when P0's types and fixture exist; needs U1's player core and D2's `normalize` before it can finish.
- Owns: everything marked MF0 above.
- Does:
  1. The `site.json` schema and validator; the `select` DSL (`all`, `any`, `not`, `has`, `eq`, `in`, `occasion`, `delivered`, `speaker`, `src`) evaluated over `dist/data/v1/`.
  2. The page generator: routes → modules → static HTML into `dist/mini/<slug>/`, with per-site data shards under `/<slug>/_/data/`.
  3. The twelve page modules of the concept's table, each rendering from data with **no site-specific code**, each working with a null speaker, a null `play`, and no English label.
  4. Chrome: header, back-to-index link, language and scheme toggles, footer credits; the `<main>` swap router; `<ms-player>` over the `@tlt/ui` core (queue, play-through, sleep timer, speed, resume, `alts` fallback, link-only state).
  5. Theming: the Web Awesome bundle (the concept's component list), the three free theme stylesheets with the Awesome theme's remote font import stripped, `build/brand-scale.mjs` (key colour → eleven tints, contrast-checked), per-site `theme.css` and `card.css` assembly, self-hosted fonts for the families in the concept's table.
  6. Derived tables used by more than one site: farbrengen **events** (group by speaker or HM category, delivered day and year), **albums** from HM categories, the daily Tanya **cycle** flag, the collection's luach copy with leap-year flag and nearest-occasion.
  7. The Worker script: `/today` and `/<slug>/today` redirects from the luach, themed 404s.
  8. `sites/_template/` and a README for site authors: the `site.json` reference, the module parameters, how to run one site (`npm run build:mini -- --site <slug>`), how to add a font.
- Acceptance: `_template` builds on the fixture and on real data; each module has a story page under `/_dev/<module>/` rendering fixture data in RTL and LTR, light and dark; a module story with every optional field missing renders without empty blocks; the shared bundle (framework JS + Web Awesome components) is under 120 KB gzip and a page's own CSS under 25 KB gzip; no request leaves the origin except audio; `brand-scale` rejects a key colour that cannot reach 4.5:1; the `select` evaluator reproduces these counts on real data: Tanya 5,242, daily genre 2,898, `speaker(87)` 5,629, stories 742, occasion 10,158.

**MF1. Pilot sites: `tanya` and `yomi`**

- Starts when MF0 has modules `home`, `toc`, `section`, `people`, `course`, `today`, `calendar`, `shelf` and the player working on the fixture. Works beside MF0's agent; this is where the framework's gaps show up.
- Owns: `minisites/sites/tanya/`, `minisites/sites/yomi/`.
- Why these two: between them they exercise the sefer modules, the calendar modules, the Worker redirect, two languages, the teacher-archive rows and the cluster rule.
- Acceptance: the acceptance lists in [tanya.md](tanya.md) and [yomi.md](yomi.md); plus a written list of every `REQUESTS.md` item raised and how it was resolved, so that phase B starts on a settled framework.

**Gate.** Phase B starts when MF1 passes and MF0's owner declares the module parameters frozen. After the gate, a change to a shared module needs the lead.

## Phase B: the sites (parallel; up to eight agents at once)

Each package owns exactly the folders named and nothing else. Acceptance for each is the "Acceptance" section of its spec, plus the common checks below.

| Package | Sites (folders under `minisites/sites/`) | Main modules | Site-specific work | Size |
|---|---|---|---|---|
| **MS1** | `rambam` | toc, section, course, shelf | three-level toc; fourteen book colours; mitzvah-number parser | L |
| **MS2** | `kol-rabbeinu` | today, timeline, course, calendar, shelf | the years × months heat map (site-local module); event pages | L |
| **MS3** | `parsha` | today, section, toc, shelf | per-chumash brand scales; maamar grouping; double parshiyos | M |
| **MS4** | `moadim` | today, calendar, section | the year wheel (site-local module); thirteen month scales; daily-row exclusion | L |
| **MS5** | `maamarim` | piece, toc, timeline, shelf | teacher columns; client-side ד"ה filter; `dibur_only` note | L |
| **MS6** | `hemshechim`, `likkutei-torah` | toc, piece, course | the two ordered maamar lists (hand-made, reviewed by the owner); route line; two-column toc | M |
| **MS7** | `reb-yoel` | home, toc, course, shelf, timeline, queue | sugya index; course/library split; serves as the template for further teacher sites | M |
| **MS8** | `sippurim`, `niggunim` | shelf, queue, course, people | the chain; random story; generated sleeves; shuffle; niggun duplicate check | M |
| **MS9** | `farbrengen` | today, timeline, course, shelf | event grouping for speaker-less rows | M |
| **MS10** | `english`, `geula` | home, course, shelf, queue, prose | start-here paths (hand-picked lists); glossary; daily piece | M |
| **MS11** | `series` | course, shelf | progress rails; export/import; pace calculator; gap display | M |
| **MS12** | `gurari`, `baras` | home, toc, course, shelf | teacher-catalog columns; עיון/גירסא switch; "new" feed and podcast feeds; download buttons | M |

Pairs share a package where they share modules and one agent's context covers both; no two packages share a folder.

**Common acceptance checks for every site package**

1. `npm run build:mini -- --site <slug>` succeeds on real data and prints a selection count within 2% of the spec's **[V]** number, or the closing note says why not.
2. Every route in the spec's table exists; the site's internal link check finds nothing broken; links to sibling mini-sites and to the archive are collected in `sites/<slug>/test/outbound.json` for MF3 to verify (`npm run outbound:mini` rewrites every one from the build; `-- --check` fails on a stale one).
3. The site's identity is applied from `site.json` and `theme.css` alone: the stock theme, palette, brand and scheme classes on `<html>`, the token overrides from the spec, the two fonts. A screenshot of the home page and one inner page in each scheme and each direction is saved under `sites/<slug>/test/shots/`.
4. With the committed audio policy (`link`), every row shows a source link and no dead player; with `play`, the first row of each page type plays, seeks and resumes.
5. Keyboard-only navigation reaches the player and every list; contrast passes AA.
6. The site's page count is within the spec's estimate by a factor of 1.5 and its total weight under 30 MB.
7. No file outside `minisites/sites/<slug>/` (or the pair's two folders) is changed; `git status` proves it.

## Phase C: index and integration (two agents)

**MF2. Root index and registry**

- Starts when at least six sites pass; finishes after all do.
- Owns: `minisites/sites/_index/`.
- Does: the index page of the concept (the "Today" strip, the six groups, cards drawn in each site's own tokens from `card.css`), `/sites.json` with the fields in [../data-layer.md](../data-layer.md#mini-site-contract), the `featured` ranks (`yomi` 1, `tanya` 2, `kol-rabbeinu` 3, `sippurim` 4) and the `rotate` rules (`moadim` before a yom tov, `parsha` otherwise).
- Acceptance: `/` lists eighteen cards in six groups, each visibly in its own colours and heading font; counts on the cards equal the sites' build counts; a tagline over 90 characters fails the build; the landing page's build (`H1`) accepts the registry.

**MF3. Collection checks**

- Starts when all sites pass. May be done by the repo-wide integration package I1.
- Owns: `minisites/test/`.
- Does: cross-site link check over every `outbound.json`; the eighteen identities side by side on one contact sheet (home pages, both schemes) to confirm they read as different places; total file count against the limit (fail over 15,000); a run of every `/today` redirect for ten dates, including an Adar I date, a double parsha, a week when Israel and the diaspora differ, and the day after a yom tov; a full build under each audio policy mode.
- Acceptance: all of the above pass; the whole collection builds from `dist/data/v1/` in under five minutes; a short report lists every **[G]** in the specs with what the builders found.

## Order

```
P0 ─ D1, D2, U1 ─┐
                 MF0 ──┬── MF1 (tanya, yomi) ── gate ──┬── MS1 … MS12 (parallel) ──┬── MF2 ── MF3
                       └── continues answering REQUESTS ┘                           │
                                                                                    └── H1 reads sites.json
```

- MF0 can start on the fixture as soon as P0 is done.
- At most two agents before the gate, up to eight between the gate and MF2 (twelve packages, so they run in two waves: MS1–MS8, then MS9–MS12 as agents free up; or all twelve if the lead has the capacity).
- Suggested first wave by audience: MS2, MS3, MS4, MS1, MS8, MS7, MS10, MS5.

## What needs the owner before a package can finish

See [../owner-decisions.md](../owner-decisions.md): the Pro licence (none), the Rambam schedule (`@hebcal/learning`), the niggun albums (feature them), and the teachers' consent and the baras files (assume consent, include them) are decided. Only the audio policy and the MS6 order review remain open.

| Package | Needs |
|---|---|
| all | the audio policy decision (until then sites are link-only for HM and otzer rows) |
| MF1 (`yomi`), MS1 | a daily Rambam schedule source, or agreement to ship without "today's Rambam" |
| MS6 | review of the two hemshechim's maamar order and the Torah Or / Likkutei Torah section order |
| MS8 | whether the published niggun albums may be featured |
| MS10 | an English-speaking reviewer for the start-here paths |
| MS12 | the teachers' names, short texts and consent; whether the three "secretly recorded" baras files stay out; where the non-facet catalog columns come from (data-layer question in the concept) |
| MS7, MS8 | approval of any biographical text |
| MF0 | whether a Web Awesome Pro licence exists (decides whether Pro themes are bundled) |
