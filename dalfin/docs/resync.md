# Resync

```sh
python ytchassidus/scripts/fetch.py update --project dalfin
python ytchassidus/scripts/build.py update --project dalfin
python dalfin/scripts/build_catalog.py
python ytchassidus/scripts/audio_check.py run --project dalfin --audio DIR    # a scratch folder outside the repository
```

- The last command downloads only videos with a committed `include` decision in `data/youtube_decisions/`, compares each by audio with the archive and the other copied sources, and uploads what is new. New videos have no decision: they are listed in `data/youtube/to_review.json` and stay there until someone decides.
- `update` reads the tabs in full but only the playlists that hold recent videos; run `fetch.py all` and `build.py full` to read every playlist again.
- YouTube is read slowly (5 s between videos, 30 min between batches). On a bot check stop and try another day.
- Needs Python 3, numpy, boto3, ffmpeg, yt-dlp and the R2 credentials in the environment.
