# klyne: Reb Yosef Klyne

The mini-site at `/klyne/` (spec: [../../../docs/minisites/klyne.md](../../../docs/minisites/klyne.md)): his farbrengens by the day of the year, the maamarim he learned in depth (one page per maamar), the Derech Mitzvosecha course, and his shiurim and sugyos. Look: a long table at night under one lamp (night-plum band, lamp-gold accent, mulberry key; David Libre / Fraunces / IBM Plex Sans Hebrew).

Build: `npm run build:mini -- --site klyne` (in `sites/`).

| file | what |
|---|---|
| `site.json` | identity, `select` (speaker 66; `sources` lists `ytchassidus` beside the three defaults until it becomes a default source), routes; door texts, intros and the shiurim groups are hand params |
| `theme.css` | the look |
| `content/about.{en,he}.md` | **draft, for owner review** |
| `modules/` | site modules (below) |
| `test/outbound.json` | links leaving the site, from `npm run outbound:mini -- --site klyne` |

## Site modules

| module | does |
|---|---|
| `lib.ts` | the four list pages (each route's `where`; the build fails when a row is on two or none), occasions (`cal` role occasion, first in the year's order), years (`class_date.taught_year`), courses (`piece_sid`, else `series_id`, in `series_pos` order) |
| `site:home` | framework hero, one door per list page, newest uploads, "Through the year" (months → occasions → links to the farbrengens and shiurim of each) |
| `site:farbrengens` | by occasion in the order of the year, newest year first; the rest "Other farbrengens" |
| `site:maamarim` | by Rebbe (`rebbe`), each maamar of 2+ classes a line linking to its page, single classes listed |
| `site:coursepage` | one maamar or one sugya: course order, hours progress, mark heard, prev / next, link to the Maamarim collection |
| `site:course` | Derech Mitzvosecha: the playlist in order (runs of 14), progress, newest-class link, the sefer's classes in other playlists |
| `site:shiurim` | labelled groups, first match wins: for the times of year (by occasion), sugyos (course lines), topics (`topics`), more |

Nothing reads a title or a label's text.
