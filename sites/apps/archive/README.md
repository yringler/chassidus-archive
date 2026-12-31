# @tlt/archive: the static archive generator

Builds `dist/archive/` (Worker `shiurim-archive`, host `archive.shiurim.torahlearningtools.com` from `config/site.json`) from `dist/data/v1/`: one prerendered HTML file per page, readable with JavaScript off. Design: [../../docs/concept-static.md](../../docs/concept-static.md); owner decisions: [../../docs/owner-decisions.md](../../docs/owner-decisions.md); work packages A1 (generator core, recording, class, home, about, 404), A2 (entity and list pages), A3 (client scripts): [../../docs/build-plan.md](../../docs/build-plan.md).

## Commands (run in `sites/`)

| Command | Does |
|---|---|
| `npm run build:data -- --fixture` | put the fixture in `dist/data/v1/` (or `npm run build:data` for the real data) |
| `npm run build:archive` | build `dist/archive/` from `dist/data/v1/` |
| `npm run build:archive -- --validate 500` | the same, then run `html-validate` over 500 sampled pages (fails on any error) |
| `npm run build:archive -- --only recording,unit` | render only those page modules (file names without `.ts`); for quick iteration |
| `npm run build:archive -- --data <dir> --out <dir>` | other input / output folders |
| `npm run check -w @tlt/archive` | A1's acceptance checks over `dist/archive/` (page counts, R2 `<audio>`, no empty blocks, `rel=canonical`); `-- --data <dir> --out <dir>` for other folders |
| `npx wrangler dev` (in `apps/archive/`) | serve `dist/archive/` as the Worker would |

The build prints a timing line per stage and the page count per module.

## Layout

```
src/build/       A1: driver, model, ctx, layout, router, sitemap, _headers, assets, validator
  contract.ts      the page-module contract and the Model / Ctx types (below)
  build.ts         the driver (entry of `npm run build`)
  model.ts         loads dist/data/v1 into a Model
  ctx.ts           the Ctx implementation (escaping, links, chips, recording rows, layout)
  html.ts          esc(), the escaping helper (no other templating)
  strings.ts       the chrome strings, English and Hebrew
  ui.ts            where the build calls @tlt/ui (CSS layer, fonts, icons, <tlt-player>, language snippet and switch)
  site-files.ts    sitemap.xml + sitemap-<n>.xml, robots.txt, _headers
  app-links.ts     .well-known/: recording pages open in the phone app, where it is installed
  validate.ts      the sampled html-validate run
  check.ts         the acceptance checks
  page.css         the archive's page layout (header, crumbs, chips, rows), appended to @tlt/ui's archive.css
src/pages/       one file per page type. A1: recording.ts, unit.ts, home.ts, about.ts, notfound.ts. A2: the rest
src/client/      A3: browser scripts. The driver calls A3's `buildClient()` (src/client/build.ts) into /assets/js/; its `boot.js` is loaded on every page and loads the rest on demand from markup hooks (below)
wrangler.jsonc   the Worker: assets only, Custom Domain from config/site.json
```

## The page-module contract

A page module is a file in `src/pages/` that default-exports `{ routes(model), render(route, model, ctx) }` (`PageModule` in [src/build/contract.ts](src/build/contract.ts), which is the authority; this section summarizes it). The driver lists the folder, so **adding a page type never edits a shared file**.

```ts
import { definePage } from '../build/contract';
import type { Subject } from '@tlt/data/types';

export default definePage<Subject>({
  routes: (model) => model.facetSubjects('genre').map((i) => ({ path: model.subjects[i]!.path, data: model.subjects[i]! })),
  render: (route, model, ctx) => {
    const s = route.data;
    const rows = model.bySubject(s.i).filter((o) => model.index.c[o] === null);
    return ctx.layout({
      title: s.label_en ?? s.label_he ?? s.sid,
      path: route.path,
      crumbs: ctx.crumbs(s),
      main: `<h1>${ctx.name(s.label_he, s.label_en)}</h1><ol class="recs">${rows.map((o) => ctx.recordingRow(o)).join('')}</ol>`,
      explore: '/browse',
    });
  },
});
```

