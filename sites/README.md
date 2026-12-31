# sites — public websites over the archive data

This project holds the design and the code of four public websites built from the committed `data/` of [unified/](../unified/README.md), [otzer/](../otzer/README.md), [chassidus/](../chassidus/README.md), [gurari/](../gurari/README.md), [baras/](../baras/README.md), [mgourarie/](../mgourarie/README.md), [zichronos/](../zichronos/README.md), [chasidut/](../chasidut/README.md), [ytchassidus/](../ytchassidus/README.md), [yoelchazara/](../yoelchazara/README.md), the copied Google Drives and channels [mayonei/](../mayonei/README.md), [heichalmonsey/](../heichalmonsey/README.md), [alperowitz/](../alperowitz/README.md), [klyne/](../klyne/README.md), [greenwald/](../greenwald/README.md) and [kaplan/](../kaplan/README.md), and Rabbi Chaim Dalfin's YouTube channel [dalfin/](../dalfin/README.md), and [emunas/](../emunas/README.md) and [shaarhayichud/](../shaarhayichud/README.md), which are linked and not copied ([linked/](../linked/README.md)). All four run on Cloudflare Workers on subdomains of torahlearningtools.com.

**Status: built, not deployed (2026-12-10).** All four sites build from the committed data in about 35 seconds (`npm run build`), every test passes, the cross-site link check finds 0 broken links, and the four Workers run locally under `wrangler dev`. Nothing has been deployed yet. GitHub Actions deploys all four on a push to `main` or a manual run once the two Cloudflare secrets are set; the steps are in [docs/deploy.md](docs/deploy.md), and the hand-written drafts waiting for the owner are gathered in [docs/owner-review.md](docs/owner-review.md). The results of the final checks (build times, links, file counts per Worker, `/today` redirects, audio-policy modes, the mini-site contact sheet) are in [docs/checks.md](docs/checks.md); [docs/integration-todo.md](docs/integration-todo.md) lists what is done and what is still open. `docs/owner-decisions.md` overrides the other docs where they differ.

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| The static archive site: every page type, its URL, the fields it shows, navigation, search, player, Hebrew/RTL, page counts | [docs/concept-static.md](docs/concept-static.md) |
| The interactive site: the seven experiences, what data each uses and how it is computed, framework and size budgets | [docs/concept-interactive.md](docs/concept-interactive.md) |
| What the sites show from the transcripts, where each feature sits, and the parts they share | [docs/transcript-features.md](docs/transcript-features.md) |
| The landing page and its slot for featured mini-sites | [docs/concept-landing.md](docs/concept-landing.md) |
| The mini-site collection (designed separately): the sites, their framework, themes and routing | [docs/concept-minisites.md](docs/concept-minisites.md) |
| The shared build step: inputs, the normalized model, every output file and its size, search, the calendar file, the audio policy, **the contract mini-sites consume** | [docs/data-layer.md](docs/data-layer.md) |
| Workers setup and limits, `wrangler.jsonc` per site, proposed hostnames, the Web Awesome decision and each site's token overrides, CI, **the owner's open decisions** | [docs/stack.md](docs/stack.md) |
| Work packages for parallel agents: file ownership, acceptance checks, order | [docs/build-plan.md](docs/build-plan.md) |
| One spec per mini-site (31): audience, data selection with counts, pages, theme tokens | `docs/minisites/<slug>.md` |
| Which speakers get a mini-site: every speaker over 300 counted hours (250 until 2026-12-21), with the verdict, the site and the reason | [docs/minisites/speaker-review.md](docs/minisites/speaker-review.md) |
| chasidut.net as a default mini-site source: growth per site, which sites took it, which are pinned and need a replan or a field | [docs/minisites/chasidut-default.md](docs/minisites/chasidut-default.md) |
| The @chassidus YouTube channel as a default mini-site source (2026-12-21): growth per site, which sites took it, which are pinned and why, the data gaps it exposed | [docs/minisites/ytchassidus-default.md](docs/minisites/ytchassidus-default.md) |
| R' Yoel Kahn's chazaras as a default mini-site source (2026-12-23): what each site gained, their own category (owner decision 20) and the Chazara section of reb-yoel | [docs/minisites/yoelchazara-default.md](docs/minisites/yoelchazara-default.md) |
| The six copied Google Drives as default mini-site sources (2026-12-25): what each site gained and what changed on reb-zushe, gopin and hemshechim | [docs/minisites/drives-default.md](docs/minisites/drives-default.md) |
| Work packages for the mini-site team (MF0–MF3 and one per site) | [docs/minisites/build-plan.md](docs/minisites/build-plan.md) |
| The data that the phone app downloads, made from the same build | [packages/app-data/README.md](packages/app-data/README.md) |
| How to reproduce the measured numbers | [docs/data-layer.md#measurements](docs/data-layer.md#measurements) |
| How to deploy: sign-in, deploy order, DNS and Custom Domains for the nested hosts, smoke test, rollback | [docs/deploy.md](docs/deploy.md) |
| Every "draft, for owner review" item across the sites, and what to settle before going public | [docs/owner-review.md](docs/owner-review.md) |
| The final checks: build times, cross-site links, file counts per Worker, `/today` redirects, audio-policy modes, contact sheet, the mini-site specs' [G]s | [docs/checks.md](docs/checks.md) |
| What the integration pass fixed and what is still open | [docs/integration-todo.md](docs/integration-todo.md) |
| Our sites against the otzer and HM sites: a class, a chapter, a speaker, a maamar, a day; what we do better and the gaps | [docs/source-comparison.md](docs/source-comparison.md) |
| Site code that still reads meaning out of titles, labels or date strings, and the field that would replace each | [docs/text-parsing-audit.md](docs/text-parsing-audit.md) |

## Quick facts

- **[V]** 36,933 recordings on the sites: 35,149 from `../unified/`, 868 teacher-archive files in R2 (669 gurari, 199 baras) and 916 from zichronos.app (pipeline d1-11, `z-<site id>`: Rabbi Seligson's stories, speaker 98; 405 are pieces of a full recording and 19 copies, so 493 count in headline totals). Headline: 33,051 recordings, 17,589.6 h ([data-layer.md](docs/data-layer.md#zichronos)).
- **[V]** Only those 868 are on storage the owner controls. HM (26,178), otzer (8,971) and zichronos (916: anchor.fm, audio.zichronos.app) audio can only be hotlinked; playback is a per-source switch in `config/audio-policy.json` (owner decision 6: `play` everywhere, with a source link).
- **[V]** The whole catalog as one columnar index is 3.3 MB, 471 KB gzip, so search and faceting run in the browser with no server.
- **[V]** Files per Worker (2026-12-14, `check:deploy`; the archive 2026-12-24, with its language scopes): the static archive 90,370 of the 100,000 the Paid limit allows (86,448 before the scopes), over the Workers Free limit (20,000 files) and inside the Paid limit (100,000); the collection 11,759 (inside both limits, and under the build's own 15,000 guard), explore 160, home 56 ([docs/checks.md](docs/checks.md#file-counts-per-worker)).
- **[V]** 37 mini-sites in the collection: 16 topic collections and 21 teachers (every speaker over 300 counted hours has a site or is covered by one, [docs/minisites/speaker-review.md](docs/minisites/speaker-review.md)); 10,688 HTML pages, 11,760 files in `dist/mini`.
- Four Workers, each host a Custom Domain from `config/site.json`: `shiurim-archive` (static, no script), `shiurim-explore` (single-page app, a small script for the previews of public answers), `shiurim-home` (landing, no script), `shiurim-collections` (mini-site collection, a small script for `/today` redirects and 404s).
- All four use Web Awesome 3.16.0 (free tier, npm, self-hosted) with a different token set each; the archive loads only its CSS.

## Layout

```
sites/
  README.md  index.json  docs/
  package.json            npm workspaces (below); package-lock.json is the only lockfile
  tsconfig.json           project references; `npx tsc -b` checks every package
  tsconfig.base.json      strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes
  vitest.config.ts        one test run over every package
  config/audio-policy.json   per-source playback switch (owner decision: `play` everywhere)
  config/site.json           hostnames, Worker names, site names, interface-language rule
  packages/data/          @tlt/data: src/types.ts (the frozen contract), fixtures/, the pipeline (D1)
  packages/data-client/   @tlt/data-client (D2)
  packages/ui/            @tlt/ui (U1)
  apps/archive/ apps/explore/ apps/home/   @tlt/archive, @tlt/explore, @tlt/home
  minisites/              @tlt/minisites (minisites/test/: the MF3 collection checks)
  test/                   I1 checks: cross-site links, deploy config, audio-policy modes
  dist/                   generated, gitignored: data/v1/ and the four sites
```

This is a tooling project like [drive-sync/](../drive-sync/README.md): it has no `data/` and no `raw/`, because it captures nothing and commits no data. Its code is an npm workspace, so it uses `packages/` and `apps/` where the Python projects use `scripts/`.

## npm scripts (run in `sites/`)

| Script | Does |
|---|---|
| `npm ci` | install exactly the lockfile |
| `npm run typecheck` (`npx tsc -b`) | type-check every package |
| `npm run build:data` | build `dist/data/v1/` from the real data (D1); `-- --fixture` copies `packages/data/fixtures/v1/` there instead |
| `npm run verify` | check `dist/data/v1/` (D1) |
| `npm run build:archive`, `build:explore`, `build:mini`, `build:home` | build one site into `dist/<site>/` (`build:archive` and `build:home` read `dist/mini/sites.json`: build the collection first) |
| `npm run build` | all of the above in order |
| `npm test` | Vitest over every package |
| `npm run check:links` | every link between the four sites (and between mini-sites, and every `outbound.json`) resolved against the built `dist/` folders and the hosts in `config/site.json` (`test/cross-site.ts`) |
| `npm run check:pages` | no list on any built archive or collection page runs past 2 pages, and no "and N more" without a link (`test/pagination.ts`; AGENTS.md "Pagination and counts") |
| `npm run check:sources` | every page that says where the recordings come from names each public source it shows: the landing page, the archive's about and sources pages, the collection index, and each mini-site's `about.*.md` (`test/sources.ts`; [INGESTING.md](../INGESTING.md) "Every place that names the sources") |
| `npm run outbound:mini` | rewrite every `minisites/sites/<slug>/test/outbound.json` (the links leaving each mini-site) from the built `dist/mini/`; `-- --check` exits 1 when one is stale (`minisites/test/outbound.ts`) |
| `npm run check:mini` | MF3: file counts of the four Workers, every `/today` redirect through `wrangler dev` (local), the contact sheet of the home pages (31) (`minisites/test/collection.ts`; `-- --no-shots` skips the browser) |
| `npm run check:deploy` | each Wrangler config's Worker name, Custom Domain host and `dist/` folder against `config/site.json`, file limits (`test/deploy-config.ts`) |
| `npm run deploy:changed -- --site <site>` | in the deploy jobs: do the built files differ from what is live? (`test/deploy-changed.ts`; `docs/deploy.md#changed`) |
| `npm run check:audio` | a full build and scan under each audio-policy mode (`link`, `hide`, then `play`); about 3 minutes (`test/audio-modes.ts`) |

## Build and preview locally

```sh
cd sites
npm ci                 # once
npm run build          # dist/data/v1, dist/mini, dist/archive, dist/explore, dist/home
npm test && npm run check:links && npm run check:pages && npm run check:sources && npm run check:deploy

# Each Worker as Cloudflare serves it (local only; nothing is deployed). One at a time, or give
# each its own --port and --inspector-port to run them side by side.
(cd apps/archive && npx wrangler dev --port 8801)   # http://localhost:8801/r/5411
(cd apps/explore && npx wrangler dev --port 8802)   # the single-page app, any path
(cd minisites    && npx wrangler dev --port 8799)   # /tanya/, /today?date=2027-02-22
(cd apps/home    && npx wrangler dev --port 8803)
```

Links between the sites use the real hosts (`archive.shiurim.torahlearningtools.com` …), so locally they leave `localhost`; `npm run check:links` is the check for them. `npm run build:data -- --fixture` swaps in the 58-row fixture for fast work on one site; `npm run build:mini -- --site <slug>` builds one mini-site.

Each root script calls the package's own `build` / `verify` script, so a package changes its entry point without touching the root `package.json`.

## The fixture

`packages/data/fixtures/v1/` is every file of `dist/data/v1/` for 58 real recordings (52 unified rows chosen by rid, two gurari files, one baras file), built from the committed data with the 2026-12-10 owner policy (`play` everywhere). It covers Hebrew, Yiddish and English titles; rows with no speaker and no facets; a 12-part otzer class (uid 1003412, class order differs from ordinal order); HM classes; ten unified series and three teacher folders; tier-A clusters of kinds `cross_site`, `hm_same_url` and `gurari_crosswalk` (HM 5036 plays its gurari R2 copy, HM as `alts`); a dead HM file with `play: null` and a source link; every facet type; Tanya chapter 27. The luach runs 2026-12-01 to 2027-08-01 (Chanukah, Adar I and II, a double parsha, weeks where Israel and the diaspora differ); to stay under the repo's size rule, daily-learning `sids` are filled only for December 2026 (labels are on every day). Subjects are the referenced ones with their ancestors and every luach sid; counts and hours in `speakers.json`, `subjects.json`, `series.json` and `manifest.json` are computed over the fixture rows, not copied from the real data. `fixtures/mini/` holds three registries (`sites.json` with four featured cards and both rotate entries, `sites.two-featured.json`, `sites.none-featured.json`). `packages/data/test/fixture.test.ts` compiles every file against `types.ts` and checks references, hashes and columns.

<a id="dependencies"></a>
## Dependencies

Installed once in phase 0, exact versions, one lockfile. Later packages do not add dependencies; if one is missing, report it to the lead.

| Package | Where | Why |
|---|---|---|
| `typescript` 6.0.3 | root (dev) | the compiler; 6.x because `svelte-check` does not support TypeScript 7 |
| `tsx` 4.23.15 | root (dev) | runs the pipeline and build scripts as TypeScript (data-layer.md) |
| `vitest` 5.1.2 | root (dev) | unit tests in every package |
| `@types/node` 22.20.8 | root (dev) | Node 22 types for build scripts |
| `@playwright/test` 1.65.2 | root (dev) | browser tests: player, audio across navigation (A3), demo pages and contrast (U1), screenshots (mini-sites), cross-site checks (I1) |
| `@hebcal/core` 6.17.1 | packages/data | Hebrew dates and parshiyos for `calendar/luach.json` |
| `@hebcal/learning` 6.13.2 | packages/data | daily cycles in the luach: Rambam `rambam1` and `rambam3`, and **Tanya Yomi** (`tanyaYomi`, the Chabad yearly cycle from 19 Kislev). It has **no Hayom Yom** cycle (Hayom Yom is read by the Hebrew date itself) and also offers Sefer HaMitzvos (`seferHaMitzvot`), not used yet |
| `@awesome.me/webawesome` 3.16.0 | packages/ui, apps/explore, minisites | the design system (stack.md#web-awesome), pinned |
| `@fontsource-variable/frank-ruhl-libre`, `@fontsource-variable/rubik` 5.3.1 | packages/ui | self-hosted WOFF2 subsets (Hebrew, Latin) of the main sites' fonts |
| `happy-dom` 21.0.4 | packages/ui, apps/explore, minisites (dev) | DOM environment for unit tests |
| `esbuild` 0.28.2 | packages/ui, apps/archive, minisites (dev) | bundles the player, the archive's client scripts and on-demand Web Awesome components, the mini-site framework |
| `html-validate` 11.28.0 | apps/archive (dev) | the sampled HTML validation of A1 |
| `wrangler` 4.173.0 | apps/archive, apps/explore, apps/home, minisites (dev) | `wrangler dev`, deploys and the config schema |
| `@cloudflare/workers-types` 5.20261208.1 | apps/archive, minisites (dev) | types for the mini-site Worker script (and the archive's optional Free-plan worker) |
| `svelte` 5.60.2, `vite` 8.4.2, `@sveltejs/vite-plugin-svelte` 7.3.3, `svelte-check` 4.7.9 | apps/explore (dev) | the explorer's framework, bundler and type checker (concept-interactive.md) |
| `d3-scale` 4.0.3, `d3-shape` 3.2.1, `d3-hierarchy` 3.1.3 (+ `@types/*`) | apps/explore | the only chart helpers the design allows |
| `lighthouse` 13.8.0 | apps/home (dev) | H1's performance and accessibility score check |
| `marked` 18.4.1 | minisites | Markdown for the `prose` module and `content/*.md` |
| `culori` 4.0.2 (+ `@types/culori`) | minisites (dev) | OKLCH maths for `build/brand-scale.mjs` and contrast checks |
| 21 `@fontsource` / `@fontsource-variable` font packages 5.3.x | minisites | the mini-sites' Hebrew font families (concept-minisites.md theme table), self-hosted |

No search, schema-validation or HTML-templating library: search is a linear scan in `@tlt/data-client`, runtime checks are hand-written, and pages are template strings with an escaping helper (data-layer.md, build-plan.md).

## Contract decisions made in phase 0

Where the docs were open or disagreed, `types.ts` settles it:

- **Teacher catalog columns.** concept-minisites.md asked whether the mini-site build may read `../gurari/data`; data-layer.md says it reads `dist/data/v1/` only. Detail rows carry a `teacher` object (collection, track, part_ref, recorded_date, warnings …) so it never has to.
- **Units.** `units.json`, the index `u` column and detail `units` list only classes of two or more recordings, so every reference resolves.
- **Pieces and series** list members as ordinals (`r`), as data-layer.md's table says; its contract section's "recording ids" is read as the same.
- **Ids.** Series ids are strings (`"614"`, `g-<k>`), like recording ids. A gurari file crosswalked to an HM row with no cluster forms a cluster of kind `gurari_crosswalk` with the HM rid as id.
- **Daily learning** (owner decision 5): `calendar/luach.json` days carry `learning.rambam1`, `rambam3` and `tanya`, each a label pair and the section sids it covers.
- **Interface language** (owner decision 9): `config/site.json` `ui` (default `en`, `?lang=`, cookie `tlt_lang` on `.shiurim.torahlearningtools.com`); registry entries carry `ui_langs`.
- **Hostnames and Worker names** (owner, final): hosts `shiurim.` (home), `archive.shiurim.`, `explore.shiurim.`, `collections.shiurim.` (mini-sites) on torahlearningtools.com, no dashes in host names; Workers `shiurim-home`, `shiurim-archive`, `shiurim-explore`, `shiurim-collections`; `chassidus.` stays the R2 audio host. They live only in `config/site.json`; stack.md's `tlt-*` names and hosts are superseded. The project's display name is "Chassidus Shiurim Archive" / "ארכיון שיעורי חסידות" (torahlearningtools.com is an umbrella for unrelated projects).
- **Real data shapes**: `section_scope` of a series is a list of sids; `cal_role` `both` exists in the type but no row has it today; the otzer term ids on a row are litwork and topic terms (subject terms are not in `terms.json`).

## Conventions

- **[V]** marks a fact measured on the committed data or read from the vendor's documentation on 2026-12-10, **[E]** an estimate or judgement, **[G]** a guess that still needs checking.
- Paths in these docs are relative to `sites/` unless they start with `../`.
- "HM" is chassidus.com (Heichal Menachem); "otzer" is otzerhachassidus.com.
- Generated output is never committed. Docs cite `data/` folders of the source projects, not generated files.
