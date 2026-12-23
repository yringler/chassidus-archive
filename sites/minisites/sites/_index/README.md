# _index: the collection's root page and registry (MF2)

Not a site: no `site.json`, so `build:mini` skips it. `build.ts` runs after the collection build and writes, into `dist/mini/`:

- `index.html` (`/`): a compact hero with the collection count and a filter, the **"All collections" directory** (one row per group: its label and count, then a pill per site with its brand swatch and `short_name`, linking to the site), the Today strip, then the groups (`config.json` order) with one card per **built** site (a site appears as soon as `dist/mini/<slug>/index.html` exists): full cards, compact ones for the teachers (`voices`, sorted by `hours`). Each group is a closed `<details>` (`.ix-gd`): three to a row on a wide screen, an open one takes the row; `client/index.ts` `openGroups` opens the group named by the URL hash or a directory link. The footer names the sources, generated from `dist/data/v1/manifest.json` `counts.by_src` (`sourceList`), with a link to the archive's sources page; and `404.html`. Every number on the page comes from `sites.json`; `config.json` copy carries none;
- `study-aids/index.html` (`/study-aids/`, `study-aids.ts`; design: `docs/ai-notes-ux.md` F): everything AI made to help with the classes, from `readStudyAids` (`aids.json` and the notes beside it): the search, study guides, teachers side by side, Tanya by part, stories, an example of the notes. A part with nothing in it is left out, and with no part there is no page. The card after the directory (`aidsCard`) links to the page and to each part. `shell.ts` holds the head, top bar and footer the two pages share; the footer has the setting for the AI notes;
- a `<meta name="description">` in the pages the study aids lead to (`describe.ts`): names and facts from the data, no text by AI;
- `sitemap.xml` and `robots.txt` for the whole host (`sitemap.ts`): every built page except `noindex` ones and print sheets;
- `_index/index.<hash>.css` (this folder's `index.css` plus every card's tokens: light from `sites.json`, dark from the site's `theme.css`, and its heading font), `_index/index.<hash>.js` (`client/index.ts`: language and scheme toggles, the Today strip), `_index/favicon.<hash>.svg` and the same stripes as `/favicon.ico` (one stripe per group, in its first site's colour; 32 × 32, drawn in `build.ts`; the mini-site pages name no icon, so browsers ask for it), `_index/today/<YYYY-MM>.json` (each day's `e`: its named days from the luach's `events`, `../_lib/events.ts`, shown beside the date);
- `sites.json`: the framework's registry, checked (taglines at most 90 characters, groups, unique featured ranks and rotate entries), plus `rotate_rule` (yom tov runs from `@hebcal/core` and the Chassidic dates in `config.json`; the `before_yom_tov` site shows from `window_days` before a run through its last day).

```
npx tsx minisites/sites/_index/build.ts          # from sites/, after npm run build:mini
node minisites/sites/_index/test/check.mjs --shots   # acceptance, sizes, filter + screenshots in test/shots/
npx tsx minisites/sites/_index/test/synthetic.ts --out /tmp/ix35   # the page at 35 sites (16 made-up teachers)
node minisites/sites/_index/test/check.mjs --shots --dist /tmp/ix35
npx vitest run minisites/sites/_index              # registry, group order, filter text, page counts, rotate rule
```

**The filter** (`client/index.ts`): inserted by the script (no field without JS, where every pill and card shows). It matches each card's `data-f` (slug, `name`, `short_name`, `aka` and `tagline` in both languages, folded by `build.ts` `fold`), opens every group while it has text (restoring their state when cleared), hides pills, cards and groups with no match, shows "No collection matches … · search every recording for it" linking to Explore's `/browse?q=`, and Enter on a single match opens that site.

**Sizes.** `check.mjs --shots` holds the page to the budgets in docs/concept-minisites.md ("The root index"). Every budget passes at 31 sites (2026-12-14: desktop page 1,540 px EN, 1,507 HE; phone 2,364 / 2,219) and at 35. The check opens every group before it measures cards, skips elements inside a closed group when it looks for links without visible text, and counts the cards in the DOM for the no-JS check. At 35 the phone directory fits because a group of 10 or more sites (the teachers) shows its first 4 pills and a "Show all N" button on a phone (`foldDirectory` in `client/index.ts`; `build.ts` marks the rest `ix-later`); `check.mjs` checks that the button and the filter bring every pill back.

Copy and group order live in `config.json`. Card counts come from `sites.json` (`recordings`, `hours`), which the framework fills with each site's build count.
