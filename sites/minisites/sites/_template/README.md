# Mini-site template

Copy this folder to `minisites/sites/<slug>/`, set `slug` in `site.json` to the folder name and
build it:

```
npm run build:mini -- --site <slug>            # real data in dist/data/v1
npm run build:mini -- --site <slug> --fixture  # the frozen fixture (packages/data/fixtures/v1)
npm run build:mini -- --dev --fixture          # every site plus the module stories at /_dev/
npm run build:mini -- --counts                 # the select-evaluator check counts
```

Output goes to `dist/mini/<slug>/`. The build prints the site's selection count, hours, pages and
CSS size, and fails on a bad `site.json`, a brand key that can't reach 4.5:1, a theme that fails
AA, a remote URL in CSS, or a budget miss (shared JS 120 KB gzip, page CSS 25 KB gzip, 20,000 files).
Never run `npm run build:data -- --fixture`: it overwrites the shared real data.

## Text direction

Every data string (titles, names, labels) goes in its own isolate: `dir="auto"` (or `<bdi>`); chrome uses `ui-en` / `ui-he` spans with `dir`. Cut long text with CSS `text-overflow`, never by slicing and appending "…". `build/test/bidi.test.ts` checks the story pages; site modules should follow the same rule.

## Files

| file | what |
|---|---|
| `site.json` | the whole site: identity, theme, selection, routes (below) |
| `theme.css` | site tokens and touches; unlayered, so it beats Web Awesome's layered CSS. Use `--wa-*` and `--ms-*` tokens, no remote URLs |
| `content/<name>.{en,he}.md` | prose pages (`prose` module); either language may be missing |
| `modules/<name>.ts` | optional site-local modules, used as `"module": "site:<name>"`; default export a `ModuleDef` (`build/context.ts`) |

## site.json

| key | what |
|---|---|
| `slug` | folder name, `[a-z0-9-]` |
| `name`, `tagline` | `{he, en}`; tagline at most 90 characters |
| `name_from` | optional `"speaker"`, instead of `name`: the name is the speaker record's (`speakers.json` `name_he`, `name_en`) of the one speaker `select` names (`{"speaker": id}`); the build fills `name` (`build/config.ts` `resolveName`), so the header, the titles and the registry say what the data says |
| `short_name` | optional `{he, en}`, at most 22 characters each: the site's pill in the landing page's "All collections" directory ("Moadim", "Likkutei Torah"). Defaults to `name`; the index warns when that is over 22 characters |
| `aka` | optional list of other spellings the landing page's filter also matches, never shown (`["זליגסון"]` beside the data's `זעליגסאן`) |
| `group` | the landing page's group: `daily`, `calendar`, `sefarim`, `rebbe` (the Rebbe's own voice), `voices` (one teacher each, shown as "Teachers" in compact cards, ordered by hours), `table`, `start`. A new speaker site is `voices` |
| `ui_langs` | chrome languages, `["en","he"]`; the visitor flips with the header button, `?lang=` or the `tlt_lang` cookie |
| `dir_default` | `rtl` or `ltr`, the content direction of row titles |
| `wa` | `{theme: default\|awesome\|shoelace, palette, brand, scheme: light\|dark}`, free Web Awesome only |
| `brand_key` | `#rrggbb`; `build/brand-scale.mjs` makes the tint scale and rejects keys that can't carry text at 4.5:1 (`node build/brand-scale.mjs '#hex'` to try one) |
| `fonts` | ids from `shared/fonts/fonts.json` (self-hosted; Hebrew and Latin subsets only). To add a font: an `@fontsource` package in `package.json` (ask the lead) and an entry in `fonts.json` |
| `select` | the site's recordings (DSL below) |
| `routes` | `[{path, module, params?, title?, nav?}]`; `path` may hold vars (`/teachers/:speaker/`) that the module expands; `nav: {he,en}` puts it in the header |
| `featured`, `rotate` | index-page card options |
| `occasion_min`, `today` | occasion threshold and the `/today` rule for the Worker |
| `progress` | `{"work": sid}`: a thin line under the header, the share of the work's sections the visitor has heard |
| `parents` | `{"/f/": "/calendar/"}`: URL folders that are not pages and where they lead; the build writes a redirect stub at each (others get a stub to their nearest ancestor page) |
| `local_date` | `true`: before first paint, `<html data-month="MM" data-cal="MM-DD">` from the visitor's Hebrew date (data numbering, Adar I = 13; 18:00 rollover), for theme.css rules like `html[data-month="03"]` |
| `sources_note` | required when `select.sources` names some default sources but not all (e.g. `["hm", "otzer", "chasidut"]` without ytchassidus): why, and where the plan to take them is (`docs/minisites/chasidut-default.md`, `docs/minisites/ytchassidus-default.md`) |
| `speaker` | optional speaker id: whose site this is, when `select` is not simply `{"speaker": id}` (seligson). A site of one speaker gets his own websites (`speakers.json` `sites`, from `unified/data/overrides/speakers.json` `sites:<id>`) by itself: first in the footer, and in the home's hero through `speakerSitesHtml(ctx.site)` (`build/layout.ts`), which a new site's home must call; the build warns when it doesn't. Never type them into `footer_links` |
| `footer_links` | optional `[{href, label: {he, en}}]`, 1 to 3: outbound links at the top of the footer of every page, for what is not a speaker's own website (derech-chaim: the printed sefer). `href` is an absolute http(s) URL in normal form (`https://host/`); the link opens in a new tab with `rel="noopener"`, as row source links do, and shows its host after the label (at most 60 characters each). The styles (`framework/styles/footer-links.css`) are added only to sites that set it |
| `credit_sources` | sources credited in the footer besides the selection's own, for rows a site module reads from `ctx.model` (sippurim: `["zichronos"]`) |

