# parsha: the parsha in Chassidus

Mini-site at `/parsha/`, built from [../../../docs/minisites/parsha.md](../../../docs/minisites/parsha.md) (package MS3). Build: `npm run build:mini -- --site parsha` from `sites/`.

| file | what |
|---|---|
| `site.json` | identity, selection (`parsha` not empty), routes |
| `theme.css` | the magazine look; the five chumash brand scales (from `build/brand-scale.mjs`), switched with `:has([data-chumash])` |
| `modules/reading.ts` | `/<parsha>/` and the joined `/<a>-<b>/` pages: masthead, "Read on" table, bands, maamar blocks; writes `_/data/today.json` |
| `modules/week.ts` | `/` (this week, the five books, Shabbos by Shabbos) and `/yom-tov/` |
| `modules/books.ts` | `/all/` and `/sefer/<chumash>/` |
| `modules/english.ts` | `/english/`, the English classes by parsha |
| `modules/_lib.ts` | parsha order, luach weeks, bands, rows |
| `content/about.{en,he}.md` | the About page |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Decisions

- **Which week.** The diaspora reading is the default (lead's decision, replacing the spec's time-zone default). `/parsha/today` (the Worker, from `today.json`) goes to that week's page with `#w<date>`; the row for that Shabbos in the "Read on" table is highlighted and names Israel's reading when it differs. Double parshiyos go to the joined page; a Yom Tov Shabbos goes to `/parsha/yom-tov/`, which points to `moadim`.
- **Books under `/sefer/`.** The spec's `/parsha/<chumash>/` collides with the five parshiyos named like their chumash (Bereishis … Devarim).
- **Devarim's colour** is `#1b8562`, not the spec's `#1f8f6a`, which cannot carry white text at 4.5:1 (the brand-scale check rejects it). In the light scheme Bamidbar's amber masthead uses the scale's deeper tint (the key is 3:1 on white).
- **Fonts.** Suez One (Hebrew masthead), DM Serif Display (Latin display) and Assistant.
- **Length chips** are the framework's duration chips (`util.durChips`: under 20, 20–40, 40–90, over 90 min); "Play all" skips the rows they hide. The spec's "in a class" bucket is not a duration and is not offered.
- **Israel.** `today.json` carries `p_il` (Israel's reading) when it differs, so `/parsha/today` and the home box open Israel's week for visitors there.
- **Bands.** Rows by the Rebbe (speaker 87) open the page; maamarim are rows with a real `piece_sid` (not `piece:none:`) or genre maamar, one block per piece; sichos are genre sicha, farbrengen or story; then ideas; then the untagged rest as "More classes". A row tagged with two parshiyos is listed on both pages, once on a joined page.

## Draft, for owner review

- `content/about.en.md` and `content/about.he.md`.
- The site name and tagline in `site.json`, and the band and chip labels in the modules (`T` tables).
