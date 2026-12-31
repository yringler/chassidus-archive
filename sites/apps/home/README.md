# @tlt/home — the landing page (package H1)

`shiurim.torahlearningtools.com`: one prerendered page, `/about`, `/ai`, `/download`, `/support` and a 404, static assets only (Worker `shiurim-home`, no script). Spec: [../../docs/concept-landing.md](../../docs/concept-landing.md), [../../docs/build-plan.md](../../docs/build-plan.md) (H1), [../../docs/owner-decisions.md](../../docs/owner-decisions.md).

| Path | What |
|---|---|
| `src/build.ts` | the build driver (`npm run build:home`): writes `dist/home/` and the generated `wrangler.json` |
| `src/model.ts` | reads the inputs, checks the registry, derives counts, cards, teachers and the Today months |
| `src/render.ts` | the six pages as template strings; every data string goes through `esc()` |
| `src/downloader.ts` | `/download`: the five downloader files and their URLs on the audio host, platform detection, the `latest.json` parser (pure; used by the page and its script) |
| `src/client/download.ts` | the `/download` script (inlined, ~2 KB): highlights the visitor's computer, fills in version, date and sizes from `latest.json` |
| `scripts/downloader-manifest.ts` | checks a downloader release and writes `latest.json` and the R2 upload plan, for `.github/workflows/downloader-site.yml` (plain `node`, no `npm ci`) |
| `src/ui.ts` | the one file that imports `@tlt/ui`: composes the style sheet from U1's tokens, shared and home layers plus the Web Awesome themes, palettes and hues the cards need |
| `src/landing.css` | the page's own layer (`@layer tlt`) |
| `src/client/today.ts` | the Today script (inlined, ~1 KB) |
| `static/` | `favicon.svg`, `app-icon.webp` (the phone app's icon, from lessons2 `apps/chassidus_archive`), `og.jpg` (made by `npm run og -w @tlt/home`) |
| `scripts/check.ts` | the acceptance run in Chromium: screenshots, JavaScript off, console/CSP errors, Lighthouse |
| `test/` | Vitest on the fixture: the three registries, manifest numbers, the size budget, CSP hashes, registry checks; `download.test.ts` (the page, platform detection, the manifest parser) and `downloader-manifest.test.ts` (the release check and upload plan) |

## Build

```
npm run build:home                                   # dist/data/v1 + dist/mini/sites.json
npm run build -w @tlt/home -- --registry packages/data/fixtures/mini/sites.json   # before the mini-site build exists
npm run build -w @tlt/home -- --fixture              # fixture data and registry, read in place
npm run check -w @tlt/home                           # after a build
```

Inputs: `manifest.json` counts, `calendar/luach.json`, and for labels and links `subjects.json`, `speakers.json`, `clusters.json`, `recordings/index.json` (the teachers' hours and languages); the registry; `config/site.json`. Nothing is fetched at run time except this month's `/data/today/<YYYY-MM>.json`.

Output (`dist/home/`): `index.html`, `about.html`, `ai.html`, `download.html`, `support.html`, `404.html` (CSS, the language and colour-scheme snippets and the Today script inline, so a page is one request; fonts load with `swap`), `assets/fonts/*.<hash>.woff2`, `assets/og.<hash>.jpg`, `favicon.svg`, `data/today/<YYYY-MM>.json`, `data/v1/manifest.json`, `_headers` (CSP with the hash of each inline script, `connect-src` the audio host for `latest.json`, `form-action` the archive's host), `robots.txt`, `sitemap.xml`. `apps/home/wrangler.json` is generated from `config/site.json` (gitignored) and attaches the host as a Custom Domain.

## Decisions

- **The Today data is a slim copy of the luach, by month** (`TodayDay` in `src/model.ts`: Hebrew date, calendar path, parsha, Tanya and Rambam portions, a yom tov flag), about 1.5 KB gzip a month, instead of the 800 KB `luach.json`.
- **"Before a yom tov"** (the calendar slot's `before_yom_tov` card) is fixed here: 14 days before any of `YOM_TOV_CAL` (yamim tovim and the main Chassidic yomim tovim), the day included. Change it there if the mini-site team defines it differently.
- **Dark mode** follows the system (`prefers-color-scheme`, a 150-byte inline script adds `wa-dark`). Mini-site cards with `scheme: "dark"` stay dark; light ones follow the page. The archive card follows the page (its dark tokens are widened to `.wa-dark .shiurim-archive`).
- Card fonts named in the registry (Fredoka, Suez One …) load from `minisites/shared/fonts/fonts.json` and the installed `@fontsource` package (`src/card-fonts.ts`: the Hebrew and Latin woff2, hashed into `assets/fonts/`); a family that is not installed is logged at build time and the card falls back to the named generic family.
- The Today strip names every day of the luach (`LuachDay.events`, else hebcal, diaspora; `src/holidays.ts`): Chanukah reads "Chanukah, day N" (so 30 Kislev shows Rosh Chodesh Tevet and Chanukah, day 6), one name per line. Rambam shows the Hebrew halachos names in both languages. Stats are `manifest.counts.headline`.
- No new dependency. `esbuild`, `@tlt/ui` and `@playwright/test` are used from the workspace (hoisted), like `apps/archive`; `tsconfig.json` references `packages/ui`.
- **`/ai` tells how to connect the archive to one's own AI** (the MCP server, [../search/README.md](../search/README.md#mcp)). It names buttons of Claude's and ChatGPT's own settings, as their help had them on 2026-12-30: when somebody says that a step is not there, look there first. The front page offers it under the two site cards, as "Connect your own AI", away from "Ask the classes" (explore's `/ask`, answers written here), and like the app it is hidden inside our own apps, where those sites don't open.
- **`/support` says "support", never "donate" or "charity"**: the owner is not a 501(c)(3), so the page says that nothing sent is tax-deductible. The accounts (`SUPPORT` in `src/render.ts`) are the owner's, the same as on the Rabbi Goldstein stories site. Google Play and Apple let only approved nonprofits collect outside their billing, so the links to the page and the ways to give carry `app-promo`, which hides them inside our own apps, and no store app may link here.
- **`/support` also lists the people behind the classes who take donations** (`supportable()` in `@tlt/data/sources`, the list the archive's Sources page shows), in a section apart from the owner's accounts: that money goes to them. Each link is followed by the page that shows it is genuine.
- **`/download` serves nothing itself.** The page features the desktop downloader ([../../../downloader/](../../../downloader/README.md)) and links its files on the audio host, `https://chassidus.torahlearningtools.com/downloader/latest/<asset name in lower case>` (R2 bucket `chassidus`, the bucket of the Gurari and Baras audio, already public at that host), never github.com, which many filtered connections block. `.github/workflows/downloader-site.yml` copies each GitHub release there and writes `downloader/latest.json` last. So the Worker stays a static-assets Worker with no script and no R2 binding; the alternative, a script with an R2 binding serving `/files/downloader/*` on this host (how emunas does it), would add a script, a binding and R2 rights for the deploy token for no gain, since the audio host is already ours. Setup and the trade-offs: [../../docs/deploy.md](../../docs/deploy.md#downloader-files).
- **The page is complete without JavaScript**: both big buttons (Windows; Mac with an Apple chip), every file, the checksums and the first-run help. The script only highlights the visitor's computer (Windows on ARM from `userAgentData` only; a Mac's chip is never guessed) and fills in the version, date and sizes from `latest.json`, which it fetches cross-origin: that needs the bucket's CORS rule (deploy.md); without it the page simply shows no version. The GitHub releases page is a secondary link. The page is a little over two screens on a desktop, so it opens with a section index.
