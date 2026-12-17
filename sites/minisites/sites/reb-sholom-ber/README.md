# reb-sholom-ber: Reb Sholom Ber Levin

The mini-site at `/reb-sholom-ber/` (spec: [../../../docs/minisites/reb-sholom-ber.md](../../../docs/minisites/reb-sholom-ber.md)): his weekly halacha shiur by area and subject, his classes before each Yom Tov, and his library and history talks. Look: a library's card catalogue (manila, oak, rust; Frank Ruhl Libre / Heebo).

Build: `npm run build:mini -- --site reb-sholom-ber` (in `sites/`).

| file | what |
|---|---|
| `site.json` | identity, `select: {"speaker": 74}` (chasidut is a default source since 2026-12-18), routes; the area labels, library groups and the melachos cycles (periods) are hand params |
| `theme.css` | the look |
| `content/about.{en,he}.md` | **draft, for owner review** |
| `modules/` | site modules (below) |
| `test/outbound.json` | links leaving the site, from `npm run outbound:mini` |

## Site modules

| module | does |
|---|---|
| `lib.ts` | areas (`chasidut.area`, labels from params), series of the site (`series_id`, paged when 2+ rows and an area or a `title_numbered_run`), series lines, occasions (`cal` role occasion), moadim-site links (mirrors that site's own rule) |
| `site:home` | framework home, plus the four areas and the newest classes |
| `site:halacha` | `/halacha/` the areas with their series; `/halacha/:area/` one area: series, single classes, newest |
| `site:series` | one series in part order (`part_no`) or upload order, grouped by period or year when long |
| `site:moadim` | occasions in calendar order; per occasion, rows by series |
| `site:library` | labelled groups over the non-halacha rows (first match wins; every row in exactly one) |

Nothing reads a title or a label's text. Rows without audio link to their chasidut.net page.
