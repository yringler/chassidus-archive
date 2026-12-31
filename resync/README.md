# resync: keeping the sources up to date

Tooling, not an archive. It answers three questions the same way every time: which sources are due, what is new in them, and how often each deserves a look. The ingest itself is each project's own `docs/resync.md`.

| If you need… | Open |
|---|---|
| To run an update | the `/resync` skill, [`.claude/skills/resync/SKILL.md`](../.claude/skills/resync/SKILL.md) |
| Which source is on which track, where it runs | [`sources.json`](sources.json) |
| What every check found | `data/checks/<source>.jsonl` ([data/README.md](data/README.md)) |
| What happens to a new class's words: transcript, copies, sefer, facts | [docs/listen.md](docs/listen.md) |
| The tool | `python3 resync/scripts/resync.py status`, `check`, `plan`, `tracks`; tests in `scripts/test_resync.py`. `scripts/listen.py` for the transcripts, tests in `scripts/test_listen.py` |

## Two steps: look, then fetch

- **A check** reads a source's listing and compares it with the committed data. It downloads no audio and changes no data. All 15 sources that can be checked from the cloud take about 75 seconds together, YouTube included.
- **An ingest** downloads, compares, uploads and rebuilds. It runs only where a check found something.

So a run costs almost nothing when nothing is new, and the Mac is needed only for downloads.

## The three tracks

| Track | Sources, 2026-12-31 |
|---|---|
| **2 weeks** (cloud) | chassidus.com; the Mayonei, Heichal Monsey and Klyne Drives |
| **2 months** | Gurari Drive (cloud). On the Mac: chasidut.net, Zichronos, the Reb Yoel podcast, the Kaplan Drive, and the four YouTube channels |
| **yearly** | Otzer; the Alperowitz, Greenwald and Baras Drives; the mgourarie Telegram channel (the owner looks) |

**The measure is how often a look would have found something**, not how many files there are. Half of Gurari's year arrived in two days: many files, but only 2 useful fortnights. The last six months are cut into 13 fortnights and the last year into 6 two-month windows, and `resync.py tracks` counts the windows with at least one item **the archive did not already have**. Copies do not count. That is how a channel that repeats its own Drive earns fewer visits: Mayonei's channel posts every week, but only 1 of 13 fortnights had a video that was not already here.

| Source | Fortnights with something new (of 13) | Two-month windows (of 6) |
|---|---|---|
| chassidus.com | 13 | 6 |
| Heichal Monsey Drive | 13 | 6 |
| Mayonei Drive | 12 | 6 |
| Klyne Drive | 8 | 6 |
| Gurari Drive | 2 | 4 |
| YouTube @chassidus | 13 | 6 |
| Zichronos | 12 | 6 |
| chasidut.net | 11 | 6 |
| YouTube Dalfin | 7 | 6 |
| Reb Yoel podcast | 6 | 6 |
| YouTube Heichal Monsey | 3 | 5 |
| YouTube Mayonei | 1 | 5 |
| Kaplan Drive | 1 | 1 |
| Otzer, Alperowitz, Greenwald, Baras | 0 | 0 |

### Moving between tracks

| Move | When |
|---|---|
| up to **2 weeks** | something new in 7 or more of the last 13 fortnights, and it runs in the cloud |
| down to **2 months** | fewer than 5 of 13. At 5 or 6 a source stays where it is, so it does not flip back and forth |
| down to **yearly** | nothing new for a whole year |
| up from **yearly** | one new item is enough |

- One step down at a time; up goes straight to where it belongs.
- **The Mac's sources are never on 2 weeks.** They need the Mac, a slow pace (YouTube blocks fast readers) and sometimes the owner. Waiting loses little: a channel's videos stay up. Two months of @chassidus is about 200 videos, one to two hours.
- **The Mac's sources go together:** when one is due, those due within 3 weeks come along.
- To hold a source on a track whatever the numbers say, give it `"pin": "the reason"` in `sources.json`.
- The numbers are in `sources.json` `rules`; they were chosen from the table above, where the sources fall clearly to one side or the other.

### When a source is due

The clock starts when the data was last known to be complete: the last ingest, or a later check that found nothing. A check that finds something does not restart it, so a source stays due until its ingest has run, and looking early (`check --all`) never postpones anything.

## The schedule

One recurring run every two weeks, in the cloud, with the prompt `/resync`. It finds out what is due, so the same run does the fortnightly, two-monthly and yearly work. No second schedule is needed. About every fourth run asks for the Mac.

**Order within a run:** cloud, then Mac, then the transcripts (`listen`), then wrap-up, never side by side. New files are compared by audio with what came in before them, and a video whose recording came from a Drive is not downloaded at all.

## The Mac mini

Needed for YouTube audio (YouTube gives a data center a bot check), for chasidut.net (plain HTTP only; the cloud passes only verified HTTPS), and for the Kaplan folder (not public). Once:

1. A clone of this repository that stays there. Its gitignored `raw/` folders save repeated requests.
2. `brew install python ffmpeg node gh`; in the clone, `python3 -m venv ~/resync-venv && ~/resync-venv/bin/pip install boto3 numpy yt-dlp`.
3. The R2 keys in a file outside the repository (`~/r2.env`: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `R2_ENDPOINT`), and a push login for GitHub.
4. Firefox signed in to the throwaway Google account, never the owner's own.
5. Google Drive for desktop with the Kaplan folder mounted, and its path in `drive-sync/work/local.json`.
6. Claude Desktop open, "Let cloud sessions use this computer" on, and the Mac kept awake. As documented on 2026-12-31, a cloud session asks to use the folder and a person allows it, each session: one tap about every two months.

None of this has been run on the Mac yet. The cloud lane has: on 2026-12-31 six new Heichal Monsey files went from the Drive to R2 and into the data from a cloud session (12 minutes, most of it one-time waiting on a host that the cloud cannot reach, since fixed).

## Known gaps

1. **New chassidus.com classes are not compared by audio** with chasidut.net, @chassidus and the Drives: that needs HM's audio, and the update reads only its catalog ([chassidus/docs/resync.md](../chassidus/docs/resync.md#copies-of-what-the-archive-already-has)). A class held from both counts twice until those checks run. Its edits and removals are found by a sweep that takes about a year to go round.
2. **Otzer has no incremental ingest**, which matters little: it added nothing in the last year.
3. **The archive probes are not in R2 yet.** New Drive files and videos are compared with a two-minute stretch of every recording of their teachers. Those stretches (about 25,000) are only on the computer that fetched them, in `drive-sync/work/probes.jsonl`. Run `python drive-sync/scripts/archive_probes.py --push` there once, and every cloud run has them. Without that computer, `archive_probes.py` fetches them again (about 25 GB, over an hour).
4. **Edits and removals.** A check sees new items only. An ingest of a Drive or a channel also sees removals and renames. Once a year run the fuller passes: `fetch.py update --full-lists` for @chassidus and chasidut.net.
5. **Dates.** Drive's date is when a file was last changed. A teacher who touches old files makes them look new and hides when they first came.

The text sources (chabadorg, chabadlibrary, hebrewbooks) are not here: they are metadata of printed books and do not change. `texts/` has its own weekly workflow.
