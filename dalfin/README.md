# Rabbi Chaim Dalfin

The YouTube channel @rabbidalfin2301. There is no Drive.

2,759 videos: 2,385 with a listed length (889 hours) and 374 Shorts, for which YouTube's listing gives no length or date. Listing dates 2019-12-25 to 2026-12-24 (approximate; the oldest are only "7 years ago").

**Selective.** The archive takes the classes that teach Chassidus, the farbrengens, history of chassidim or close to it (owner, 2026-12-24), and his nigunim (owner, 2026-12-27): 1,570 videos in, 1,189 out ([docs/decisions.md](docs/decisions.md)). `sync.json` therefore sets `"allow_list": true`: a video is downloaded only when `data/youtube_decisions/` has a row for it with decision `include`. A video without a decision, as every new one after a resync, is held and listed in `data/youtube/to_review.json`.

**Status, 2026-12-26:** catalog and decisions, and the audio pass: every included video was downloaded and compared by audio. 1,478 (672.6 h) are in R2, 21 (6.8 h) are copies of recordings the archive has and are held (`data/youtube/audio_pass/`, `data/youtube/r2/`; 11 uploads that only partly match a recording wait for the transcripts, [TODO.md](TODO.md)). In the archive's data since 2026-12-26: `data/archive_ids/` (all 1,478 under Rabbi Chaim Dalfin, subjects from the titles and playlists by `data/fields_map.json`), in R2 under `dalfin/audio/Rabbi Chaim Dalfin/<work>/…` (`data/r2_layout/`, [drive-sync/docs/r2-layout.md](../drive-sync/docs/r2-layout.md)). Since 2026-12-27 his daily classes are 34 runs on their maamarim, the Tanya parts have their chapter, and the history talks and farbrengens their topic and day (all but 3 videos have a subject; rules in [drive-sync/docs/source-fields.md](../drive-sync/docs/source-fields.md)). In R2, keys given before that stay (487 under `Uncategorized`). 

**Nigunim, 2026-12-27:** 71 videos (7.3 h), so 1,540 in R2 (9 of the 1,478 were found to be copies and deleted). Downloaded with the owner's Firefox cookies, as he asked, and not compared by audio, also as he asked (`verdict` `not_compared`).

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per video), `youtube/` (the channel's tables), `sync_state.json` |
| `data/archive_ids/`, `data/r2/`, `data/r2_layout/` | The archive's fields per video, where each is in R2, the readable key map ([data/README.md](data/README.md)) |
| [docs/survey.md](docs/survey.md) | The playlists with their counts |
| [docs/decisions.md](docs/decisions.md) | Which videos come in, by what rule |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listings |
| [TODO.md](TODO.md) | Open work: the flagged uploads |
