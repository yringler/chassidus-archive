# Build plan

Work packages for parallel agents. Each package owns a set of paths and touches nothing else; where two packages need the same thing, it is defined in phase 0 and then frozen. All paths are under `sites/`.

Read first, whatever your package: [data-layer.md](data-layer.md), [stack.md](stack.md), and the concept doc of your site.

## Rules for every package

- TypeScript `strict`; no `any`; no new runtime dependency without a line in the package's README saying why.
- Do not edit `packages/data/src/types.ts`, `config/*.json`, the root `package.json` or `tsconfig.base.json` after phase 0. If the contract is wrong, stop and report; the lead changes it once for everyone.
- Never read `../unified/data` or any other project's folder from an app. Apps read `dist/data/v1/` (or the fixture) only.
- Treat every string from the data as untrusted text: escape on output, never `innerHTML` it, never build a URL from it except through the model's `play` and `link` fields.
- Hebrew is UTF-8; emitted JSON is written with Hebrew unescaped; no BOM.
- Do not commit anything under `dist/`. Do not commit or push at all unless the lead says so.
- Each package ends with its acceptance check passing and a short note of what was not done.

## Phase 0: scaffold and contract (one agent, serial)

**P0. Workspace and frozen contract**

- Owns: `package.json`, `tsconfig.base.json`, `config/audio-policy.json`, `config/site.json`, `packages/data/src/types.ts`, `packages/data/fixtures/v1/`, empty package folders with their `package.json`, the root `.gitignore` lines (`sites/dist/`, `sites/**/.wrangler/`), `.github/workflows/sites.yml` (build and test; the deploy job was added later, see deploy.md).
- Does: the npm workspace; the full type definitions for every file in [data-layer.md](data-layer.md#outputs-distdatav1), including the mini-site registry (`sites.json`); a hand-made **fixture** data set in the output format (about 60 recordings chosen to cover: Hebrew, Yiddish and English titles, no speaker, no facets, a 12-part class, a series, a tier-A cross-site cluster, a dead HM file, one gurari and one baras file, a recording under each facet type) so that phase 1 and 2 packages can start before the real pipeline exists.
- Acceptance: `npm ci && npx tsc -b` passes on the empty packages; the fixture type-checks against `types.ts` in a test; `npm run build:data -- --fixture` copies the fixture to `dist/data/v1/`.

## Phase 1: shared packages (three agents, parallel, after P0)

**D1. Data pipeline**

- Owns: `packages/data/src/**` except `types.ts`, `packages/data/test/**`.
- Does: shard readers with hash checks; the normalized model; audio policy resolution; every emitter; `verify`.
- Acceptance: `npm run build:data && npm run verify` passes on the real data; counts equal `../unified/data/summary.json` (35,149 / 208 / 5,261 / 628) and 669 + 199 teacher files; two runs give byte-identical output; `recordings/index.json` is under 5 MB and under 700 KB gzip; `manifest.json` under 40 KB; no file over 5 MB (slices are paged, data-layer.md); with `hm` and `otzer` set to `link`, no output file contains `media.heichalapp.com` or `linodeobjects.com`.

**D2. Data client**

- Owns: `packages/data-client/**`.
- Does: `loadManifest`, `loadIndex`, `loadDetail`, `loadSlice`; `normalize`; `slug`; `searchEntities`, `searchRecordings`; facet bitsets and counts; all usable in a Web Worker and in Node.
- Acceptance: unit tests for `normalize` (nikud, gershayim in four forms, final letters, mixed Hebrew/Latin) and for search ranking on the fixture; a benchmark test: a three-word query over a synthetic 36,000-row index answers in under 30 ms in Node; bundle of the whole package under 8 KB gzip.

**U1. UI kit**

- Owns: `packages/ui/**`.
- Does: the three main sites' token files and the built CSS layers per site ([stack.md](stack.md#identities)); the Awesome theme font-import strip with its assertion; self-hosted font subsets; the local icon library; the player core (no markup) and `<tlt-player>` over it; the language switch snippet; a demo page per identity under `packages/ui/demo/`.
- Acceptance: the three demo pages render the same markup (heading, text, table, form controls, button, card, player) in three visibly different identities, each in LTR and RTL, light and dark; automated contrast check passes AA for text/surface and brand/on-brand pairs in every identity; `<tlt-player>` bundle under 4 KB gzip and passes its tests (play, seek, speed, saved position, `?t=`, next-part event, error state) against a local audio file; no request leaves the origin on any demo page.

## Phase 2: the sites (parallel, after phase 1; they can start on the fixture as soon as P0 is done)

**A1. Archive: generator core and recording pages**

- Owns: `apps/archive/src/build/**` (the build driver, router, layout, HTML escaping helper, sitemap, `_headers`), `apps/archive/src/pages/recording.ts`, `pages/unit.ts`, `pages/home.ts`, `pages/about.ts`, `pages/notfound.ts`, `apps/archive/wrangler.jsonc`.
- Contract for A2: a page module is a file in `apps/archive/src/pages/` that default-exports `{ routes(model): Route[]; render(route, model, ctx): string }`. The driver discovers modules by listing the folder, so adding a page type never edits a shared file. `ctx` gives `layout()`, `esc()`, `link(entity)`, `chips()`, `recordingRow()`.
- Acceptance: on real data the build writes 36,017 recording pages and 5,976 class pages in under 3 minutes; every page validates as HTML (a sampled validator run over 500 pages); a recording page with JavaScript disabled shows title, speaker, facets, parts and (for an R2 recording) a working `<audio>`; a page with no speaker and no facets renders without empty blocks; a non-canonical recording has `rel="canonical"` to its canonical page.

**A2. Archive: entity and list pages**

- Owns: every other file in `apps/archive/src/pages/` (`speakers.ts`, `seforim.ts`, `parsha.ts`, `calendar.ts`, `years.ts`, `topics.ts`, `people.ts`, `genres.ts`, `languages.ts`, `series.ts`, `teachers.ts`, `sources.ts`, `search-shell.ts`).
- Starts when A1 has published the page-module contract and `ctx` (the first thing A1 does).
- Acceptance: page counts match the table in [concept-static.md](concept-static.md#url-scheme) within the paging tolerance; no list page has more than 200 rows; the link checker finds no broken internal link across the whole `dist/archive/`; breadcrumbs on a section page reach the home page through rebbe and work; the Likkutei Amarim page shows a numbered cell for every chapter 1–53 that has a section in `subjects.json`.

**A3. Archive: client scripts**

- Owns: `apps/archive/src/client/**` (`nav.ts`, `filter.ts`, `search.ts`, `search.worker.ts`, `today.ts`, the on-demand Web Awesome bundle).
- Acceptance: budgets in [concept-static.md](concept-static.md#javascript-on-the-page) hold (checked by a size test); search for `תניא פרק כז` and for `tanya 27` both put the Likkutei Amarim chapter 27 section first; audio keeps playing across three link clicks and the back button; with scripts blocked, every page still navigates.

**X1. Explore: shell, store, player bar, queue**

- Owns: `apps/explore/` except `src/views/*/`; it creates `src/views/<name>/index.ts` stubs and the router table that names them.
- Does: Vite + Svelte setup, the data store (index load, Web Worker, bitsets through `@tlt/data-client`), URL state helpers, the player bar and queue, Continue logic, the service worker, `wrangler.jsonc`.
- Acceptance: first-view JavaScript under 90 KB gzip; the app shell is interactive before the index finishes loading; queue and positions survive a reload; "next" follows class → series → section order on fixture cases; every route in the table resolves on a hard reload (SPA fallback).

**X2. Today view** · **X3. Browse view** · **X4. Seforim and Voices** · **X5. Speaker and Timeline**

- Each owns one or two folders: `apps/explore/src/views/today/`, `views/browse/`, `views/seforim/` + `views/voices/`, `views/speaker/` + `views/timeline/`.
- Start after X1's store API and stubs exist (X1's first milestone).
- Acceptance, each: the view's state round-trips through the URL (load a deep link, get the same screen); keyboard-only operation works; "Show as table" gives the same numbers as the chart; each view's chunk is under 30 KB gzip; every "Open page" link resolves to an existing file in `dist/archive/`. Specific: **X2** today's date and parsha match `calendar/luach.json` for ten sampled dates including an Adar I date and a double parsha; **X3** counts beside facet values equal a brute-force count on the real index for 20 random filters, and a filter change paints in under 50 ms on real data; **X4** hours shown for Tanya's four parts sum to the work's total; **X5** no label anywhere says "recorded" or implies a recording date.

**H1. Landing page**

- Owns: `apps/home/**`.
- Acceptance: one HTML page under 60 KB gzip with its CSS and script; works with JavaScript off; shows four, two or zero featured cards plus the calendar card as the registry changes (three fixture registries; the home fixture includes a `sites.json`, so H1 does not wait for the mini-site build); numbers equal `manifest.json` counts; Lighthouse performance and accessibility at least 95.

**M. Mini-site collection**

- Owns: `minisites/**`. Its packages are planned from [concept-minisites.md](concept-minisites.md), not here. What this plan requires of it is the boundary in [data-layer.md](data-layer.md#mini-site-contract): it reads `dist/data/v1/` only, plays audio only through `play` and `alts`, links recordings to the archive's `/r/<id>`, uses the player core from `@tlt/ui`, and writes `dist/mini/sites.json` with the fields the landing page reads.
- Its framework package can start after phase 1, alongside the other sites.
- Acceptance at the boundary: `dist/mini/sites.json` validates against the registry type in `types.ts`; with `hm` and `otzer` in `link` mode no mini-site page contains a source audio URL; every archive link from a mini-site resolves to a file in `dist/archive/`; the file count is under 80% of the chosen plan's limit.

## Phase 3: integration (one agent, after phase 2)

**I1. Cross-site checks and deploy**

- Owns: `sites/test/**`, the deploy steps of `.github/workflows/sites.yml`, `README.md` and `index.json` updates.
- Does: a cross-site link test (every archive "Explore this" link opens the matching filter; every explorer and mini-site link to the archive hits an existing file); the size-budget test for all four; a run with the audio policy in each mode; the file-count check against the chosen plan's limit; preview deploys; the production deploy once the owner has set hostnames and the audio policy.
- Acceptance: the whole pipeline from a clean checkout to four `dist/` folders runs in under 10 minutes; all tests pass; the four preview URLs work on a phone and a desktop in both interface languages; the README's status line and counts are updated.

## Order

```
P0 ──┬── D1 ──┐
     ├── D2 ──┼── A1 ── A2 ──┐
     ├── U1 ──┤   A3 ────────┤
     │        ├── X1 ── X2, X3, X4, X5 ──┤
     │        ├── H1 ────────┤
     │        └── M  ────────┴── I1
```

- P0 alone, first. D1, D2 and U1 together.
- A1, A3, X1 and H1 can begin on the fixture once P0 is done, and must rebase onto the real data when D1 passes. M follows its own plan from the same starting point. A2 waits for A1's contract; X2–X5 wait for X1's store.
- At most ten agents at once on the three main sites (A1, A2, A3, X1–X5, H1 and one phase-1 straggler), plus the mini-site agents.

## Optional packages, on the owner's decisions

- **F1. Free-plan mode** (only if the owner chooses Workers Free): `apps/archive/src/worker.ts` renders recording and class pages on request using A1's templates, with the Cache API. Acceptance: under 20,000 files in `dist/archive/`; the rendered HTML equals the prerendered HTML for 200 sampled ids.
- **F2. Daily cycles** in the luach (Rambam, Tanya), after someone confirms the recordings line up with the cycles.
- **F3. Transcripts**, when the first ones exist: the `transcripts/` emitter, the recording page section, the chunked full-text index.
