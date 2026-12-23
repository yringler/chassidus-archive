# moadim: the site

Spec: [docs/minisites/moadim.md](../../../docs/minisites/moadim.md). Build: `npm run build:mini -- --site moadim` (from `sites/`).

| File | What |
|---|---|
| `site.json` | identity, selection (`occasion(*)` or Pirkei Avos, default sources plus the teacher archives, no `genre:daily`, no `chasidut_stub` / `chasidut_deleted` / `ytchassidus_stub`; the @chassidus channel since 2026-12-22), routes; `today: "/:occ/"` for the Worker's `/moadim/today` |
| `theme.css` | tokens from the spec; the thirteen month scales (generated, between the `month-scales` markers) |
| `tools/month-scales.mjs` | writes those scales from the `--ms-month-MM` keys with `build/brand-scale.mjs` (`node sites/moadim/tools/month-scales.mjs` from `minisites/`) |
| `modules/lib.ts` | occasions and their rows, the month itself (`monthItself`: own rows ≥ 100), a row's year (`rowYear`: `class_date.taught_year`, else `year`), occasions of no single month (`throughYear`, from the luach), dates and named days |
| `modules/home.ts` | `/`: the wheel and "Coming next", the month tiles, three doors (All occasions, Halachos, Pirkei Avos); no occasion index |
| `modules/wheel.ts` | the year wheel (SVG, build time) |
| `modules/occasion.ts` | `/:occ/` (and `/month/:month/itself/`): one page per occasion with 20+ recordings, seven bands as closed groups (Rebbe, maamarim, farbrengens by year then `event.key`, chazaras by year then `farbrengen.key`, halachos by teacher then series, classes, stories); a day's page links to `/yomi/d/MM-DD/`. Over 200 recordings, each band of 10+ gets a page (`/:occ/<band>/`). The maamar band has sefer pages (a piece table) and a page for each maamar with 10+ recordings. Other bands over 200 have year pages (a farbrengen year lists its farbrengens, or, when most are one recording each, is one list by speaker: `eventFlat`, `../_lib/single.ts`) |
| `modules/groups.ts` | the shared group builders: teacher block (who-table plus one closed group), year grid plus decade groups, farbrengens by event (`eventKeyOf`: `event.key`, else the framework's `ctx.events`), rows by series, compact row lists |
| `modules/month.ts` | `/month/:month/` (13): calendar grid plus closed ten-day groups, 200 rows a page, a door to the month itself; `/months/`: one table, a line per month with its pages as chips, and "Through the year" |
| `modules/halacha.ts` | `/halacha/`: the halacha band of every occasion in calendar order, counts linking to exactly those rows |
| `modules/avos.ts` | `/pirkei-avos/` and `/pirkei-avos/<n>/` (chapters with 10+ recordings) |
| `modules/prose.ts` | `/about/`: the framework's prose in the month's colour |
| `test/check.mjs` | internal link check, `outbound.json`, `--shots` screenshots |
| `test/acceptance.mjs` | the spec's acceptance list |

**Dates and names.** Every holiday name and date comes from `@hebcal/core` (diaspora holidays, Ashkenazi spelling; Israeli modern days, Yom Kippur Katan and BeHaB left out) or the data's luach (`named`); none is typed in. A date shows every named day on it: 30 Kislev 5787 reads "Chag HaBanot · Rosh Chodesh Teves · Chanukah: 7 Candles". Chassidic dates carry the data's own subject labels (`19 Kislev`).

**Month colour.** A page about a month or an occasion carries `data-ms-month="MM"` on its outer wrapper and theme.css selects that month's brand scale with `:root:has(main [data-ms-month="MM"])`, so the header, buttons and player turn with the page (a `<main>` swap recolours too). The home page and the About, Months and Pirkei Avos pages carry `data-ms-local` and take the visitor's own month: site.json `local_date` sets `<html data-month="MM">` before first paint, and the generated scales also match `[data-month="MM"]:has(main [data-ms-local])`; the home page's month list marks that month. Without script they keep the site's key colour.

**Countdowns.** Next to the date of an occasion (the hero, "Then") a `<time data-ms-countdown>` shows "in 12 days" / "tomorrow" from the visitor's date. On the home page the "Coming next" box is swapped in by the today shell after the page's hooks ran, so its countdowns stay empty there until the framework re-runs them on that content (REQUESTS.md).

**Coming next.** The home box is built for the build's date and replaced in the browser, through the framework's today shell, from `_/data/next.json`: the day's own occasion page; inside a yom tov of several days (one hebcal holiday over consecutive days: Chanuka, Sukkos, Pesach) that yom tov's page; else the next page to come. The Worker's `/moadim/today` uses the framework's `today.json`, which is the same except inside such a yom tov and in a running season (REQUESTS.md).

## Draft, for owner review

Hand-written text, drafted from general knowledge and kept short:

- `content/about.en.md`, `content/about.he.md`;
- the site's English name ("Moadim: the Chassidic Year") and both taglines in `site.json`;
- the one-line notes on the home page (the wheel's caption, the Pirkei Avos door) and on `/pirkei-avos/` and `/months/`;
- the band names on occasion pages (The Rebbe's voice, Maamarim by ד"ה, Farbrengens of chassidim, Halachos of the day, Classes and ideas, Stories), the door texts on the home page and the `/halacha/` note and the "Start with one" rule: per language, the recording whose maamar has the most classes in the archive (two or more), else the Rebbe's maamar, else the first.
