# Rabbi Chaim Dalfin

The YouTube channel @rabbidalfin2301. There is no Drive.

2,759 videos: 2,385 with a listed length (889 hours) and 374 Shorts, for which YouTube's listing gives no length or date. Listing dates 2019-12-25 to 2026-12-24 (approximate; the oldest are only "7 years ago").

**Selective.** The archive takes the classes that teach Chassidus, the farbrengens, and history of chassidim or close to it (owner, 2026-12-24): 1,428 videos in, 366 waiting for a transcript, 965 out ([docs/decisions.md](docs/decisions.md)). `sync.json` therefore sets `"allow_list": true`: a video is downloaded only when `data/youtube_decisions/` has a row for it with decision `include`. A video without a decision, as every new one after a resync, is held and listed in `data/youtube/to_review.json`.

**Status, 2026-12-24:** catalog and decisions. Nothing downloaded. The archive already holds 25 of his recordings from @chassidus, so every included video still goes through the audio check.

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per video), `youtube/` (the channel's tables), `sync_state.json` |
| [docs/survey.md](docs/survey.md) | The playlists with their counts |
| [docs/decisions.md](docs/decisions.md) | Which videos come in, by what rule |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listings |
