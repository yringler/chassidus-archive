# Migration notes

## Rights (resolve first)
- The site shows no license. The organization behind it is **מכון לעבדך באמת**. The footer has © 2026 and the public contact `info@` on the domain.
- Many classes carry a `courtesy` credit to a third party: chassidus.net, Heichal Menachem Boro Park, chassidus.tv or Yahadus.tv. The original rights may sit with them.
- Get permission before re-hosting.

## What makes migration easy
- **IDs:** stable numeric WordPress attachment IDs.
- **REST metadata:** the REST API gives duration, bytes and bitrate for about 76% of files.
- **Taxonomy:** clean and consistent: speaker, book (hierarchical), topic, language and subject.
- **Files:** plain HTTP MP3 with range support. No DRM, no Flash, no RealMedia.
- **PDFs:** explicit class-to-PDF links.
- **Data integrity:** WordPress `filesize` matches the real `Content-Length`, so it can be used to check downloads.

## What makes it harder
- **Class metadata sits behind the bot-gated AJAX endpoint.** Use a headless browser; see [enumeration.md](enumeration.md).
- **Part linking is implicit.** `head_id` in `data/catalog/media.*` comes from a heuristic based on ID order and the `-N` filename suffix.
  - It linked 8,315 of the 8,786 expected parts.
  - **656 audio files have no `head_id`.** They are unmatched parts or orphans.
  - The `oz_play_query` call with `parts=<shiur_id>` would resolve every one exactly. It has not been run.
- **About 215 attachments are missing from REST.** `X-WP-Total` is 10,505 but only 10,290 came back.
- **Filenames:** Hebrew, with a mix of raw UTF-8 and percent-encoded forms. They contain `״`/`׳`, underscores, and random 8-character prefixes on 2013 files. Normalize them and URL-encode carefully.
- **Dates:** they are upload dates, not recording dates. Only some newer titles include a Hebrew date.
- **Audio quality and formats:**
  - 2,674 files are 32 kbps, which is low quality.
  - The 66 WAV and 46 M4A files need transcoding if you want everything in one format.
- **Missing metadata:** 1,141 files from 2013 have no size or duration. Run HEAD requests, or ffprobe after download, to fill them in.
- **Slow server:** REST pages take 10–20 s each. Crawl sequentially. The bulk audio download should hit Linode (fast object storage), not the web server.
- **Junk content to filter out:** "טעסט" test files, "Hello world", placeholder slider text.

## Suggested pipeline
1. Expand the parts with `parts=<shiur_id>` for all 3,095 classes, to replace the heuristic `head_id`.
2. Re-walk REST to pick up anything added after 2026-12-09.
3. Download from Linode with a resume-capable tool, checking each file against `filesize`, and run ffprobe on the 1,141 files that have no metadata.
4. Normalize the metadata and transliterate speaker names, then import into the target app.
