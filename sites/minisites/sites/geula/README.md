# geula — גאולה ומשיח

Mini-site at `/geula/` (spec: `sites/docs/minisites/geula.md`, package MS10). Build with
`npm run build:mini -- --site geula` from `sites/`; check links and take screenshots with
`node minisites/sites/geula/test/check.mjs [--shots]`.

## The daily piece

`modules/daily.ts` numbers a pool of short pieces (core rows under 10 minutes, shortest first;
plus up to 22 pieces for Bein HaMetzarim and 11 for 1–11 Nissan, under 30 minutes) as
`/daily/<n>/`, and maps each luach date to `pool[epoch day mod size]` (the seasonal pool on
seasonal days, whose pages carry a banner to the related shelves). The table is written to
`/geula/_/data/today.json` in the Worker's TodayFile shape, so `/geula/today` (Worker redirect)
and the home page's today box (framework `data-ms-today`) both use it: same piece for everyone on
a date, a different one the next day.

## Hand-made content: draft, for owner review

| File | What | Status |
|---|---|---|
| `content/about.{en,he}.md` | the About page | **draft, for owner review** |
| `site.json` `daily.banners` | the seasonal banner texts | **draft, for owner review** |

## Site-local modules

`home` (dawn hero, today box, קצר/עיון switch, three bands, side shelves), `daily`, `maamarim`
(the 68 maamarim by year, linking to the `maamarim` site's `/m/<key>/` pages), `narrow`
(framework `shelf`/`queue` over rows outside the 445-row core for the side shelves, under a
duration, or in R' Avtzon-then-R' Greenberg part order for the English queue).
