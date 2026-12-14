# jacobson: Reb Yossi Jacobson

His own site at `/jacobson/` (spec: `sites/docs/minisites/jacobson.md`). Built with
`npm run build:mini -- --site jacobson` from `sites/`.

## Selection

`{"speaker": 23}`, canonical rows: 437 recordings, 345 h (462 raw; the 25 copies are otzer Yiddish
copies of HM items). English 337 (`l` = en), Yiddish 100 (`l` = yi).

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | hero; "Start Tanya from the beginning" (4 steps, course progress and next-up); the English courses (3 doors); the Yiddish room (4 doors) |
| `/tanya/` | `site:course` (grid) | series 55898: introduction, the 53-chapter grid, summations; hours progress, next-up across the course |
| `/tanya/intro/`, `/tanya/summations/` | `site:course` | the Overview unit's two halves, named as rid lists in `site.json` (data gap 1) |
| `/tanya/:n/` | `site:course` | a chapter (by `section`; `units[].ord` order), mark heard, "Next: chapter n+1", chapter strip, other teachers on the `tanya` site, his Yiddish class (ch. 1–2) |
| `/igeres-hateshuva/`, `/:n/` | `site:course` | series 56022, chapters 1–6 of 12 ("not recorded" cells 7–12), 9 dead rows as source links |
| `/yiddish/` | `site:yiddish` | four doors; the build fails if a Yiddish row is on no door's page or on two |
| `/yiddish/likkutei-sichos/` | `site:shelf` | by volume (`section`), a sicha's parts together (`title_part.stem`/`.n`, otzer `units`), parsha links |
| `/yiddish/farbrengen-5772/` | `site:shelf` (flat) | 10 parts in order |
| `/yiddish/shiurim/` | `site:shelf` | by `cal` (time of year), then `topics` |
| `/yiddish/sefarim/` | `site:shelf` | by `work` |
| `/more/` | `site:shelf` | English rows outside the two courses |
| `/about/` | `prose` | **draft, for owner review** |

The course-wide next-up uses the shared `data-ms-next` hook with the shard's new `u` (a URL per page),
because the course's pages are chapters, not `page/<n>/`.

## Hand-made content (draft, for owner review)

- `content/about.{en,he}.md`: the short bio and what is here.
- `site.json`: the start-here steps, the door texts, the Yiddish page intros, the Likkutei Sichos
  volume headings (the volume subjects' labels carry a stray "- שיחה ד" and no number: data gap 4b).
