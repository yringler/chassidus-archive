# @tlt/explore: the interactive explorer

Svelte 5 + Vite single-page app, Worker `shiurim-explore` on the explore host of `config/site.json`. Design: [../../docs/concept-interactive.md](../../docs/concept-interactive.md); plan: [../../docs/build-plan.md](../../docs/build-plan.md) (X1–X5); identity: [../../docs/stack.md](../../docs/stack.md#identities); owner decisions: [../../docs/owner-decisions.md](../../docs/owner-decisions.md).

**Ownership.** X1 owns everything here except `src/views/*/`. Each view folder belongs to its package: `today/` X2, `browse/` X3, `seforim/` + `voices/` X4, `speaker/` + `timeline/` X5. X1 wrote a stub in each (an `index.ts` and a `View.svelte`) to replace freely. A view that needs a new path or a store change asks X1 (or adds a row to `src/routes.ts` in the same style).

## Commands (from `sites/`)

| Command | Does |
|---|---|
| `npm run build:data` (or `-- --fixture`) | the data the app reads, `dist/data/v1/` |
| `npm run build:explore` | `dist/explore/`: app, `/sw.js`, `/data/v1/` (without `slices/`, `sources/`), `_headers`, `robots.txt`; writes `apps/explore/wrangler.jsonc` from `config/site.json` (gitignored) and `dist/explore.sizes.json`; **fails when over budget** |
| `npm run dev -w @tlt/explore` | Vite dev server, data from `dist/data/v1/` |
| `npm run check -w @tlt/explore` | `svelte-check` (`npx tsc -b` covers the `.ts` files) |
| `npm run serve -w @tlt/explore` | `wrangler dev` over `dist/explore/` with the real SPA fallback, port 8788 |
| `npm run test:e2e -w @tlt/explore` | Playwright against `wrangler dev` (builds first if `dist/explore/` is missing) |
| `npx vitest run --project @tlt/explore` | unit tests (`test/unit/`) |

## Layout

```
index.html               the shell page: html classes of the explore identity, <!--tlt:lang--> and <!--tlt:css--> filled by the build
scripts/vite.ts          Vite config + the `tlt` plugin (site config, @tlt/ui CSS/fonts/icons under /assets/ui/<hash>/, the language snippet, dev data)
scripts/build.ts         the build steps above and the size report
src/main.ts              mounts the shell, starts the data store, the engine and the player restore, registers /sw.js
src/App.svelte           header, view outlet (title, canonical link), player bar, queue drawer, link interception
src/routes.ts            THE ROUTER TABLE and the view loaders (one chunk per view)
src/sw.ts                the service worker
src/shell/               player bar, the AI notes line on it (PlayerNotes) and their setting, queue drawer and list, the /queue page, nav labels
src/lib/                 the store API below (import it from `src/lib/index.ts`)
src/views/<name>/        one folder per view (X2–X5)
test/unit/  test/e2e/    Vitest; Playwright
```

## The view contract

`src/views/<name>/index.ts` default-exports a Svelte component taking `{ route }` and may export `title` and `canonical` (`src/lib/view.ts`):

```ts
import type { CanonicalFn, TitleFn } from '../../lib/view';
import View from './View.svelte';
export default View;
export const title: TitleFn = (r) => ({ en: 'Speakers', he: 'מגידי שיעור' });
export const canonical: CanonicalFn = (r) => (r.params['id'] ? `/speakers/${r.params['id']}` : '/speakers');
```

The shell loads the module when a route of the view matches (`import()`, so each view is its own chunk, budget 30 KB gzip for the heaviest route: the view's static closure plus its largest lazy sub-chunk; the build also reports the view with every lazy chunk and its CSS, and holds the shell CSS to 20 KB), mounts the component, sets `document.title` (`<title> · Explore`) and points `<link rel="canonical">` at the archive URL of `canonical(route)` (an archive path, as in the data's `path` fields). When only the query changes, the component stays mounted and `route` changes: derive from it (`$derived(readBrowse(route.query, …))`), do not copy it into state once.

The shell publishes two heights on `:root` for views that pin or float controls: `--xp-head-h` (the sticky header: one row of 55 px on phones and tablets, with the links in the menu sheet; 86 px on desktop) and `--xp-player-h` (the fixed player bar, `0px` while it is hidden). Browse's dock sits under the first and its floating button above the second.

### Routes (`src/routes.ts`)

| Pattern | View | Params |
|---|---|---|
| `/`, `/today`, `/day/:day` | today | `day` = `MM-DD` of a `cal:` sid |
| `/browse` | browse | the query string (below) |
| `/seforim`, `/seforim/*path` | seforim | `path` = a work slug path, `tanya/likkutei_amarim` |
| `/voices/*slug` | voices | a section or piece slug |
| `/speakers`, `/speakers/:id` | speaker | `id` = speaker id |
| `/timeline`, `/timeline/:year` | timeline | Hebrew year |
| `/stories`, `/stories/:kind`, `/stories/:kind/:key` | stories | `kind` = `dates`, `occasions`, `months`, `years`, `topics` (Rabbi Seligson's index, `ZichronosSubject.kind`); `key` = `ZichronosSubject.key` |
| `/search` | search | the query string: `q`, `kind`, `sp`, `language`, `se` |
| `/ask` | ask | `q` fills in the question; nothing is sent until the button is pressed |
| `/a/:slug` | shared | a public answer ([../../docs/transcript-features.md](../../docs/transcript-features.md#shared)). With `/p/`, the only path that runs a Worker script, `src/shared-worker.ts`, which writes the question into the page's head for link previews |
| `/p/:slug` | playlist | a public playlist of parts of classes ([../../docs/transcript-features.md](../../docs/transcript-features.md#playlists)); its head is written the same way |
| `/queue` | queue (shell) | |

Any other path shows the shell's "not found". Every path returns the shell on a hard reload (wrangler `not_found_handling: "single-page-application"`); `SAMPLE_URLS` in `routes.ts` is reloaded by the e2e test, so add one when you add a route.

## The store API (`src/lib/index.ts`)

All state is Svelte 5 runes in `.svelte.ts` modules: read the fields in a template, `$derived` or `$effect` and they update.

### `data`: the files of `dist/data/v1/` (`data.svelte.ts`)

Loaded through `@tlt/data-client` (manifest first, `?b=<build>` on every other file, each file fetched once). `main.ts` calls `data.start()`: manifest, `calendar/luach.json`, `calendar/counts.json` first (the Today view can draw), then `recordings/index.json` and `speakers.json`, then `subjects.json`, `series.json`, `units.json`, all in the background. Anything else on demand.

| Member | |
|---|---|
| `manifest`, `luach`, `counts`, `index`, `speakers`, `subjects`, `series`, `units`, `pieces`, `clusters`, `entities` | the parsed files (`types.ts` shapes), `null` until loaded. Never mutate them |
| `await data.load('pieces', 'clusters')` | load files (shared, once); rejects on failure |
| `status.<name>` | `idle` / `loading` / `ready` / `error`; `error` holds the last message (the shell shows a banner) |
| `row(o)` | one index row as an object `{o, id, title, sp, d, l, src, f, se, p, c, u, pl}`, or null; build it only for rows you draw |
| `ordinalOf(id)`, `canonicalOf(o)` | id → ordinal (index), copy → canonical ordinal |
| `speaker(id)`, `subject(i)`, `subjectBySid(sid)`, `childrenOf(i \| null)` (sibling order by `ord`), `seriesOf(id)`, `unit(uid)`, `day('YYYY-MM-DD')` | lookups, `undefined` until their file is in |
| `await data.detail(o)` | the full `RecordingDetail` (fetches its 500-row chunk once) |
| `build` | `manifest.build` |
| `todayIso()` | the user's civil date `YYYY-MM-DD` |

Ordinals are valid only within one build; persist recording **ids**.

### `engine`: search and facets in a Web Worker (`engine.svelte.ts`)

The worker holds its own copy of the index (started after the page has it, so its fetch is a cache hit), the facet bitsets of `@tlt/data-client` (`buildFacets` with each subject under its facet's name), normalized titles and the entity search table.

```ts
const r = await engine.query({
  filter: { work: [subjectIndex], sp: [73], l: ['yi'] }, // AND across groups, OR within one
  text: 'תניא',            // title words, ANDed, through the shared normalizer
  canonical: true,          // default: copies folded away
  sort: 'title',            // 'relevance' (default with text) | 'series' (default; src/lib/series-order.ts) | 'title' | 'duration'
  desc: false, offset: 0, limit: 100,
  counts: ['sp', 'l', 'work'], // or true for every group; each value's count leaves its own group out
});
r.total; r.rows /* ordinals */; r.counts.sp /* [[73, 1200], …] */; r.ms;
await engine.select({ filter });        // every matching ordinal, Uint32Array ascending
await engine.entities('tanya 27', 20);  // EntityHit[] from search/entities.json
engine.status;                          // 'idle' | 'loading' | 'ready' | 'error'
```

Facet groups: every `Facet` (`rebbe`, `work`, `section`, `piece`, `chumash`, `parsha`, `calendar`, `year`, `genre`, `topic`, `tag`, `person`; values are subject indexes), `sp`, `l`, `src`, `se`, `dur` (bucket 0–5 of `DURATION_BUCKETS`), `pl`, `copy` (in a tier-A cluster), `canonical`. Calls made before the worker is ready wait for it.

### `router`: state in the URL (`router.svelte.ts`)

| Member | |
|---|---|
| `router.route` | `{ view, pattern, path, params, query: URLSearchParams, href }`, or null with `router.notFound` |
| `router.navigate(href, { replace?, scroll? })` | in-page navigation (pushState) |
| `router.updateQuery({ key: value \| value[] \| null }, { replace? })` | change query keys; **default `replace: true`** (typing does not flood history); pass `replace: false` for a selection the back button should undo |
| `href(path, patch)`, `applyPatch(q, patch)`, `resolve(path, search)` | pure helpers |

Ordinary `<a href="/speakers/73">` links are handled in-page by the shell (same origin, a known route, no modifier key, no `target`); links to the archive are plain absolute URLs. **Reserved query keys:** `lang` (interface language: `?lang=he` is applied by the head snippet, stored in the `tlt_lang` cookie and then dropped from the URL) and `t` (a start time). The recording-language filter is therefore `language=`.

### Browse URL encoding (`browse.ts`)

Shared because Speaker's "Open in Browse" and the archive's "Explore this" links use it; X3 owns the screen.

```
/browse?work=tanya/likkutei_amarim&section=tanya/likkutei_amarim/27&sp=73&language=yi&q=…&copies=1&sort=title&desc=1
```

A facet's key is its name, its values `Subject.slug` (unique per facet), repeated for an OR; `sp`, `src`, `se`, `dur`, `pl` as in the engine; `language` → group `l`. `readBrowse(query, slugMap(data.subjects))` → `{ filter, text, copies, sort, desc }`; `writeBrowse(state, look)` and `browseHref(state, look)` go back.

### `player` and `queue`: listening (`player.svelte.ts`, `queue.svelte.ts`)

One `<audio>` element for the whole app, driven by `@tlt/ui`'s `PlayerCore` (the archive's player core: positions, speed, Media Session, `alts` fallback). Sources come only from the row's `play` and `alts` through `@tlt/data-client`'s `playback()` (owner decision 6: in-page audio everywhere; a row with no source shows its source link instead).

| Member | |
|---|---|
| `player.playParts({ key, title, parts }, at?)` | parts of recordings (`{ id, s, e, title }`) one after another; the queue waits as it is, and no place or finished mark is saved. `player.parts` is the list that is on, null when anything else plays; `player.span` is what the bar's slider covers |
| `player.play(o, { start? })` | play a row now (it goes into the queue after the current item) |
| `player.enqueue([o…], 'end' \| 'next')` | "Queue" / "Queue all" / "Play next" |
| `player.toggle()`, `next()`, `prev()`, `seek(s)`, `back()`, `forward()`, `setSpeed(r)`, `playAt(i)` | controls |
| `player.state` (`idle` / `loading` / `playing` / `paused` / `ended` / `error`), `time`, `duration`, `speed`, `now` (`{ id, o, title, artist, detail }`), `failLink`, `complete`, `reason` | state for drawing |
| `player.position(id)`, `player.isDone(id)` | saved position (s) and finished mark (95 %); keys `tlt:pos:<id>`, `tlt:done:<id>` shared with the archive's player |
| `queue.items` (`{ id, title, sp, d, o, b }`), `queue.at`, `current`, `upNext`, `hasNext`, `hasPrev`, `recent` | the queue, in `localStorage` `tlt:queue`; `recent` (`tlt:recent`) is the ids most recently played |
| `queue.add / jump / remove / move / clear`, `queue.export()`, `queue.import(json)` | edits (call `player.relink()` after editing the queue directly) and the export file |

**Next** (`next.ts`, `nextAfter(ctx, o)`): the next part of the same class (`units.json` order); else the next recording of the series (`series.json` `r`: `part_no`, then id); else the first recording, by the same speaker, of the next section of the same work (`ord` + 1 under the same parent); else none. At the end of a track the player plays the next queue item, else appends `nextAfter` and plays it (`player.reason` says why), else sets `player.complete` ("The series is complete").

**AI notes** ([../../docs/ai-notes-ux.md](../../docs/ai-notes-ux.md)): `PlayerNotes.svelte` puts the shared `<tlt-notes>` on the bar's top edge, for a class with notes (`transcript`, unless the bar lists its chapters) or one that can be followed in the printed Tanya (the collections' `/tanya/_/data/follow.json`, read only for a class on Tanya; the CSP names that host). The element's code, `notes/v1/index.json` and `follow.json` load with the first class that needs them (`ai.svelte.ts`, `class-aids.ts`). `player.pressed` is the visitor's own press of play, the only thing that may open the notes by itself; `player.heard` is `now` once its detail row is in. `ai.mode` is the setting, in the footer and the phone's menu; search loads nothing from inside classes while it is off.

**Continue** (`continue.ts`, `<ContinueShelf />`): each class or series of a recently played recording that is not finished, with done/total, the next unfinished part and its saved position. A copy counts as finished when its canonical recording is.

After a reload the queue, the current item (paused at its saved position) and the positions come back; browsers do not allow autoplay without a gesture, so Play resumes.

### Interface language and formatting

| | |
|---|---|
| `<T en="Queue" he="תור" />` | a chrome string in both languages; CSS shows one (`html[data-ui]`) |
| `tr('Play', 'נגן')` | one string in the current language, for attributes (reactive on `ui.lang`) |
| `ui.lang`, `ui.dir`, `ui.set('he')`, `ui.toggle()` | the language; `set` stores the cookie (domain from `config/site.json`) without a reload |
| `pick({he, en})`, `labelOf(subject)`, `nameOf(speaker)` | data labels in the current language, falling back to the other |
| `formatDuration(s, ui.lang)`, `formatHours`, `formatCount`, `formatTime` | numbers |
| `SITE`, `archiveUrl(path)`, `recordingPage(id, t?)`, `siteUrl('archive')` | config/site.json and links out; no host is written in the code |

Titles and names are data: render them as text (never `{@html}`), inside `<bdi dir="auto">`.

### Components and Web Awesome

- `<RecordingRow o={o} />`: a recording row with Play, Queue and "Open page" (archive `/r/<id>`); `<ContinueShelf max={6} />`; `<Icon name="play" />` (the shared `@tlt/ui` icons inline).
- Web Awesome (free) components load on demand: `await loadWa('select', 'slider')` (`wa.ts`; add a loader line there for another component). The first call registers the local icon set (no remote request) and the components' Hebrew strings. The shell itself uses none, so the first view pays nothing for them.
- Styles: the explore identity from `@tlt/ui` (`wa-theme-awesome … wa-dark shiurim-explore`; a light scheme via the header switch, `tlt:scheme`). Use `--wa-*` tokens in component `<style>`; chart colours as stack.md says.

## Budgets and checks (measured on the real data, 36,017 recordings)

`npm run build:explore` prints and enforces them; `dist/explore.sizes.json` keeps the numbers. Measured 2026-12-10 (gzip -9) with the view stubs:

| Item | Size | Budget |
|---|---|---|
| First view JS (Svelte runtime, shell, store, player, Today stub) | 38.5 KB | 90 KB |
| of which the shell entry | 34.1 KB | |
| Each view chunk (stubs) | 1.0–4.4 KB | 30 KB |
| Search/facet worker (`@tlt/data-client`) | 3.9 KB | |
| CSS (the @tlt/ui explore layer 16.5 KB + component styles) | 19.0 KB | **20 KB: little headroom; keep view styles small** |
| `recordings/index.json` on the wire | 502 KB | 700 KB alarm |

Timing on the real data (local `wrangler dev`, desktop Chromium): shell drawn at 0.4 s, first Browse results at 1.3 s, a title-filter change 60 ms end to end; with 4× CPU throttling and a slow link, 1.2 s / 2.8 s / 170 ms.

Tests: `test/unit/` (next-part order on fixture cases, Continue, the queue, router, Browse encoding) and `test/e2e/shell.pw.ts` (every route in `SAMPLE_URLS` on a hard reload through wrangler's SPA fallback; the shell usable while the index request is held back; queue, current item and position across a reload; the end of a class part plays the next part in class order; screenshots in `test/e2e/shots/`, gitignored). Audio in the e2e test is a local silent WAV served for the real audio URLs.

## Service worker

`/sw.js`: navigations network-first with the cached shell as fallback (any route works offline); `/assets/*` cache-first; `/data/v1/*?b=<build>` cache-first (the build id makes the URL immutable; older builds are pruned), `manifest.json` network-first. Audio is not cached.

## Not done / notes

- The views are stubs (X2–X5). Today's stub shows the luach day, Continue and the day's recordings; Browse's stub shows the URL encoding and the engine.
- `series_links.json` (progress carried to the linked series on the other site) is not used by Continue; only tier-A copies count across sites.
- The queue drawer is a native `<dialog>`, not `wa-drawer` (no Web Awesome cost on the first view). Drag-to-reorder is buttons (up/down) only.
- On a phone the player bar wraps to three rows; it works but could be compacted.
- `apps/explore/wrangler.jsonc` is generated (gitignored) because the host lives only in `config/site.json`; CI must run the build before `wrangler deploy`.
- The package's `package.json` does not list `@tlt/data`, `@tlt/data-client`, `@tlt/ui` (no `npm install` was allowed); they resolve through the workspace links.
- `npm run serve` uses port 8788, which other packages' dev servers also use; the e2e test uses 8794 (`TLT_EXPLORE_PORT`).

### Notes (2026-12-10)

- Rebbe colours: `src/lib/rebbe-colors.ts`, Web Awesome tokens in the fixed order green-50, indigo-60, red-50, blue-60, orange-50, purple-50, yellow-60 (never cycled; an eighth is gray). Checked with the dataviz validator: adjacent pairs pass for deutan/protan/tritan on the dark and light surfaces; on light, indigo-60, blue-60 and yellow-60 are under 3:1 contrast, so colour is never the only label (legends, table view).
- Headline numbers come from `Subject.total` / `Speaker.total` when present. The Seforim map leaves out `piece:none:` pieces (`PieceKind` category); Timeline lists only maamar and sicha pieces. A map box too thin for its label shows a floating label on hover or focus.
- Long Hebrew titles in English pages truncate on an element with `dir="auto"` and `text-align: match-parent`, so the ellipsis is at the logical end.
- `favicon.svg` / `favicon.ico` come from `static/`.
