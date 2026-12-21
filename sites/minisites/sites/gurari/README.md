# gurari: Reb Moshe Eliyohu Gourarie (MS12)

The archive of his classes his students keep, at `/gurari/` (spec: `sites/docs/minisites/gurari.md`). Built with
`npm run build:mini -- --site gurari` from `sites/`; checks: `node minisites/sites/gurari/test/check.mjs [--shots]`
(links, `outbound.json`, the podcast feeds through `test/feeds.py`) and `test/play.mjs <paths>` (plays, seeks, resumes from R2).

## Selection

`{"sources": ["gurari"], "include_copies": true, "src": "gurari"}`: every gurari file in the data, copies of HM
items included, so each plays its R2 file. **669** files, 487 h (spec [V] 669 / 487.1 h). Three exact duplicates
(the same file twice in a folder; the data marks them, `teacher.duplicate_of`) are left out of the lists and feeds (`modules/lib.ts` `copies`), so the pages list 666.

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | hero, continue, doors (New, Tanya, Maamarim), the collections in a Yiddish and an English row, the latest classes by upload date, the site podcast feed, "also on Heichal Menachem" |
| `/new/`, `/new/<year>/` | `site:new` | classes by the day they went up on Drive (`teacher.drive_modified_at`), newest first, with the recording date where known. Over 400 classes, so `/new/` is an outline of the years they were added (counts linking `/new/<year>/`); a year page lists that year by month, with language chips |
| `/tanya/`, `/tanya/:book/` | `site:tanya` | each part of Tanya as a chapter × Yiddish / English table; per part, the two languages in columns |
| `/maamarim/` | `site:maamarim` | maamarim by ד"ה and year, then sefarim and hemshechim; tracks marked, switch where both exist |
| `/c/:collection/` | `site:collection` | a Drive collection's folders as a register (slugs and labels in this route's params) |
| `/s/:series/` | `site:series` | one folder in natural part order, shiur number in a circle, `part_ref` beside it, gaps, the עיון/גירסא switch, download, `feed.xml` |
| `/about/` | `prose` | |

Podcast feeds (RSS 2.0 with iTunes tags, enclosures on `chassidus.torahlearningtools.com`): `/gurari/feed.xml` and
`/gurari/s/<id>/feed.xml` per folder (93). Artwork: `assets/podcast.png` (1400 × 1400), written to `/gurari/podcast.png`. Feeds are written with the framework's `ctx.file`; the site feed is in every page's head (`ctx.alternate`).
The modules are shared with `baras` (which imports `modules/lib.ts`, `home.ts`, `series.ts`).

## Draft, for owner review

- `content/about.en.md`, `content/about.he.md`: the teacher's short bio, written from what the catalog shows only.
- The collection labels and subtitles in `site.json` (`/c/:collection/` params) and the podcast titles and descriptions.
- `assets/podcast.png`, the feed artwork.

## Not done

- Upload dates: `/new/`, the home's latest classes and the site feed (order and `pubDate`) use `teacher.drive_modified_at`. The 98 files whose catalog date is 2026-03-09/10 were re-uploaded in one sweep and count as undated (they follow in course order in the feed; their `pubDate` falls back to the recording date). Baras has no Drive time: its feeds keep the recording date.
- A link to each original Drive *folder* (the data has file ids only; every row links to its file).
- Catalog flags (the spec's "rows with open flags are marked"): not in the contract; only the audio warnings are.