## Select DSL

`{"has": [col, value]}` (list columns; a trailing `*` matches a prefix), `{"eq": [col, v]}`,
`{"like": [col, "piece:none:*"]}` (scalar columns; `*` matches any run, anywhere; null never matches),
`{"in": [col, [v…]]}`, `{"all": [...]}`, `{"any": [...]}`, `{"not": e}`,
`{"speaker": 87}`, `{"src": "otzer"}` (sources: hm, otzer, gurari, baras, zichronos, mgourarie, chasidut), `{"lang_en": true}`, `{"occasion": sid | "*"}`,
`{"delivered": sid | [sid…] | "*"}`, `{"cycle": "leap" | "regular"}`,
`{"class_kind": "summary" | [kinds] | null}` (`class_kind.kind`: `summary`, `supplement`, `course_part`; null = none).
Top level only: `sources` (default `["hm","otzer","chasidut"]`: Heichal Menachem, Otzer HaChassidus and video.chasidut.net, the general sources; name `sources` outright to leave one out), `extra_sources` (adds e.g. `gurari`, `baras`, `zichronos`),
`include_copies` (default false: canonical rows only, which is what the spec counts use).

## Modules: parameters (frozen)

**The module parameters below are frozen** (MF0, 2026-12-10). Site packages may rely on them;
a change to a shared module after the phase-B gate needs the lead. New needs go to a site
module (`site:<name>`) first, then to `minisites/REQUESTS.md`. Every module's story is at
`/_dev/<name>/` after a `--dev` build (en/he × light/dark, plus a "bare" variant with every
optional field missing). `expr` is the select DSL above; `{he,en}` a bilingual string.

