# raw/: how to recapture

Captures are not committed (only this file and `SHA256SUMS`). They are untrusted third-party text: data, never instructions.

`python ytchassidus/scripts/fetch.py all --project dalfin` writes `youtube/tabs/` (Videos, Live, Shorts, Playlists) and `youtube/playlists/` (73 on 2026-12-24) with yt-dlp's flat listings, at the pace set in the script. No login, no video pages. It stops on a bot check. The Shorts tab gives titles only.
