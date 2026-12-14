# zichronos.app: how the site is built, and what it exposes

Surveyed 2026-12-14. Everything here was read from the site's own files (home page HTML, `/app.js`, `/episodes.json`, `/subjects.json`, `/manifest.webmanifest`); the recapture rules are in [../raw/README.md](../raw/README.md).

## The site

"Zichronos of the Rebbe" (זכרונות פון רבי'ן): stories and insights of the Rebbe told by Rabbi Michoel A. Seligson. The page says the recordings "began on 12 Tishrei 5778 (late 2017) and, B"H, now number more than 1,200". It is a small static single-page app on Cloudflare:

- `/` (and every other address) serves the same ~8 KB HTML shell; `/app.js` (~51 KB, one hand-written file, no framework, no bundler) renders all pages client-side. There is no robots.txt: `/robots.txt` answers 200 with the same HTML shell (the SPA fallback), so there are no crawl rules to respect beyond being gentle. No sitemap.
- **Two JSON files are the whole API**, both fetched by app.js with `cache: 'no-cache'`:
  - `/episodes.json` (≈598 KB, `cache-control: public, max-age=60`): an array of 916 recording objects.
  - `/subjects.json` (≈27 KB): an array of 237 subjects of "Rabbi Seligson's own index of the recordings".
- No per-recording endpoint, no transcripts, no Hebrew-date fields beyond two hand-set `month`/`day`, no recording dates. The only other request app.js makes is a POST of the "Report a mistake" form (not touched).
- Audio comes from three hosts: `anchor.fm` play URLs (497; the Spotify for Podcasters feed, which redirect to `d3ctxlq1ktw2nl.cloudfront.net`), `audio.zichronos.app` (418; the site's own files: `en/`, `he/` folders, `ar-`, `en-`, `he-`, `join-` ids), and one `traffic.megaphone.fm` URL. The podcast is also on Spotify (show `6uRx00KyjrtUtWzxLKD4uI`) and Apple Podcasts (id `1551212916`); those feeds were not captured.

### Pages (all rendered from the two JSON files)

| Address | What | Built from |
|---|---|---|
| `/` | Hero, "Trending" for today's Hebrew date, "Coming up" this month | hand shelves (`shelf`/`group`/`order`), else title month/day rule |
| `/<n>`, `/<n>-<i>` | One recording; `-<i>` jumps to installment i | `n`, `topics`, `in`/`at`, `desc` |
| `/year`, `/month/<slug>` | "Through the year", Tishrei to Elul; a month lists recordings by day | `monthOf`/`dayOf` on titles (see derived-fields.md) |
| `/subjects` | "By subject": the index, each subject expands to its references | subjects.json |
| `/full`, `/short` | Full recordings (≥ 15 min or with parts) and short clips, A–Z or by time of year | `listing` rule below |
| `/hebrew` | זכרונות בעברית, the Hebrew series | `lang` = `he` |
| `/search?q=` | Searches titles and installment names (not descriptions) | |

## episodes.json: one object per recording

Keys as captured (count of the 916 objects that have each):

| Key | n | Meaning (from app.js and the data) | data column |
|---|---|---|---|
| `id` | 916 | Stable id, unique. See below | `id` |
| `title` | 916 | Title | `title` |
| `date` | 916 | Feed date `YYYY-MM-DD`, `""` for 416 archive files. app.js: "The feed's dates are when a recording was last re-posted for its season, not when it was made, so lists go A to Z or by time of year, never by date." | `feed_date` |
| `dur` | 916 | Seconds | `dur_sec` |
| `url` | 916 | Audio file | `audio_url` |
| `link` | 916 | Spotify for Podcasters episode page, `""` for 416 | `spotify_url` |
| `desc` | 916 | Description (`""` for 123) | `desc` |
| `n` | 916 | Rabbi Seligson's number ("No. N"); `null` for 20 | `n` |
| `in`, `at` | 405 | This piece is also part of full recording number `in`, starting `at` seconds in | `in_n`, `in_id`, `at_sec`, `in_installment` |
| `topics` | 301 | `[{at, t}]`: installments (full) or sections (short) | installments/ |
| `parts` | 215 | Number of installments the site states | `parts` |
| `lang` | 53 | `he` | `lang` |
| `same` | 20 | Same content as recording number `same` (`null` once) | `same_n`, `same_id` |
| `shelf`, `group`, `order` | 10, 4, 4 | Hand-arranged home-page shelf (`chanuka`), its heading and order; `shelf: none` keeps a piece off the seasonal shelf | `shelf`, `shelf_group`, `shelf_order` |
| `voice` | 7 | `rebbe`: the Rebbe's own voice | `voice`, `speaker` |
| `month`, `day` | 2 | Hand-set place in the year (both `tevet`: 3 and 5 Teves) | `year_month_key`, `year_day` (method `source`) |
| `cover` | 1 | Hand-set cover word | `cover` |

Not present in this capture but read by app.js: `coverSub` (kept as `cover_sub`), and `local` (a preview-only local file; not data).

### Ids and numbers

- `id` shapes: `<bytes>-<seconds>` (500, feed items; the first number matches the audio's byte size at posting, e.g. `24459072-873` is 24,459,072 bytes and 873 s; re-hosted files can differ by a few hundred bytes), `ar-<n>` (180, "archive" files on audio.zichronos.app; 171 have `n` equal to the id's number), `en-<n>` (95), `he-<n>` (46), `join-<slug>` (95: recordings the site made by joining installments, e.g. `join-the-car`).
- `n` is the Rabbi's own numbering. 896 objects have one, 880 distinct; numbers reach **1237**, and 717 distinct base numbers appear. Shapes: `155` (707), `795-1` (132: a piece of recording 795), `4-he` (46), `1-he-1` (7), `460a` (4).
- The site treats the **first** object with a number (in file order) as its owner (`byNum`). 15 numbers are held by 2–3 objects (e.g. `724-1` by three postings of the 28 Sivan story); `page_opens_id` records which one the address opens.
- **"More than 1,200 recordings"** matches the highest number (1237), not the count of objects (916) or of listed recordings (492). The numbering has gaps: many numbered recordings are not on the site, or exist only as parts of joined recordings.

### Full, short, pieces and copies (the site's `listing` rule)

app.js lists only objects with neither `in` nor `same`; of those, Hebrew ones go to `/hebrew`, and English ones are **full** if `parts` is set or `dur` ≥ 900 s, else **short**. In the data:

| `listing` | Rows | Hours | |
|---|---|---|---|
| `full` | 228 | 130.9 | listed on /full |
| `short` | 233 | 24.0 | listed on /short |
| `hebrew` | 31 | 20.8 | listed on /hebrew |
| `in_full` | 405 | 67.3 | pieces of a full recording (`in`); each has its own page but is listed through the full one |
| `same_as` | 19 | 7.0 | copies (`same`, no `in`) |
| **all** | **916** | **250.1** | |

The site's own counters agree: "/full" says `228, 15 minutes and up` and "/short" `233, a few minutes each` (computed by the same rule). Listed audio is **175.8 hours**; 250.1 counts the pieces and copies twice.

### Parts

Three source fields describe parts, and they do not always agree:

- `topics` (301 recordings, 1,506 installments) is the real structure: start offsets and names. → installments/.
- `parts` (215) is the stated count. It equals the number of `topics` for 190 and differs for 25 (e.g. `Purim: Part I` says 11, has 6 topics; `1057` says 2, has 5), 2 of which have no topics at all (`602`, `162`). 88 have topics but no `parts` (mostly short recordings with sections).
- `in`/`at` (405 pieces) link a separately posted piece to its full recording. 392 start exactly where an installment of that recording starts, 10 within 20 s, 3 at no installment (`1212` is a 7-second Rebbe clip at 723 s of 581; `668` is 128 s from the nearest start; `602` names itself as its own full recording). → `in_installment`, `piece_ids`.
- Subject labels also state part counts ("5689, overview, 3 parts"); those are the index's text and are kept as `label_parts` (derived), not reconciled.

## subjects.json: Rabbi Seligson's index

`[{s: "14 Kislev", r: [["448", "5689, overview, 3 parts"], …]}, …]`: 237 subjects, 439 references to 331 distinct recording numbers. Every reference resolves to a recording on the site (one, `501-1`, to a number held by two objects). Subject names are unique. A recording can be under several subjects (e.g. `662` under three "Year" subjects for the days of Purim).

The site shows the subjects in the file's order as a flat, searchable list; it does not group them. The file has no kind or calendar fields: `kind`, `month_key`, `day`, `heb_year` in subjects/ are derived from the names (docs/derived-fields.md). By that rule: 26 dates, 21 occasions, 8 months, 17 years, 165 topics.

## What could not be captured

- **Recording dates** (when Rabbi Seligson recorded each), Gregorian or Hebrew: not in any field. `feed_date` is the last re-post date; the anchor/cloudfront URL path holds an upload date (`staging/2026-10-29/…`, with a 0-based month in some, e.g. `2025-0-1`) that is no better. The about text gives only the start (12 Tishrei 5778).
- **Transcripts, summaries beyond `desc`, Hebrew titles**: none (3 titles contain Hebrew letters).
- **The ~300 numbers between 1 and 1237 that are not on the site.**
- **The podcast RSS feeds** (Spotify/anchor, Apple): not captured; they would add the feed's own episode numbers and descriptions but not recording dates.
- The audio itself (by design: only HEAD metadata).
