# @tlt/home — the landing page (package H1)

`shiurim.torahlearningtools.com`: one prerendered page, `/about` and a 404, static assets only (Worker `shiurim-home`, no script). Spec: [../../docs/concept-landing.md](../../docs/concept-landing.md), [../../docs/build-plan.md](../../docs/build-plan.md) (H1), [../../docs/owner-decisions.md](../../docs/owner-decisions.md).

| Path | What |
|---|---|
| `src/build.ts` | the build driver (`npm run build:home`): writes `dist/home/` and the generated `wrangler.json` |
| `src/model.ts` | reads the inputs, checks the registry, derives counts, cards, teachers and the Today months |
| `src/render.ts` | the three pages as template strings; every data string goes through `esc()` |
| `src/ui.ts` | the one file that imports `@tlt/ui`: composes the style sheet from U1's tokens, shared and home layers plus the Web Awesome themes, palettes and hues the cards need |
| `src/landing.css` | the page's own layer (`@layer tlt`) |
| `src/client/today.ts` | the Today script (inlined, ~1 KB) |
| `static/` | `favicon.svg`, `og.jpg` (made by `npm run og -w @tlt/home`) |
| `scripts/check.ts` | the acceptance run in Chromium: screenshots, JavaScript off, console/CSP errors, Lighthouse |
| `test/` | Vitest on the fixture: the three registries, manifest numbers, the size budget, CSP hashes, registry checks |

## Build

```
npm run build:home                                   # dist/data/v1 + dist/mini/sites.json
npm run build -w @tlt/home -- --registry packages/data/fixtures/mini/sites.json   # before the mini-site build exists
npm run build -w @tlt/home -- --fixture              # fixture data and registry, read in place
npm run check -w @tlt/home                           # after a build
```

Inputs: `manifest.json` counts, `calendar/luach.json`, and for labels and links `subjects.json`, `speakers.json`, `clusters.json`, `recordings/index.json` (the teachers' hours and languages); the registry; `config/site.json`. Nothing is fetched at run time except this month's `/data/today/<YYYY-MM>.json`.

Output (`dist/home/`): `index.html`, `about.html`, `404.html` (CSS, the language and colour-scheme snippets and the Today script inline, so a page is one request; fonts load with `swap`), `assets/fonts/*.<hash>.woff2`, `assets/og.<hash>.jpg`, `favicon.svg`, `data/today/<YYYY-MM>.json`, `data/v1/manifest.json`, `_headers` (CSP with the hash of each inline script, `form-action` the archive's host), `robots.txt`, `sitemap.xml`. `apps/home/wrangler.json` is generated from `config/site.json` (gitignored) and attaches the host as a Custom Domain.

## Decisions

- **The Today data is a slim copy of the luach, by month** (`TodayDay` in `src/model.ts`: Hebrew date, calendar path, parsha, Tanya and Rambam portions, a yom tov flag), about 1.5 KB gzip a month, instead of the 800 KB `luach.json`.
- **"Before a yom tov"** (the calendar slot's `before_yom_tov` card) is fixed here: 14 days before any of `YOM_TOV_CAL` (yamim tovim and the main Chassidic yomim tovim), the day included. Change it there if the mini-site team defines it differently.
- **Dark mode** follows the system (`prefers-color-scheme`, a 150-byte inline script adds `wa-dark`). Mini-site cards with `scheme: "dark"` stay dark; light ones follow the page. The archive card follows the page (its dark tokens are widened to `.wa-dark .shiurim-archive`).
- Card fonts named in the registry (Fredoka, Suez One …) load from `minisites/shared/fonts/fonts.json` and the installed `@fontsource` package (`src/card-fonts.ts`: the Hebrew and Latin woff2, hashed into `assets/fonts/`); a family that is not installed is logged at build time and the card falls back to the named generic family.
- The Today strip names every day of the luach (`LuachDay.events`, else hebcal, diaspora; `src/holidays.ts`): Chanukah reads "Chanukah, day N" (so 30 Kislev shows Rosh Chodesh Tevet and Chanukah, day 6), one name per line. Rambam shows the Hebrew halachos names in both languages. Stats are `manifest.counts.headline`.
- No new dependency. `esbuild`, `@tlt/ui` and `@playwright/test` are used from the workspace (hoisted), like `apps/archive`; `tsconfig.json` references `packages/ui`.
