# _index: the collection's root page and registry (MF2)

Not a site: no `site.json`, so `build:mini` skips it. `build.ts` runs after the collection build and writes, into `dist/mini/`:

- `index.html` (`/`): the Today strip, the cards (each card's count is labelled as the collection's own: "In this collection"), the six groups and one card per **built** site (a site appears as soon as `dist/mini/<slug>/index.html` exists), and `404.html`;
- `_index/index.<hash>.css` (this folder's `index.css` plus every card's tokens: light from `sites.json`, dark from the site's `theme.css`, and its heading font), `_index/index.<hash>.js` (`client/index.ts`: language and scheme toggles, the Today strip), `_index/favicon.<hash>.svg` and the same stripes as `/favicon.ico` (32 × 32, drawn in `build.ts`; the mini-site pages name no icon, so browsers ask for it), `_index/today/<YYYY-MM>.json` (each day's `e`: its named days from the luach's `events`, `../_lib/events.ts`, shown beside the date);
- `sites.json`: the framework's registry, checked (taglines at most 90 characters, groups, unique featured ranks and rotate entries), plus `rotate_rule` (yom tov runs from `@hebcal/core` and the Chassidic dates in `config.json`; the `before_yom_tov` site shows from `window_days` before a run through its last day).

```
npx tsx minisites/sites/_index/build.ts          # from sites/, after npm run build:mini
node minisites/sites/_index/test/check.mjs --shots   # acceptance + screenshots in test/shots/
npx vitest run minisites/sites/_index              # registry and rotate-rule tests
```

Copy and group order live in `config.json`. Card counts come from `sites.json` (`recordings`, `hours`), which the framework fills with each site's build count.
