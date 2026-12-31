# Stack: Workers, domains, Web Awesome

Markers and path conventions as in [concept-static.md](concept-static.md). Cloudflare facts were read from developers.cloudflare.com on 2026-12-10; Web Awesome facts from webawesome.com/docs and from the npm package `@awesome.me/webawesome` 3.16.0, unpacked and measured the same day.

## The four Workers

| Worker | Site | Worker script | Assets | Files |
|---|---|---|---|---|
| `shiurim-archive` | static archive | none | `dist/archive/` | **[E]** about 52,300 (51,900 HTML + data + assets) |
| `shiurim-explore` | interactive | none in the first release | `dist/explore/` | **[E]** about 250 |
| `shiurim-home` | landing | none | `dist/home/` | under 30 |
| `shiurim-collections` | mini-site collection | a small script for calendar redirects and themed 404s | `dist/mini/` | **[E]** about 9,000 pages ([concept-minisites.md](concept-minisites.md)) |

- **[V]** "Requests to static assets are free and unlimited"; only requests that run a Worker script are billed or counted against the Free plan's 100,000 requests a day. So three of the four Workers have no script at all, and their traffic costs nothing on any plan. The fourth runs its script only for a few redirect and not-found paths. (Since 2026-12-31 explore has a script too, for the pages of public answers alone, `/a/*`.)
- **[V]** Limits per Worker version: 20,000 files on Workers Free, 100,000 on Workers Paid (Wrangler 4.34.0 or later), 25 MiB per file, 100 `_headers` rules, 2,000 static + 100 dynamic `_redirects`.
- **[V]** A static asset answers a `Range` request with `200` and the whole file, not `206`. Audio is therefore never served from a Worker's assets; it stays on R2 and the source hosts, which do support ranges.

<a id="file-count"></a>
## The archive's file count

The archive needs about 52,000 HTML files, because every recording has its own prerendered page. That is over the Free limit and half the Paid limit.

- **Proposed: Workers Paid** (USD 5 a month for the account **[E]**, check the current price). All pages are static files, no script runs, and nothing can exhaust a quota.
- **Fallback on Free.** Keep the roughly 10,000 list and index pages as files, and let a Worker script render `/r/<id>` and `/c/<uid>` on request from `recordings/detail/<nnn>.json` (read through the `ASSETS` binding) with the same template functions the build uses, cached with the Cache API. This fits 20,000 files, but every recording view then runs the script and counts toward 100,000 requests a day; a crawler can use that up, after which those pages return an error until midnight UTC **[V]**.
- The templates are written as pure functions of the data model (`render(recording, model): string`) so that either mode uses them unchanged. The build plan builds the prerendered mode; the fallback is one extra small package if the owner chooses Free.

<a id="wrangler"></a>
## Wrangler configuration

One `wrangler.jsonc` per app (**[V]** the format Cloudflare recommends for new projects). Hostnames are placeholders until the owner decides.

`apps/archive/wrangler.jsonc`:

```jsonc
{
  "$schema": "../../node_modules/wrangler/config-schema.json",
  "name": "shiurim-archive",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "../../dist/archive",
    "html_handling": "drop-trailing-slash",   // r/5411.html is served at /r/5411
    "not_found_handling": "404-page"          // dist/archive/404.html
  },
  "routes": [{ "pattern": "archive.shiurim.torahlearningtools.com", "custom_domain": true }]
}
```

`apps/explore/wrangler.jsonc`: the same with `"name": "shiurim-explore"`, `dist/explore`, `"not_found_handling": "single-page-application"` (any path returns the app shell) and its own hostname.

`apps/home/wrangler.jsonc`: the same as the archive with `"name": "shiurim-home"`, `dist/home`, and one route, `shiurim.torahlearningtools.com` (the apex and `www` belong to another site; see [owner-decisions.md](owner-decisions.md)).