- **`routes(model)`** returns `Route[]` (any iterable): `{ path, data, sitemap? }`. `path` is the URL: lower-case ASCII matching `ROUTE_PATH` (`/`, `/r/5411`, `/speakers/8-reb-yoel-kahn/seforim/w/tanya/page/2`), no trailing slash, no query. `/` is written to `index.html`, every other path to `<path>.html`. Duplicate paths across modules fail the build. Use the `path` fields the data already carries (`Speaker.path`, `Subject.path`, `Series.path`, `Unit.path`); recordings are `/r/<id>`.
- **`render(route, model, ctx)`** returns the whole document, normally `ctx.layout({...})`. It must be a pure function of its arguments (the optional Free-plan worker F1 would call it at request time).
- Pages are template strings. **Every string from the data goes through `ctx.esc`, `ctx.text`, `ctx.name`, `ctx.pick` or `ctx.label`**; never interpolate a data string raw, never build a URL from data except `play`/`link` URLs (done for you in the recording page) and the `path` fields.
- Chrome strings are written in both languages with `ctx.ui('Speakers', 'דוברים')` (owner decision 9: one URL per page, `html[data-ui]` picks the set). `strings.ts` holds the shared ones (`S.speakers`, …); add page-specific ones inline with `ctx.ui`.

### `model` (`Model`)

Every file of `dist/data/v1/` the pages need, loaded once: `manifest`, `site` (config/site.json), `policy` (config/audio-policy.json), `index` (columnar), `rows` (every detail row, by ordinal), `speakers`, `subjects` (by index), `series`, `pieces`, `clusters`, `units`, `hmCategories`, `otzerTerms`, `luach`, `calendarCounts`. Lookups: `recording(id | ordinal)`, `speaker(id)`, `subject(sid | index)`, `seriesById(id)`, `unit(uid)`, `piece(sid)`, `cluster(id)`, `hmCategory(id)`, `otzerTerm(id)`; trees: `children(i | null)` (sorted by `ord`), `ancestors(i)` (root first, self last), `hmChildren(id | null)`, `otzerChildren(id | null)`; lists: `bySubject(i)`, `bySpeaker(id | null)`, `bySeries(id)` (ordinals, copies included: filter `model.index.c[o] === null` for canonical rows), `facetSubjects(facet)` (subjects of a facet with at least one recording). Treat it as read-only.

### `ctx` (`Ctx`)

| Helper | Gives |
|---|---|
| `esc(s)` | escaped text for content and quoted attributes |
| `ui(en, he)` | a chrome string in both languages |
| `text(s, lang?)` | untrusted text wrapped in `<bdi>` with `lang`/`dir` (Hebrew script → `rtl`; `lang` overrides, e.g. `yi`) |
| `name(he, en)` | both names, the interface language's first (`Reb Yoel Kahn · ר' יואל כהן`) |
| `pick(he, en)` | one label following the interface language (falls back to the one that exists) |
| `href(e)`, `label(e)`, `link(e, html?)` | path, label HTML and `<a>` for a recording, speaker, subject, series, unit, piece, HM category or otzer term (`null` / plain label when the entity has no page) |
| `crumbs(subject)` | breadcrumbs for a subject page: the facet's index (`Seforim`, `Parsha`, `Calendar`, `Years`, `Topics`, `People`) then the parent chain |
| `chips(row | sids, opts?)` | facet chips (`<ul class="chips">`, or a `<dl class="facets">` with `grouped`); `''` when there are none |
| `recordingRow(o | row, opts?)` | one `<li class="rec">`: title link, part, speaker, duration, copies. Wrap in `<ol class="recs">` |
| `seriesTitle(series)` | readable series title (HM: last two path segments; otzer: work — speaker (language)) |
| `duration(s)`, `count(n)`, `hours(h)` | `1:02:03`, `1,234`, `12.5 h` |
| `asset(name)` | URL of a built asset: `archive.css`, `player.js`, `favicon.svg`, and A3's `boot.js`, `search.worker.js` |
| `abs(path)`, `explore(path)` | absolute URLs on the archive and the explore site (hosts from config/site.json) |
| `layout(spec)` | the whole document: `<head>` (language snippet, stylesheet, canonical, JSON-LD), header with nav, search box and language switch, breadcrumbs (+ BreadcrumbList JSON-LD), `<main>`, footer |

`layout` takes `{ title, path, main, crumbs?, canonical?, description?, jsonLd?, scripts?, explore?, noindex?, bodyClass? }` (`PageSpec`). Home is prepended to `crumbs` automatically. `scripts` names extra module scripts (`'player.js'` on any page with a `<tlt-player>`); a name ending in `?` is skipped when the asset does not exist.

**Markup hooks for A3's `boot.js`** (it loads the feature scripts only when the page has them): a list of `recordingRow`s inside an element with `data-filter` gets the filter (rows already carry `data-sp`, `data-l`, `data-d`); `table[data-sort]` gets sorting; `[data-search-page]` on the /search page; the header form carries `data-search-box`; the home page has `[data-today]` + `#today-sids`. Every page's footer has the "AI notes" setting, which `client/ai.ts` makes work (`docs/ai-notes-ux.md`): mark what "Off" hides with `data-ai-part` and what stands in its place with `data-ai-off`; study aids come from `aidRows` (`pages/a2/aids.ts`, fed by `aids.json`). The breadcrumbs (`#crumbs`) and the footer's explore link (`#explore-link`) carry `data-swap` so nav.js replaces them on an in-place page change; a page without breadcrumbs still has an empty hidden `#crumbs`.

