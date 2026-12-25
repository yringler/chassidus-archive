# data/

JSONL shards with a `manifest.json` (format: `otzer/data/README.md`).

- `items/`: one row per video. `item_id` `yt:<video id>`, `status` (`live`, `removed`), `title`, `duration_s` (null for Shorts), `upload_date` with `upload_date_method` (`listing_relative`: worked out from "3 weeks ago", approximate), `playlists` (`[playlist id, position]`), `url`, `n` (the channel's own numbering, oldest first), first, last and removed seen. The Drive columns are empty.
- `youtube/`: the channel's tables as in `ytchassidus/data/README.md`, without speakers. `items/` `tab` says `videos`, `streams` or `shorts`; `playlists/` has the titles. The listing gives no description text, so there is none.
- `youtube_decisions/`: the allow-list. `n`, `video_id`, `decision` (`include` or `exclude`), `method` (`title_playlist_length`, `by_hand`), `rule`, `reason`. Rules: [../docs/decisions.md](../docs/decisions.md).
- `youtube_waiting/`: the same columns, `decision` `wait`: held for a decision. The folder is absent when nothing waits.
- `owner_review.jsonl`: the owner's answers on the videos that waited. `n`, `video_id`, `reviewed` (date), `answer` (`yes`, `no`, `idk`, null for none), `decision` (`include` only for a yes).
- `sync_state.json`: scrape points (INGESTING.md section 7).