`minisites/wrangler.jsonc` (the collection's routing is specified in [concept-minisites.md](concept-minisites.md#routing-inside-one-worker); this is its Wrangler form):

```jsonc
{
  "name": "shiurim-collections",
  "main": "src/worker.ts",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "../dist/mini",
    "binding": "ASSETS",
    "html_handling": "force-trailing-slash",   // /tanya → /tanya/
    "not_found_handling": "none",              // the script serves each site's own 404
    "run_worker_first": ["/today", "/*/today"] // the calendar redirects
  },
  "routes": [{ "pattern": "collections.shiurim.torahlearningtools.com", "custom_domain": true }]
}
```

With `not_found_handling: "none"`, a request that matches no file falls through to the script, which first looks in the site's `_/data/moved.json`, when it has one, for where a page that is no longer built went (a 302; since 2026-12-22, farbrengen), and else answers with the themed 404 of the site the path belongs to. So the script runs only for `/today` redirects and misses; every real page and `/sites.json` (a static file written by the build) is a free asset request.

`_headers`, one per app, written by the build:

```
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/data/*
  Cache-Control: public, max-age=300, stale-while-revalidate=86400
  Access-Control-Allow-Origin: *
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: default-src 'self'; media-src https://chassidus.torahlearningtools.com https://media.heichalapp.com https://us-east-1.linodeobjects.com; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-<language switch hash>'
```

Hashed file names (`/assets/app.3f9c1a.js`) are immutable; HTML is served with Cloudflare's default revalidation. `Access-Control-Allow-Origin: *` on data is only set on the archive, which is the public home of the open data. No analytics script is included; Cloudflare's own Web Analytics can be switched on in the dashboard without a code change if the owner wants numbers.

## Domains

**The owner decides these.** `chassidus.torahlearningtools.com` is already taken: it is the public hostname of the R2 bucket that serves the gurari and baras audio **[V]** (`../gurari/sync.json`), and it stays that.

| Site | Proposed hostname | Alternatives |
|---|---|---|
| Landing | `shiurim.torahlearningtools.com` (decided; the apex and `www` are another site, which will link here) | — |
| Static archive | `archive.shiurim.torahlearningtools.com` | `otzar.`, `library.` |
| Interactive | `explore.shiurim.torahlearningtools.com` | `today.`, `map.` |
| Mini-sites | `collections.shiurim.torahlearningtools.com` | `lab.`, `kuntres.` |
| Audio (exists) | `chassidus.torahlearningtools.com` | unchanged |

The names are in one file, `config/site.json`; no hostname is written anywhere else in the code. Putting the landing page on the apex assumes the domain is for this project. If other tools will share it, the landing page should move to a subdomain and the apex stay free.

<a id="web-awesome"></a>
## Web Awesome

### What was checked

- **[V]** npm package `@awesome.me/webawesome`, version 3.16.0, licence MIT (the package's `LICENSE.md`). The docs' CDN form is `https://ka-f.webawesome.com/webawesome@3.16.0/styles/themes/default.css` plus `webawesome.loader.js` (an autoloader that fetches each component on first use). npm form: import `dist/styles/…` and `dist/components/<name>/<name>.js` one by one. A self-hosted copy uses the `dist-cdn` build, which has its dependencies bundled.
- **[V]** Themes: **free** Default, Awesome, Shoelace; **Pro** Active, Brutalist, Glossy, Matter, Mellow, Playful, Premium, Tailspin. A theme is one CSS file plus classes on `<html>`: `wa-theme-default wa-palette-default wa-brand-blue`. The free package also carries three palettes (`default`, `bright`, `shoelace`), ten hues in each (red, orange, yellow, green, cyan, blue, indigo, purple, pink, gray) with eleven tints (`--wa-color-<hue>-05` … `-95`), and classes that assign any hue to a role: `wa-brand-<hue>`, `wa-neutral-<hue>`, `wa-success-<hue>`, `wa-warning-<hue>`, `wa-danger-<hue>`.
- **[V]** Tokens (CSS custom properties, all prefixed `--wa-`): colour roles (`--wa-color-brand-fill-loud`, `--wa-color-surface-default`, `--wa-color-text-normal`, …), typography (`--wa-font-family-body|heading|code|longform`, `--wa-font-size-scale`, weights, line heights), `--wa-space-scale`, `--wa-border-radius-scale`, `--wa-border-width-scale`, the three shadow scales, focus ring, form-control and panel tokens, transitions. Light and dark are the classes `wa-light` and `wa-dark`; `wa-invert` flips a section. Components expose `::part()` names (button: `base`, `label`, `start`, `end`; card: `header`, `body`, `footer`; drawer and dialog: `dialog`, `header`, `title`, `body`, `footer`) and their own properties (`--spacing`, `--size`, `--width`).
- **[V]** Sizes: the Default theme is 17 KB (2.6 KB gzip), its palette 2.4 KB gzip, the native styles (which style plain `<button>`, `<input>`, `<table>`, `<details>` with the tokens) 37 KB (6.8 KB gzip): **about 12 KB gzip of CSS styles a whole page with no JavaScript.** Components: button + icon bundle to 167 KB (41 KB gzip), because the first component brings the shared base; twenty components bundle to 387 KB (91 KB gzip).
- **[V]** Right-to-left is supported: the components use `:dir(rtl)` and a localize controller, and a Hebrew translation ships in `dist/translations/he.js`.
- **[V]** The package contains server-rendering helpers (`dist/ssr/`) and attributes marked "only required for SSR". They were not evaluated; the design does not depend on them.
- **[V]** The Awesome theme's CSS starts with an `@import` of fonts from `fonts.bunny.net`. **[E]** `<wa-icon>` fetches Font Awesome SVGs from a remote host by default.

### Decision

**All four sites use Web Awesome, as one design system with a different token set per site.** What differs between sites is how much of it loads:

| Site | Theme base | CSS layer | Components (JavaScript) |
|---|---|---|---|
| Archive | Default | theme + palette + native styles, about 12 KB gzip | none on first load. `wa-drawer`, `wa-dialog`, `wa-select` load on demand for the mobile filter drawer and the search page |
| Explore | Awesome | the same layer + utilities | yes, about 20 components, imported individually and bundled by Vite |
| Home | Default | theme + palette + native styles | none |
| Mini-sites | one of the three free themes per mini-site | theme + palette + that site's token file | one shared bundle of the components its framework uses ([concept-minisites.md](concept-minisites.md)) |

Reasons:

1. **One vocabulary, four looks.** The token system is deep enough that sites built on the same components do not look alike: colour roles, type families and scale, spacing scale, radius scale, border and shadow scales, and `::part()` for the few places tokens do not reach. The identities below differ in every one of those. Using the three free themes as different starting points adds differences in details the tokens do not expose (the Awesome theme's button press, for one).
2. **The archive stays fast.** Its promise is prerendered HTML that works without JavaScript. Web Awesome's native styles give plain HTML the system's look for 12 KB of CSS and no script, so the archive is fully "Web Awesome" in appearance while a page view runs 0.3 KB of JavaScript. Components appear only where the archive already needs JavaScript (search, the filter drawer), so their 41 KB floor is never paid by someone reading a page.
3. **The explorer gets the full kit**, which is where drawers, sliders, tabs, tooltips and selects earn their weight, with keyboard and RTL behaviour already done.
4. **The free tier is enough.** No Pro theme or Pro component is required. If the owner has Pro, its Theme Builder could generate the token files below, but nothing depends on it.

### How it is installed and loaded

- **npm, pinned to an exact version (`3.16.0`), self-hosted from each Worker's own assets.** Not the CDN: a second host means another connection on first load, a dependency on a third party's uptime, a request that leaves the site (the CSP above forbids it), and no control over when the version changes.
- Archive and home: the build concatenates `layers.css`, the theme, its palette, `native.css` and the site's token file into one stylesheet, and removes unused palette hues. On-demand components in the archive are a small bundle built from the `dist` modules by the same bundler as the other scripts.
- Explore: `import '@awesome.me/webawesome/dist/components/drawer/drawer.js'` and so on in the Svelte code; Vite bundles and splits them.
- Fonts: the build strips the Awesome theme's remote font `@import` (and fails if that line is no longer there, so an upgrade cannot silently bring it back); fonts are self-hosted WOFF2 subsets.
- Icons: a local icon library of about 25 SVGs registered with `registerIconLibrary`, so `<wa-icon>` makes no remote request. The archive's static pages use inline SVG.
- Builders should read the agent notes that ship in the package, `node_modules/@awesome.me/webawesome/dist-cdn/llms.txt` and `dist-cdn/skills/`, and take part names from `dist/custom-elements.json`.

<a id="identities"></a>
### Identities: the token overrides

Each site has one file in `packages/ui/tokens/`, loaded after the theme. Values are starting points for the builders; the structure is the specification. Every colour pair must pass WCAG AA (4.5:1 for text), checked in the build plan's acceptance tests.

**Archive: a printed sefer.** Warm paper, dark ink, serif headings, square corners, no shadows, dense. `<html class="wa-theme-default wa-palette-default wa-brand-indigo wa-neutral-gray shiurim-archive">`

```css
.shiurim-archive {
  --wa-font-family-body: "Segoe UI", "Arial Hebrew", "Noto Sans Hebrew", system-ui, sans-serif;
  --wa-font-family-heading: "Frank Ruhl Libre", "SBL Hebrew", "Times New Roman", serif;
  --wa-font-family-longform: var(--wa-font-family-heading);
  --wa-font-size-scale: 1;
  --wa-font-weight-heading: 500;
  --wa-space-scale: 0.875;
  --wa-border-radius-scale: 0.35;
  --wa-border-width-scale: 1;
  --wa-shadow-offset-y-scale: 0;  --wa-shadow-blur-scale: 0;  --wa-shadow-spread-scale: 0;
  --wa-color-surface-default: #fbf9f4;
  --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f2eee4;
  --wa-color-surface-border: #ddd6c6;
  --wa-color-text-normal: #1d1b16;
  --wa-color-text-quiet: #5f594c;
  --wa-link-decoration-default: underline;
  --wa-transition-normal: 0ms;  --wa-transition-fast: 0ms;
}
.shiurim-archive.wa-dark {
  --wa-color-surface-default: #17160f;  --wa-color-surface-raised: #201f17;
  --wa-color-surface-lowered: #100f0a;  --wa-color-surface-border: #3a372b;
  --wa-color-text-normal: #ece7da;      --wa-color-text-quiet: #a8a08c;
}
```

Parts: `wa-drawer::part(dialog)` gets a 1 px border and no shadow; `wa-dialog::part(title)` uses the heading family.

**Explore: the night sky.** Dark first, saturated accents, rounded, soft depth, motion. `<html class="wa-theme-awesome wa-palette-bright wa-brand-purple wa-neutral-indigo wa-warning-yellow wa-dark shiurim-explore">`

```css
.shiurim-explore {
  --wa-font-family-body: "Rubik", "Noto Sans Hebrew", system-ui, sans-serif;
  --wa-font-family-heading: var(--wa-font-family-body);
  --wa-font-size-scale: 1.0625;
  --wa-font-weight-heading: 600;
  --wa-space-scale: 1.1;
  --wa-border-radius-scale: 1.6;
  --wa-border-width-scale: 0.75;
  --wa-shadow-offset-y-scale: 1.25;  --wa-shadow-blur-scale: 1.5;
  --wa-transition-normal: 180ms;
  --wa-focus-ring-width: 3px;
}
.shiurim-explore.wa-dark {
  --wa-color-surface-default: #0d0f1e;  --wa-color-surface-raised: #171a31;
  --wa-color-surface-lowered: #080915;  --wa-color-surface-border: #2a2e52;
}
```

"Today" highlights use the warning (yellow) role, so one accent means "now" everywhere. Chart colours come from the bright palette's hues at tint 60: the seven rebbes, in `ord` order, are green-50, indigo-60, red-50, blue-60, orange-50, purple-50 and yellow-60 (a colour-blind-safe categorical order, checked with a CVD simulation; `apps/explore/src/lib/rebbe-colors.ts`), and pink is kept for the selection. Parts: `wa-drawer::part(dialog)` has a translucent surface with `backdrop-filter`; `wa-tab::part(base)` is pill-shaped. A light scheme is offered through the same file with `wa-light`.

**Home: calm and large.** `<html class="wa-theme-default wa-palette-default wa-brand-blue shiurim-home">`

```css
.shiurim-home {
  --wa-font-family-body: "Rubik", "Noto Sans Hebrew", system-ui, sans-serif;
  --wa-font-family-heading: "Frank Ruhl Libre", serif;
  --wa-font-size-scale: 1.125;
  --wa-space-scale: 1.3;
  --wa-border-radius-scale: 1;
  --wa-shadow-blur-scale: 1;
  --wa-color-surface-default: #ffffff;
  --wa-color-surface-lowered: #f5f6f8;
}
```

Its two site cards carry `class="wa-theme-default … shiurim-archive"` and `class="wa-theme-awesome … shiurim-explore wa-dark"` on the card element, so each card renders in its site's tokens (Web Awesome themes and palettes can be scoped to any element by class **[V]**).

**Mini-sites: one identity each.** [concept-minisites.md](concept-minisites.md#theming-with-web-awesome) gives every mini-site a stock theme, a palette, a brand hue and its own token file, by the same mechanism as above. The three main sites' token files are the pattern; nothing here constrains a mini-site's look.

**Shared across the three main sites**, so they still read as one family: the Hebrew font stacks, the player's layout and behaviour (one player core, [data-layer.md](data-layer.md#mini-site-contract)), the language switch, the focus ring style, and the icon set.

**Fonts.** Frank Ruhl Libre (headings) and Rubik (explorer and home body), both open-licensed with Hebrew and Latin, self-hosted as variable WOFF2 subset to Hebrew + basic Latin, `font-display: swap`, preloaded only on the explorer. The archive's body text uses system fonts, so its first paint needs no font file. The font choice is the owner's to change; it is two lines per token file.

<a id="ci"></a>
## Build and deploy

- **[V]** The repo has no CI today. Proposed: one GitHub Actions workflow, `.github/workflows/sites.yml`, triggered by pushes to `main` that touch `sites/**` or any `*/data/**`:
  1. `npm ci` in `sites/`
  2. `npm run build:data && npm run verify`
  3. `npm run build:explore` and `build:mini` in parallel jobs, each downloading the data artifact; then `build:archive` (which reads the mini-site registry for its speaker pages' collection links, `speaker_pages`), then `build:home` (which reads the registry too)
  4. `npm test` (unit tests, link check, size budgets)
  5. For each site in its own job, `npx wrangler deploy` if its built files differ from what is live ([deploy.md](deploy.md#changed)), with `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from repository secrets
- Pull requests run steps 1–4 and upload a preview version of each Worker (`wrangler versions upload`), without changing production.
- Local: the same npm scripts; `npx wrangler dev` in an app serves its `dist/` folder.
- **Status (I1, 2026-12-10):** steps 1–4 run in `.github/workflows/sites.yml`, plus `check:links` and `check:mini`; the preview job is written and commented out. The deploy jobs run on `main` ([deploy.md](deploy.md)): one per site since 2026-12-24, so one site's failure does not stop the others.
- A data refresh (a new crawl committed under `../unified/data` and the others) therefore redeploys all four sites with no code change. The first archive deploy uploads about 52,000 files; later ones upload only changed files, which is why no page may carry a build id or a date ([deploy.md](deploy.md#uploads)).

<a id="owner-decisions"></a>
## Owner decisions

1. **May the sites play HM and otzer audio?** Both sources need permission to republish (`../chassidus/docs/media/audio.md#legal`, `../otzer/docs/migration-notes.md`). The build supports three modes per source: play by hotlink, link out only, or hide. Until the owner says otherwise the safe setting is `link` for both, which leaves only the 868 gurari and baras recordings playable on the sites. This changes how useful the sites are more than any other decision.
2. **Hostnames**: decided, see [owner-decisions.md](owner-decisions.md).
3. **Workers Paid or Free** for the archive's 52,000 files.
4. **Default interface language**: English with Hebrew labels (proposed), or Hebrew.
5. **Public or private data notes**: recording pages show speaker and language conflict flags as plain notes (proposed); the review queue stays unpublished.
6. **Fonts and the three identities**: accept the proposals or adjust. Whether there is a Web Awesome Pro licence (not needed by this design; [concept-minisites.md](concept-minisites.md) asks the same for its themes).
7. **Analytics**: none (proposed) or Cloudflare Web Analytics.
8. **Crediting**: the wording of the credits to Heichal Menachem, otzer and the two teachers on `/about/credits`.
