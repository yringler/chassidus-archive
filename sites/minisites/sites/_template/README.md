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
AA, a remote URL in CSS, or a budget miss (shared JS 120 KB gzip, page CSS 25 KB gzip, 15,000 files).
Never run `npm run build:data -- --fixture`: it overwrites the shared real data.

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
| `group` | index group (see the build plan) |
| `ui_langs` | chrome languages, `["en","he"]`; the visitor flips with the header button, `?lang=` or the `tlt_lang` cookie |
| `dir_default` | `rtl` or `ltr`, the content direction of row titles |
| `wa` | `{theme: default\|awesome\|shoelace, palette, brand, scheme: light\|dark}`, free Web Awesome only |
| `brand_key` | `#rrggbb`; `build/brand-scale.mjs` makes the tint scale and rejects keys that can't carry text at 4.5:1 (`node build/brand-scale.mjs '#hex'` to try one) |
| `fonts` | ids from `shared/fonts/fonts.json` (self-hosted; Hebrew and Latin subsets only). To add a font: an `@fontsource` package in `package.json` (ask the lead) and an entry in `fonts.json` |
| `select` | the site's recordings (DSL below) |
| `routes` | `[{path, module, params?, title?, nav?}]`; `path` may hold vars (`/teachers/:speaker/`) that the module expands; `nav: {he,en}` puts it in the header |
| `featured`, `rotate` | index-page card options |
| `occasion_min`, `today` | occasion threshold and the `/today` rule for the Worker |

## Select DSL

`{"has": [col, value]}` (list columns; a trailing `*` matches a prefix), `{"eq": [col, v]}`,
`{"in": [col, [v…]]}`, `{"all": [...]}`, `{"any": [...]}`, `{"not": e}`,
`{"speaker": 87}`, `{"src": "otzer"}`, `{"lang_en": true}`, `{"occasion": sid | "*"}`,
`{"delivered": sid | [sid…] | "*"}`, `{"cycle": "leap" | "regular"}`.
Top level only: `sources` (default `["hm","otzer"]`), `extra_sources` (adds e.g. `gurari`, `baras`),
`include_copies` (default false: canonical rows only, which is what the spec counts use).

## Modules

`home`, `toc`, `section`, `shelf`, `people`, `course`, `today`, `calendar`, `timeline`, `piece`,
`queue`, `prose`. Each module's params are documented at the top of
`framework/modules/<name>/index.ts`, and every module has a story at `/_dev/<name>/` after a
`--dev` build (four frames: en/he × light/dark, plus a "bare" variant with every optional field
missing). If a shared module lacks something, try a site module first; otherwise file a line in
`minisites/REQUESTS.md`.