### Links between page types (who owns which path)

| Path | Owner | `ctx.href` gives it for |
|---|---|---|
| `/`, `/about`, `/about/data`, `/about/credits`, `/404` | A1 | — |
| `/r/<id>` | A1 `recording.ts` | a recording |
| `/c/<uid>` | A1 `unit.ts` | a unit (`Unit.path`); an HM category that is a unit |
| `Speaker.path`, `/speakers` | A2 | a speaker |
| `Subject.path`, `/seforim`, `/parsha`, `/calendar`, `/years`, `/topics`, `/people`, `/genres/<slug>` | A2 | a subject, a piece (its subject) |
| `/languages/<l>`, `/languages/<l><path>` | A2 `languages.ts` | a language, and what is in it under a speaker and subjects ([language scopes](../../docs/concept-static.md#language-scopes)); about 3,900 files |
| `Series.path` (`/series/<id>`, `/teachers/<name>/<k>`), `/series`, `/teachers/<name>` | A2 | a series or teacher folder |
| `/sources/hm/<id>` (categories with children), `/sources/otzer/<id>` | A2 | an HM category with children; any otzer term |
| `/search` | A2 (shell) + A3 (script) | — |

## What the build writes

`dist/archive/`: the pages, `data/v1/` (a copy of `dist/data/v1/`, served with `Access-Control-Allow-Origin: *`), `assets/` (content-hashed CSS, JS, fonts, icons), `sitemap.xml` (an index) with `sitemap-<n>.xml` files of at most 45,000 URLs, `robots.txt`, `_headers` (cache rules, CSP with the language snippet's hash and the media hosts found in the data's `play`/`alts` URLs).

The whole `dist/archive/` was 90,370 files on 2026-12-24 (`npm run check:deploy`; the Workers Paid limit is 100,000, [../../docs/checks.md](../../docs/checks.md#file-counts-per-worker)).

## Other packages used

- **@tlt/ui** (U1, finished) only through `src/build/ui.ts`: `siteCss('archive', { fontBase })` with `page.css` appended, `fontFiles()` (copied to `/assets/fonts-<hash>/`), `bundlePlayer()` (`/assets/js/player.<hash>.js`), `iconSvg()`, `langSnippet()` + `cspHash()` (inline in `<head>`, hash in the CSP), `langSwitchHtml()`, `SITE_STYLES.archive.html` (the `<html>` classes). Pages write `<tlt-player data-track='…'><audio controls preload="none" src="…"></audio></tlt-player>` as the U1 README documents.
- **@tlt/data-client** (D2): `playback()` decides the player's sources (`play`, then `alts`, filtered by `manifest.audio`).
- **A3's client build** (`src/client/build.ts` `buildClient({ outdir, publicPath })`): called when the file exists.

## Measured (2026-12-10)

Real data (36,017 recordings, 5,949 units): 41,971 pages in **19 s** (render and write 9.5 s, a 500-page `html-validate` sample 8 s, 0 errors). HTML 442 MB; a recording page averages **10.4 KB** (was 16.0 KB, 683 MB): head 1.8 KB (of it JSON-LD 1.0 KB), header and breadcrumbs 2.1 KB, footer 0.75 KB, the class window 1.6 KB, player 1.1 KB, facets 1.0 KB. Size cuts: chrome strings as `<t-e>`/`<t-h>` without per-string `lang`; `pick` without `<bdi>` attributes; names as `<span class="nm"><bdi>…</bdi><bdi lang="he">…</bdi></span>` with the separator in CSS; the language snippet as a cached `lang.js`; `data-track` in single quotes with defaults left out; text search button instead of an inline SVG; row attributes only when set; part numbers from `<ol>`; class window 9 parts, 5 "more on this piece" rows, source paths to their last four levels; duplicate HM classes (same members) shown once.

## Not done (A1)

- No critical-CSS inlining: the stylesheet is one linked, immutable file (11.5 KB gzip).
- Recording pages are about 10 KB, not the 6 KB concept-static.md estimated. The rest is the bilingual chrome (about 2.8 KB of `<t-e>`/`<t-h>` strings) and the JSON-LD (1 KB); moving the Hebrew chrome out of the page would need a script to put it back, and no-flash Hebrew depends on it being inline.
- Per-row play buttons on class pages need A3 (rows are links; "Play all" chains the parts in `<tlt-player>`).
- The Free-plan worker (F1) is not built (Workers Paid, owner decision 8).