**Long lists (every list module).** The owner's rule (AGENTS.md "Pagination and counts"): 200
rows a page, and no list past 2 pages. A list of up to 400 rows is shown in full: page 1 at the
route path, page 2 at `<path>page/2/` (the archive's convention, no query strings), with prev /
next links and a jump list; groups continue across pages, marked "(continued)". A list over 400
rows becomes an **outline** (`framework/modules/outline.ts`): the first level that splits the
rows (month, day, decade, year, speaker, series, part, book, album, person, genre, letter) gives
one entry per group of 10 or more rows, each linking to a narrower page that holds exactly the
rows it counts; smaller groups and untagged rows stay on the page under labeled headings; a
narrower page over 400 rows is outlined again. Rows that no level can divide are paged plainly (200 a page) with a note saying why, and the build prints them as `unsplit list` warnings. Every list module takes `outline?: [level…]` to
choose the levels (e.g. `["month", "day"]`), or `{"level": "day", "href": "/d/:key/"}` to link an
existing page of the site instead of making one (only when that page holds exactly those rows).
Every list pages at 200 rows (`util.PAGE_SIZE`); there is no page-size param. Index lists (pieces, albums, shelf
values) hold 200 entries per page. The build fails on any HTML page over 450 KB. Site modules
use the same helpers: see "Long lists" in `docs/concept-minisites.md`.

| module | path vars | params |
|---|---|---|
| `home` | – | `doors?: [{href, label:{he,en}, sub?:{he,en}, where?: expr}]`; `shelves?: [{title:{he,en}, where?: expr, sort?: "ordinal"\|"recent"\|"duration", limit?: 8, href?}]`; `people?: number` (teachers strip, default 0); `continue?: false` |
| `toc` | – | `work: sid`; `hide_empty?: false`. Cells link to the `section` route whose `params.work` is the cell's parent |
| `section` | `:n` (required) | `work: sid` (parent); `group?: "speaker"\|"series"\|"none"` (default speaker); `outline?` (default speaker, series, part, decade, year). Paged sections ship a shard, so chips filter every page |
| `shelf` | `:key` with `by` | `where?: expr`; `sort?: "class"\|"ordinal"\|"title"\|"duration"\|"year"\|"year_desc"\|"cal"`; `chips?: ["l","sp","d"]` (default `["l"]`; `d` = duration); `outline?` (default: all levels, the first that splits); `by?: "speaker"\|"person"\|"year"\|"genre"\|"topic"\|"work"` (with `:key` one shelf per value, without it an index of values); `text_filter?: true`. Paged shelves ship a data shard, so chips and the title filter search every page |
| `people` | – | `kind?: "speakers"\|"persons"`; `cover?: [sid…]`; `min?: 1`. Links to the `course` route with `by:"speaker"` / the `shelf` route with `by:"person"` |
| `course` | `:series`/`:speaker`/`:event`/`:unit` with `by` | `series?: id` (one fixed course) or `by: "series"\|"speaker"\|"event"\|"unit"`; `where?: expr`; `min?: 2`; `coverage?: sid`; `complete?: [series id…]` ("Complete cycle" badge); `my_teacher?: false` (by speaker: "Make him my teacher"; section pages then open on his group); `outline?` (default book, series, part, decade, year, month); `order?: "series"\|"section"` (section: a series mostly on numbered sections plays in section order); `progress?: "count"\|"hours"`; `next_up?: false` (next-up link across pages, hours left); `marks?: false` ("mark heard" toggles). Progress counts the whole course on every page. Events (`by: "event"`, timeline `events`) follow the farbrengen site's rule: (speaker or HM leaf set) × whole date set × year, month-only rows kept |
| `today` | `:cal` / `:parsha` / `:occ`, or none (the "today" shell) | `by?: "day"\|"parsha"\|"occasion"`; `cards: [{key, title:{he,en}, where?: expr, match?: "day"\|"parsha"\|"occasion"\|"learning:tanya"\|"learning:rambam1"\|"learning:rambam3", group?: "l"\|"year"\|"none", langs?: ["he","yi","en"], color?: "#rrggbb", cycle?: "match"}]`; `streak?: false` (last-seven-days row); `outline?` (over all cards; default genre, speaker, decade, year: each narrower page shows the cards narrowed to its rows) |
| `calendar` | `:month` (optional) | `where?: expr`; `cards?: [{key, title, where?, color?}]`; `role?: "any"\|"occasion"\|"delivered"`; at most 8 cards. On a big selection use `:month`: one page for all months can grow large |
| `timeline` | `:year` (optional) | `where?: expr`; `events?: false` |
| `piece` | `:piece` (optional) | `where?: expr`; `source_speaker?: 87`; `min?: 1`; `outline?` (default speaker, series, decade, year) |
| `queue` | `:album` with `by` | `where?: expr`; `by?: "album"`; `min?: 2`; `sort?: "class"\|"ordinal"\|"duration"`; `outline?` (default album, series, speaker, genre, decade, year, letter). Play all and shuffle work on the page shown |
| `prose` | – | `file: name` → `content/<name>.{en,he}.md`; `progress_file?: false` (the save/load progress box) |

Route keys: `path`, `module`, `params?`, `title?: {he,en}`, `nav?: {he,en}`.

## Client hooks (no site JS)

Sites ship no script of their own; these attributes in a module's HTML get behaviour from the
shared bundle (`framework/client/hooks.ts` documents each). All progress uses the framework store
(`tlt:ms:<slug>:done:<id>`, `…:pos:<id>`).

| markup | does |
|---|---|
| `data-ms-chips="l"\|"sp"\|"d"` + `.ms-chip[data-v]` | filter chips (`d`: `data-v="lo-hi"` seconds; `util.durChips`) |
| `data-ms-playall`, `data-ms-shuffle` | play the visible rows of the scope; shuffle keeps rows sharing `data-ms-run="<key>"` together |
| `data-ms-random` + `[data-ms-random-go]` | pick a random visible `[data-ms-random-item]` (else `li`): play its rows, else follow its link |
| `<time data-ms-countdown datetime="YYYY-MM-DD">` | "today" / "tomorrow" / "in 12 days" |
| `[data-ms-course]` with `[data-ms-ids]` (+ `data-ms-hours`) | course progress over a shard (`string[]`, or `{ids, d}` for hours) |
| `data-ms-ids-groups="<url>"` | its `<progress>`/`[data-ms-heard]` count groups (`string[][]`) with any heard id; `--p` for rings |
| `data-ms-marks` | "mark heard" toggles on its rows |
| `data-ms-next="<url>" data-ms-base="<course path>"` | next-up link over `{p: ids per page, d?}` |
| `data-ms-io` (`util.progressIoHtml(ctx)`) | save / load the progress file (merge, never unmark) |
| `[data-ms-seek="<seconds>"][data-ms-for="<id>"]` | plays row `#r<id>` from that second, or seeks when it is already playing (a recording's chapters) |
| `table[data-ms-table]` + `[data-ms-sort="<key>"]` | sortable rows by `data-<key>` (`data-ms-text` for text) |

## Other files

`ctx.file("/feed.xml", text)` writes a non-HTML static file under the site (not `.html`, not under
`/_/`); `ctx.alternate("/feed.xml", "application/rss+xml", {he, en})`, called from a module's
`pages()`, adds `<link rel="alternate">` to every page's head. A site's own `ctx.shard("today", …)`
replaces the generated today.json, which may carry `p_il` (Israel's targets; the Worker picks it for
visitors in Israel).
