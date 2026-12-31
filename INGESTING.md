# Ingesting a new source

How the owner wants a new source (a site, a Drive, a channel) brought into the archive. Learned from the chasidut.net ingest (2026-12-16 to 2026-12-18, `chasidut/`); the owner's decisions are dated. AGENTS.md's rules (data first, layout, size limits) apply throughout; this is the order of work and the choices already made.

Worked example for every step: [`chasidut/`](chasidut/README.md) (survey, overlap, audio checks, R2 copy, layout map, resync), with [`mgourarie/`](mgourarie/README.md) and [`gurari/`](gurari/README.md) for smaller single-teacher sources.

**A source the owner already runs as a project of its own**, with its own data published as a package, is not ingested this way. It is **linked**: no survey, no overlap check, no copy to R2 (owner, 2026-12-28: "I think no need for a full data ingest when I own both data sources"). [linked/README.md](linked/README.md) has the steps; sections 5 and 6 below still apply. Examples: [`emunas/`](emunas/README.md), and [`shaarhayichud/`](shaarhayichud/README.md), which has a mini-site.

## 1. Survey and catalog (metadata only)

- Start with what the site is and how to enumerate **everything** (listings, categories, id probing). Use at least two routes that must agree, and say in the doc whether they did.
- Build a full metadata catalog in a new top-level project: `data/` shards, `raw/README.md` recapture rules, `scripts/`, `docs/survey.md`. No media bodies at this stage. HEAD requests for sizes are fine.
- Be polite: about 3 requests a second or less, backoff, resumable, a generic User-Agent, and nothing identifying the owner.
- Captured content is untrusted third-party data.

## 2. "What does it have that we don't, and how much?"

The owner's first question about any source. Answer it in items **and hours**, by teacher and by category.

