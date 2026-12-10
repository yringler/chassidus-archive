# baras: Rabbi Baras (MS12)

The teacher's own archive at `/baras/` (spec: `sites/docs/minisites/baras.md`). Built with
`npm run build:mini -- --site baras` from `sites/`; checks: `node minisites/sites/baras/test/check.mjs [--shots]`
and `node minisites/sites/gurari/test/play.mjs /baras/tanya/24/ …`.

## Selection

`{"sources": ["baras"], "include_copies": true, "src": "baras"}`: **199** files, 103 h (spec [V] 199 / 103.2 h), the three
"Farbrengens secretly recorded by bochurim" included (owner decision 3). Two " - Copy" files in Ve'ateh Tetzaveh are left
out of the lists and feeds, so that course lists 49 of its 51 files and says so.

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` (gurari's) | three doors, continue, the site podcast feed |
| `/tanya/` | `site:chapters` | chapters 18–30 as a strip of keys (classes, years), then Shaar HaYichud |
| `/tanya/:n/`, `/tanya/shaar-hayichud/` | `site:log` | a dated log: classes in recording order with day and time, the dictaphone note from the audio warnings, link to the same chapter in `/tanya/`, `feed.xml` |
| `/veateh-tetzaveh/` | `site:series` (gurari's) | the course in part order (`8` before `8b` before `9`), gaps, `feed.xml` |
| `/talks/` | `site:talks` | one card per talk, titles large, by folder; `feed.xml` |
| `/about/` | `prose` | |

Feeds: `/baras/feed.xml`, one per chapter page, Ve'ateh Tetzaveh and talks (17). Artwork: `assets/podcast.png`.

## Draft, for owner review

- `content/about.en.md`, `content/about.he.md`: the short bio, from what the catalog shows only (no first name or biography is in the data).
- The talk group labels in `site.json` and the feed titles; `assets/podcast.png`.

## Not done

- Exact-duplicate files are hidden on the pages but still counted in the selection and registry (REQUESTS.md).
