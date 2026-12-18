# Ingesting a new source

How the owner wants a new source (a site, a Drive, a channel) brought into the archive. Learned from the chasidut.net ingest (2026-12-16 to 2026-12-18, `chasidut/`); the owner's decisions are dated. AGENTS.md's rules (data first, layout, size limits) apply throughout; this is the order of work and the choices already made.

Worked example for every step: [`chasidut/`](chasidut/README.md) (survey, overlap, audio checks, R2 copy, layout map, resync), with [`mgourarie/`](mgourarie/README.md) and [`gurari/`](gurari/README.md) for smaller single-teacher sources.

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
- Overlap results go into the data (per-item status, method, score), not only into a doc.

## 3. Audio: link first, copy when decided

- If the source's mp3s are good, **linking to them is acceptable for now** (owner, 2026-12-17), as the archive already does for otzer and HM. Check: share alive, bitrate, stubs, and HTTPS (an incomplete certificate chain breaks links from an HTTPS site).
- **When copying to R2** (owner, 2026-12-17):
  - **byte for byte, as is:** no re-encode, no retag (re-encoding 32/64 kbps speech to 96–128 kbps only makes it bigger);
  - **no video;**
  - if an item's mp3 is missing but its video is alive, **make an mp3 from the video's audio** and mark it as derived (`method`);
  - copy everything live, including items already matched elsewhere: the matches are not 100% right, and the extra is small.
- Hash every file and check it after upload. Make the copy resumable, with a manifest in R2 as well as locally, so a fresh clone can resume.
- Credentials live in an env file outside the repository (drive-sync's `r2.env` pattern). Never commit them, print them, or put them on a command line.

## 4. R2 layout: readable folders, our own structure

Owner, 2026-12-17: "I like folders and file names."

- **Root prefix:** one per source, chosen by the owner (`chasidutnet/`).
- **Folders and file names:** readable, in English or simplified transliteration, ASCII only. The structure is **ours**, built from data fields (speaker → work → section → series → file), not copied from the source's taxonomy.
- **The map:** a committed map from source id to key, in the data (`chasidut/data/r2_layout/`). Keys are **stable**: once assigned, a key changes only through a deliberate relayout with a new layout version. Sites and pipelines read the key from the data, never build it.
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
| **Speaker** | who teaches; when a name can't be matched to an archive speaker, keep it as `speaker_name` | Site-wide uploader accounts post for many teachers, so an uploader is not a speaker. File names carry a teacher's name forward from the previous upload code (HM mr494, mr504, mr508). Check part lengths, bitrate and where the source files it before trusting a name. |
| **Spoken language** | Hebrew, Yiddish or English, per recording | Decide it per series, and check it by audio where unstated. Never infer it from the teacher's usual language: many teach in two. A language-organized site drops rows that have none. |
| **Date taught** (`taught_year`, full date where known) | when the class was given | Keep it separate from the **upload date** and from the **year of the text** (the `year` facet: "שנת תשעט" in a title is usually the class year). A farbrengen's `year` is the year it was held. Two-letter years ("סט") need a rule and a method. |
| **Work → section → piece** | sefer, then chapter or parsha, then the maamar or sicha (ד"ה) | A parsha alone is not enough: maamar pages need `piece_sid`. Hemshech classes need the maamar they study (`hemshech_*`). Classes filed under the wrong parsha exist; check them. Before minting a new piece, match spelling variants (final ה/ת, a cut word, two words as one) and the same opening in a neighbouring section or holiday, or you mint duplicates of existing maamarim (11 merged on chasidut.net). |
| **Series, part and order** | the class run, part number, `series_pos` | Upload order is not teaching order. Repeated part numbers mean two runs or two evenings. |
| **Course and pass** | what a reader would call a course; one run through a work in one year | A source's category or subcategory is often **not** a course (one chapter, one occasion, one month). Record the series' `shape` (course, section, topic, occasion, recurring, collection), and record passes for yearly cycles. |
| **Genre** | maamar, sicha, farbrengen, halacha, daily, … | Map it from categories. A "maamarim" category with no `genre:maamar` sends classes to the wrong band. |
| **Occasion and event** | calendar day (`cal`), and for a farbrengen one `event` (speaker + occasion + year + evening) | Rows with no speaker must not merge different speakers into one event. Split an event when a part number repeats. Don't copy a source's event key onto another source's copy: it lands on one part of an evening with that source's year. |
| **Duplicates** | `canonical` and tier, against otzer, HM and every other source | Confirm by audio (§2). Length matches alone are chance-level, so always run a control. |
| **Status** | stub, deleted, missing from source | Flag it, don't drop it (above). |
| **Audio** | link or R2 key, duration, bitrate, `method` (as-is or derived from video) | Record where it plays today and where it will play. |

When a mini-site replan or judge finds a field missing, add the gap to this table's "Pitfalls" so the next ingest gets it the first time.

## 6. Speakers and mini-sites after a big ingest

- **Speakers newly over 250 h** (AGENTS.md "Speaker mini-sites"): the owner leans towards a site for everyone over 250 h, **unless there's a good reason not to** (owner, 2026-12-18):
  - another site already is effectively theirs;
  - one narrow body that a topic site shows whole;
  - the margin is duplicates or misattribution;
  - too little structure to beat the archive's speaker page.
  
  Being only just over the line is not a reason.
- **Process:** one judge per speaker (read-only, verdict plus site sketch). Then one builder per approved speaker. Verdicts go in `sites/docs/minisites/speaker-review.md`.
- **An existing site that grows a lot** (owner, 2026-12-18; R' Chaim Shalom: 1,555 → about 8,000 rows): **replan it.** Keep what works, add what's new, or take a fresh look when the new data calls for it. Plan in the site's doc, with a short list of owner decisions, before building.
- **Judges' data errors:** a judge often finds duplicates or misattributions that affect other speakers too. Fix them in the pipeline, archive-wide.

## 7. Plan for the resync

Assume the owner will resync in about 6 months, from a fresh clone (`raw/` captures will be gone). Before calling an ingest done:

- an incremental update that uses the **committed data** as its baseline (new ids, removed or moved items, edited rows, replaced media);
- a committed `sync_state.json`, plus first and last seen dates per item;
- audio checks and uploads that handle only what's new;
- a runbook (`docs/resync.md`) with commands, cost and how to verify. Worked example: [`chasidut/docs/resync.md`](chasidut/docs/resync.md).