- **Metadata overlap first:** file size (a copy re-tagged by otzer is the source file plus about 4.3 KB of ID3), duration, speaker. Always run a **shifted-offset control** to count chance hits, and report the estimate with a range, not a point.
- **Then confirm by audio** before acting on it (owner, 2026-12-17: "confirm overlap first"):
  - **Sample first:** a stratified random sample with a fixed seed, recorded in the data.
  - **Then a full pass** where the sample leaves the range wide.
  - **Method:** envelope cross-correlation (mgourarie's), same if r ≥ 0.7 and different if r < 0.4, calibrated on known-different pairs from the same speaker.
- **HM (chassidus.com / heichalapp) copies** (owner, 2026-12-17):
  - they start with Heichal Menachem's own spoken intro, about 3.8 s;
  - they are often re-trimmed at the start or end, and sometimes cut in the middle.
  
  So never compare HM audio from t = 0, never treat a duration difference alone as "different", and use offset-tolerant, multi-window matching. Report how each matched HM copy differs from the source (intro, head and tail trim, cuts), because that tells which copy is the better original.
- **One evening, split differently** (owner, 2026-12-21): one source has a farbrengen or class in parts, another has it whole. When the speaker, the occasion and year (the `event`) and the title agree, and the parts' summed length matches the whole, they are the same recording: a "no brainer", no listening needed. Pair the parts with the whole as duplicates, with a method that says so, and report the length difference. Item-to-item matching (length, audio) never finds these, because no single part is as long as the whole. The rule is `event_parts` (unified `scripts/pairing.py` `event_pairs`, sums within 5%; applied by chasidut's and ytchassidus's `archive_ids.py`; [unified/docs/pairing.md](unified/docs/pairing.md)): a new source's `archive_ids` calls it the same way. One part against one part of the same event and length counts too (owner, 2026-12-21). Groups 5–10% apart, and events the owner left open, stay unpaired and are listed in `archive_ids.json` `event_parts.to_settle`, to settle later, e.g. with transcripts. **Then check every group by audio** (owner, 2026-12-22: audio evidence over metadata): `chasidut/scripts/event_audio.py` searches windows of each file across the whole of the other side's files (calibrated on known-same and known-different pairs: a match counts only when its neighbours land at the same offset) and writes a verdict per group; `same` pairs a group whatever its lengths (method `event_audio`), `partial` pairs the copies the other side contains, `different` never pairs (not the same recording; it may be the same evening on another device), `unclear` changes nothing. A new source's groups go through it the same way, and so does every speaker, day and year two sources both have, whatever the lengths (`event_day`): never decide one from its dates. Parts against one whole are what the older one-file-to-one-file checks get wrong: they found two such groups different that are the same recording.
- **The longer version is the main one** (owner, 2026-12-22): when the audio shows two versions are the same recording and the one we would treat as the copy holds audio the main one lacks, "pair them and make the longer version the main one".
  - Longer means it holds the other's audio whole, plus more. If each side has a stretch the other lacks, both stay listed.
  - Only what is inside it joins it: another part of the evening stays as it is.
  - The choice is in the data (`main_method` `event_audio_longer`); the main row keeps the useful fields the copy had (`from_contained_copy`), and the copy stays linked and playable.
  - First check whether the extra stretch is a part the other source filed under another speaker (y-2ud's "extra" 17 minutes were HM's part 5, R' Leibel Altein's).
  - It is "yes for now". **TODO, pending transcripts:** see what the extra minutes are. Each case is in `archive_ids.json` `event_parts.to_settle` as `extra_audio`, with the start and end of the stretch.
- Overlap results go into the data (per-item status, method, score), not only into a doc.

## 3. Audio: link first, copy when decided

- If the source's mp3s are good, **linking to them is acceptable for now** (owner, 2026-12-17), as the archive already does for otzer and HM. Check: share alive, bitrate, stubs, and HTTPS (an incomplete certificate chain breaks links from an HTTPS site).
- **When copying to R2** (owner, 2026-12-17):
  - **byte for byte, as is:** no re-encode, no retag (re-encoding 32/64 kbps speech to 96–128 kbps only makes it bigger). This is for audio that is already compressed (mp3, m4a, aac, ogg);
  - **uncompressed and lossless files (WAV, AIFF, FLAC) become an mp3** (owner, 2026-12-24), mono 64 kbps, with `method` `derived_from_wav` and so on: an hour of WAV is often over 300 MB, the mp3 about 29 MB;
  - **no video;**
  - if an item's mp3 is missing but its video is alive, **make an mp3 from the video's audio** and mark it as derived (`method`);
  - **YouTube sources** (owner, 2026-12-18): there is no mp3, so R2 gets an mp3 derived from the video's audio stream, **mono 64 kbps** (`method` `derived_from_youtube_audio`), under the source's own root (`ytchassidus/`); copies the audio confirms as already in R2 (chasidut.net items) are not uploaded again;
  - **never YouTube's machine dub** (owner, 2026-12-30): YouTube adds dubs in other languages to some videos, and yt-dlp's "best audio" can be one. Every script that downloads YouTube audio, and every command written in a doc, takes the original track or flags the video: use `ytchassidus/scripts/yt_track.py` ([the rule](ytchassidus/docs/archive-ingest.md#dubbed-tracks));
  - copy everything live, including items already matched elsewhere: the matches are not 100% right, and the extra is small.
- Hash every file and check it after upload. Make the copy resumable, with a manifest in R2 as well as locally, so a fresh clone can resume.
- Credentials live in an env file outside the repository (drive-sync's `r2.env` pattern). Never commit them, print them, or put them on a command line.

## 4. R2 layout: readable folders, our own structure

Owner, 2026-12-17: "I like folders and file names."

- **Root prefix:** one per source, chosen by the owner (`chasidutnet/`).
- **Folders and file names:** readable, in English or simplified transliteration, ASCII only. The structure is **ours**, built from data fields (speaker → work → section → series → file), not copied from the source's taxonomy.
- **The map:** a committed map from source id to key, in the data (`chasidut/data/r2_layout/`, `ytchassidus/data/r2_layout/`). Keys are **stable**: once assigned, a key changes only through a deliberate relayout with a new layout version. Sites and pipelines read the key from the data, never build it.
- **File names:** keep the source id in the file name (`... (<id>).mp3`). It makes names unique and traceable.
- **Staging:** flat staging keys are fine while the map is being built. Move the files later with a server-side copy (no re-download), checked before the old object is deleted, after a dry run.

## 5. Into the data and the sites

- The new source enters through the established pattern: its derived facts sit in its own committed `data/`, with method columns, and the sites' data build joins them. Duplicates of otzer/HM recordings cluster with them.
- **Structure from the source's taxonomy first:** map categories and subcategories to sids through hand-editable tables. The title classifier is only the fallback.
- **Flag, don't drop:** stubs, "deleted" items and items that disappear from the source stay in the data with a status.
- **Fix data gaps upstream** when a site needs a field: grouping, part numbers, dates, language. Never in the site.

### The data points every recording needs

Owner, 2026-12-17: these fields matter. On chasidut.net the first pass left many of them empty. Nine mini-site replans then had to wait on them before building. A row can reach the archive with only a title and a speaker, but no site can organize it.

So at ingest, aim for every field below. Then put a **coverage table** (rows and hours with the field, by speaker) in the project's ingest doc before calling the ingest done. Each field derived from text carries its `*_method`.

| Field | What it is | Pitfalls seen |
|---|---|---|
| **Speaker** | who teaches; when a name can't be matched to an archive speaker, keep it as `speaker_name`, and give a full name a row in the source's new-speakers table (2026-12-30). A class that names two or more: the first is the speaker, the others `co_speakers` | Site-wide uploader accounts post for many teachers, so an uploader is not a speaker. File names carry a teacher's name forward from the previous upload code (HM mr494, mr504, mr508). Check part lengths, bitrate and where the source files it before trusting a name. |
| **Spoken language** | Hebrew, Yiddish or English, per recording | Decide it per series, and check it by audio where unstated. Don't infer it from the teacher's usual language: many teach in two. **Every class must have one, and only a niggun has none** (owner, 2026-12-30): what is left after the audio and the transcripts gets a marked estimate from `transcripts/scripts/settle_open.py`, replaced once there is a transcript. The sites' build fails on a playable class with none. A language-organized site drops rows that have none. |
| **Date taught** (`taught_year`, full date where known) | when the class was given | Keep it separate from the **upload date** and from the **year of the text** (the `year` facet: "שנת תשעט" in a title is usually the class year). A farbrengen's `year` is the year it was held. Two-letter years ("סט") need a rule and a method. |
| **Work → section → piece** | sefer, then chapter or parsha, then the maamar or sicha (ד"ה) | A parsha alone is not enough: maamar pages need `piece_sid`. Hemshech classes need the maamar they study (`hemshech_*`). Classes filed under the wrong parsha exist; check them. Before minting a new piece, match spelling variants (final ה/ת, a cut word, two words as one) and the same opening in a neighbouring section or holiday, or you mint duplicates of existing maamarim (11 merged on chasidut.net). A class on Derech Mitzvosecha needs its mitzvah: `python3 -I unified/scripts/test_named_mitzva.py` lists those without one. |
| **Series, part and order** | the class run, part number, `series_pos` | Upload order is not teaching order. Repeated part numbers mean two runs or two evenings. |
| **Course and pass** | what a reader would call a course; one run through a work in one year | A source's category or subcategory is often **not** a course (one chapter, one occasion, one month). Record the series' `shape` (course, section, topic, occasion, recurring, collection), and record passes for yearly cycles. |
| **Genre** | maamar, sicha, farbrengen, halacha, daily, … | Map it from categories. A "maamarim" category with no `genre:maamar` sends classes to the wrong band. |
| **Occasion and event** | calendar day (`cal`), and for a farbrengen one `event` (speaker + occasion + year + evening) | Rows with no speaker must not merge different speakers into one event. Split an event when a part number repeats. Don't copy a source's event key onto another source's copy: it lands on one part of an evening with that source's year. |
| **Duplicates** | `canonical` and tier, against otzer, HM and every other source | Confirm by audio (§2). Length matches alone are chance-level, so always run a control. |
| **Status** | stub, deleted, missing from source | Flag it, don't drop it (above). |
| **Audio** | link or R2 key, duration, bitrate, `method` (as-is or derived from video) | Record where it plays today and where it will play. |

When a mini-site replan or judge finds a field missing, add the gap to this table's "Pitfalls" so the next ingest gets it the first time.

### Every place that names the sources

The counts on the sites come from the data; the words around them have to be told about a new source. This is part of the ingest, not a follow-up (owner, 2026-12-22, after the @chassidus channel went in and pages still said "three public archives").

1. **Name it once** in `sites/packages/data/src/sources.ts` (`SOURCES`: English and Hebrew name, address, public or students' archive). The landing page (hero, About, footer), the archive's home and about pages, and the collection index write their lists from it and from `manifest.json` `counts.by_src`. Don't write a list of sources, or a number of them, into those pages by hand.
2. **Label it** in the short-label maps. The first three don't compile until you do: `apps/archive/src/build/strings.ts` `SRC_NAMES`, Explore's `views/browse/model.ts` `SRCS` (the source filter) and `views/voices/model.ts` `SRC`; then `minisites/framework/shared/i18n.ts` `src…` with `build/layout.ts` `SRC_KEY` (the mini-site footers).
3. **Give it a section on `/sources`** (`apps/archive/src/pages/sources.ts`): what it is, and its tree or a link to its recordings in Explore. If its copies of recordings already here should be counted in the landing page's "The same recording, twice", add it to `COPY_SRCS` in `apps/home/src/model.ts`.
4. **Edit the about page of every mini-site that shows it**, `minisites/sites/<slug>/content/about.en.md` and `about.he.md`. These are written by hand, because they say what each source gives that site. Pinned sites that don't show it stay as they are.
5. **Read the mini-sites' own text for lines the new rows make false.** `grep -rn "chasidut.net\|Heichal Menachem" sites/minisites/sites/*/modules sites/minisites/sites/*/site.json` finds them. The channel broke two: "all in Hebrew, from Otzar HaChassidus" (baruch-wilhelm), and a "From Heichal Menachem" heading that caught every row with no chasidut.net upload date (reb-sholom-ber). No check finds these.
6. **Docs:** the source's row in the root `README.md`, and the list of inputs at the top of `sites/README.md`.
7. **Run `npm run build && npm run check:sources`** in `sites/` (CI runs the check too). It lists every page in 1, 3 and 4 that leaves the source out. A new source also needs its pattern in `sites/test/sources.ts` `NAMED`; the check stops and says so until it has one.

In Hebrew, put U+200E before a handle such as `@chassidus`, or the @ lands on the wrong side.

## 6. Speakers and mini-sites after a big ingest

- **Is any new "speaker" really the Rebbe?** (owner, 2026-12-24; AGENTS.md "The Rebbe is not one of the speakers") A source may file his sichos under a program, album or channel name, as HM did with Sicha Yomi. Look at every new speaker name that isn't a person's. His own recordings go to speaker 87; if they need a page of their own, give the row `role` `rebbe_collection`. `role` is a hand table (`unified/scripts/speakers.py` `ROLES`, keyed by HM author id: extend it for a row from another source), and **a row nobody set comes out as `teacher`**, which ranks and counts him among the teachers again.
- **Speakers newly over 300 h** (AGENTS.md "Speaker mini-sites"; 250 h until 2026-12-21): the owner leans towards a site for everyone over the line, **unless there's a good reason not to** (owner, 2026-12-18):
  - another site already is effectively theirs;
  - one narrow body that a topic site shows whole;
  - the margin is duplicates or misattribution;
  - too little structure to beat the archive's speaker page.
  
  Being only just over the line is not a reason.
- **Process:** one judge per speaker (read-only, verdict plus site sketch). Then one builder per approved speaker. Verdicts go in `sites/docs/minisites/speaker-review.md`.
- **An existing site that grows a lot** (owner, 2026-12-18; R' Chaim Shalom: 1,555 → about 8,000 rows): **replan it.** Keep what works, add what's new, or take a fresh look when the new data calls for it. Plan in the site's doc, with a short list of owner decisions, before building.
- **Judges' data errors:** a judge often finds duplicates or misattributions that affect other speakers too. Fix them in the pipeline, archive-wide.

## 7. Plan for the resync

Updates run through [`resync/`](resync/README.md) and its `/resync` skill, which decide what is due and how often. **Add the new source to `resync/sources.json`.** Assume a resync starts from a fresh clone (`raw/` captures will be gone). Before calling an ingest done:

- an incremental update that uses the **committed data** as its baseline (new ids, removed or moved items, edited rows, replaced media);
- a committed `data/sync_state.json` with the scrape point every source shares (below), plus first and last seen dates per item;
- audio checks and uploads that handle only what's new;
- a runbook (`docs/resync.md`) with commands, cost and how to verify. Its last data step, for every source, is `python3 -I unified/scripts/class_names.py`, which names the classes of repeated series ([unified/docs/class-names.md](unified/docs/class-names.md)). Worked example: [`chasidut/docs/resync.md`](chasidut/docs/resync.md).

### Scrape points by source

Every source project has `data/sync_state.json` with two keys in the same form (added 2026-12-20):

- `last_capture`: the UTC time (ISO 8601) of the newest capture that listed the whole catalog (`kind` `full` or `update`), or its day where only the day is known.
- `captures`: one entry per capture, oldest first: `captured`, `kind` (`full`, `update`, or `partial` for some fields or some items, which does not move `last_capture`), `what`, and `source` (where the time comes from).

To ask "until when could the archive hold a copy of something?", take the newest `last_capture` of the sources being compared. Today that is chasidut's 2026-12-17T21:16:44Z; ytchassidus's audio pass reads it this way (`audio_pass.sources_captured`): a YouTube video uploaded after it is not compared, only uploaded. The oldest is otzer, 2026-12-09.

The writer is `record_capture` in `shards.py` (all four copies are identical); chasidut's `build.py` writes the same two keys from its own `history`. `record_capture` replaces an entry with the same `what` and the same time or day, so a rebuild from the same captures changes nothing. Where a build knows its capture time, the build calls it. Otherwise the file is written by hand, and the project's `data/README.md` gives the one-line command to add a capture after a recapture.

| Project | Source | Last capture | Where the time comes from | Resync method | Gaps |
|---|---|---|---|---|---|
| [chasidut](chasidut/docs/resync.md) | chasidut.net | 2026-12-17T21:16:44Z (update; full 2026-12-17T00:28:36Z) | `build.py` writes it from the run times | Runbook and incremental: `fetch.py update` then `build.py update` (about 10 minutes) | An edit past the listing's cut of the description, a move inside a category, or an mp3 replaced under the same URL needs `--full-lists` or `--recheck-media` |
| [ytchassidus](ytchassidus/docs/resync.md) | YouTube @chassidus | 2026-12-18T00:10:59Z | `last_capture`, `captures` and its own `syncs` list (`build.py` writes them) | Runbook + incremental (`fetch.py update`, `build.py update`; `ytchassidus/docs/resync.md`) | Watch pages are read once per video (audio pass, `meta_pass.py`); a later description edit is not looked for |
| [yoelchazara](yoelchazara/docs/resync.md) | otzar-reb-yoel's chazaras: a podcast feed, a Google Drive folder, the index's bucket | 2026-12-23T12:14:09Z | `catalog.py` (the newest capture's time) | Runbook and incremental: `fetch.py` lists everything again (about 10 minutes) and downloads only files not compared yet or of another size | An episode replaced under the same address needs its old comparison deleted by hand. The podcast is active; the Drive has not changed since 2014 |
| [gurari](gurari/data/README.md) | Google Drive | 2026-12-11 (day only, before 00:41 UTC) | `build_catalog.py` (the crawl's `crawled_at`). Earlier entries by hand from `raw/SHA256SUMS` and `data/audio/sync_log.csv` | Incremental command: `drive-sync/scripts/sync.py --project gurari` re-crawls the Drive (minutes) and transfers only what changed ([sync.md](drive-sync/docs/sync.md)) | The 2026-12-11 recapture rebuilt the catalog only, so the R2 copy is from the 2026-12-10 sync runs. `sync_log.csv` has no crawl time, and catalog rows have no first or last seen date |
| [baras](baras/data/README.md) | Google Drive | 2026-12-11 (day only, before 00:41 UTC) | as gurari | Incremental command, as gurari | As gurari. The newest Drive modified date is 2021-06-01 |
| [mayonei](mayonei/docs/resync.md) | Google Drive and YouTube @mayonaiyisroel | 2026-12-24T21:09:04Z | `source_catalog.py` (the crawl's `crawled_at`, and the channel's listing) | Runbook and incremental: `drive-sync/scripts/sync.py --project mayonei` transfers only what is new; then the channel with `ytchassidus/scripts/ --project mayonei` | Both are active (newest files December 2026) |
| [heichalmonsey](heichalmonsey/docs/resync.md) | Google Drive and YouTube @heichalmenachemmonsey | 2026-12-31T01:51:06Z (Drive; channel 2026-12-24) | `source_catalog.py` (the crawl's `crawled_at`, and the channel's listing) | Runbook and incremental: `drive-sync/scripts/sync.py --project heichalmonsey` transfers only what is new; then the channel with `ytchassidus/scripts/ --project heichalmonsey` | Both are active (newest files December 2026) |
| [alperowitz](alperowitz/docs/resync.md) | two Google Drives | 2026-12-24T14:04:21Z | `source_catalog.py` (the crawl's `crawled_at`) | Runbook and incremental: `drive-sync/scripts/sync.py --project alperowitz` transfers only what is new | Looks dormant: the classes were all uploaded in April 2023, the newest farbrengen in May 2025 |
| [klyne](klyne/docs/resync.md) | Google Drive, two folders | 2026-12-24T22:28:39Z | `source_catalog.py` (the crawl's `crawled_at`) | Runbook and incremental: `drive-sync/scripts/sync.py --project klyne` transfers only what is new | Active (newest file December 2026) |
| [greenwald](greenwald/docs/resync.md) | Google Drive | 2026-12-24T21:18:21Z | `source_catalog.py` (the crawl's `crawled_at`) | Runbook and incremental: `drive-sync/scripts/sync.py --project greenwald` transfers only what is new | Looks dormant: the newest file is from January 2020 |
| [kaplan](kaplan/docs/resync.md) | Google Drive, not public | 2026-12-24T22:06:07Z | `source_catalog.py` (the crawl's `crawled_at`) | Runbook and incremental: `drive-sync/scripts/sync.py --project kaplan`, only on a computer where the folder is mounted | Active (newest file July 2026) |
| [dalfin](dalfin/docs/resync.md) | YouTube @rabbidalfin2301 | 2026-12-24T21:26:33Z | `source_catalog.py` (the channel's listing) | Runbook and incremental: `ytchassidus/scripts/ --project dalfin`; only videos with an `include` decision are downloaded | Active. New videos wait for a decision (`data/youtube/to_review.json`) |
| [emunas](emunas/docs/ingest.md) | online, app-data.emunas.com | every build of the sites | nothing is kept | Nothing to run: `sites.yml` reads the newest, and `notes-publish.yml` looks every night for something new | Not scraped, so it has no `sync_state.json`. The committed rows can be older than the live ones |
| [shaarhayichud](shaarhayichud/docs/ingest.md) | online, www.shaarhayichudresources.com/data/v1 | every build of the sites | nothing is kept | Nothing to run: `sites.yml` reads the newest, and `notes-publish.yml` looks every night for something new | Not scraped, so it has no `sync_state.json`. The committed rows can be older than the live ones. A new series is taken by hand |
| [mgourarie](mgourarie/data/README.md) | t.me/mgourarie | 2026-12-16 (day only) | By hand, from `raw/README.md` | Full recapture only: the owner downloads the channel again with a Telegram client. A new message needs a `structure.json` entry first | No time of day. The newest post was 2022-01-23, so the channel looks dormant |
| [zichronos](zichronos/data/README.md) | zichronos.app | 2026-12-14 (day only) | `build.py` (the `episodes.json` fetch time); the first entry by hand from `summary.json` | Full recapture only, but cheap: 5 requests for the whole catalog, plus 916 audio HEADs (about 50 minutes) | No first or last seen per item. The site is active (newest `feed_date` 2026-12-09) |
| [otzer](otzer/data/README.md) | otzerhachassidus.com | 2026-12-09 (day only) | By hand, from `raw/README.md`. The REST pages carry no time, so no build can write it | Full recapture only: about 4 hours at 1 request a second, and the class listing needs a browser for the cookie gate | No incremental path, though the REST media listing is sorted by id and reports `X-WP-Total`. The O5 date-tag pass of 2026-12-14 (partial) listed the same 10,290 media ids. Newest upload 2025-12-09 |
| [chassidus](chassidus/docs/resync.md) | chassidus.com (HM) | 2026-12-31T02:49:18Z (update; full 2026-12-09T23:32:15Z) | `build_catalog.py` (an update's start; for a full capture `curated.json` `captured_at['cache-version@end']`) | Runbook and incremental: `fetch_catalog.py update` then `build_catalog.py update` (about 3,800 requests, 32 minutes), then `unified/` | An edit or a removal of an item more than 500 ids old is seen when the sweep reaches it, within about a year; a full recapture (49,000 requests, 7 hours) once a year closes the rest. New classes are not compared by audio with chasidut.net, @chassidus and the Drives |
| [chabadorg](chabadorg/data/README.md) | chabad.org Torah Texts | 2026-12-11T01:22:59Z | `build.py` (newest `fetched` of `nodes/`) | Full recapture only: 18 requests | Text metadata, not audio, so little reason to resync |
| [chabadlibrary](chabadlibrary/data/README.md) | chabadlibrary.org | 2026-12-11T01:22:30Z (trees; first pages until 02:54:50Z, partial) | `build.py` (newest `fetched` of `nodes/` and `openings/`) | Full recapture only: 664 requests | Text metadata, not audio |
| [hebrewbooks](hebrewbooks/data/README.md) | hebrewbooks.org | 2026-12-11 (day only; 01:06–01:09 UTC) | By hand, from `raw/README.md` | None needed: a printed table of contents does not change | Any wider capture needs the site's written permission |

`unified/` captures nothing (it reads the other projects' committed data), and `sites/`, `drive-sync/` and `downloader/` are tools, so they have no scrape point.
