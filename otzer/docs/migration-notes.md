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
- **Part linking is implicit on the site, but now resolved.** No field on an attachment names its class.
  - The first catalog guessed `head_id` from ID order and the `-N` filename suffix. That left 656 audio files with no `head_id`.
  - On 2026-12-09 `scripts/pw_parts.js` ran the site's own parts query (`oz_play_query` with `parts=<shiur_id>`, the request the player sends when a class is expanded) for all 1,405 classes with `parts` > 1. One request returns every part except part 1; there is no paging.
  - 1,372 classes came back with exactly `parts` − 1 parts. Their parts now carry `head_method` `parts_api`, and `part_no` is the position in the site's list.
  - **33 classes came back empty** (ids 45372–45743, all uploaded in 2024, all `parts` = 2). The site lists their second part as a separate class (e.g. 45372 "כרך ל״ו – ט״ו בשבט – חלק א׳" and 45374 "… חלק ב׳" are both classes), so `parts` is wrong there. They keep `parts_source` `heuristic`, which found no part either, and `verify_catalog.py` reports them.
  - One-part classes (1,705) are their own head (`head_method` `single`).
  - **175 audio files still have no `head_id`** (down from 656): 73 from 2014, 66 from 2021, 14 from 2017, 10 from 2020, 6 from 2018, 3 from 2019, 2 from 2025, 1 from 2022. No class lists them, so they are orphans: test uploads, replaced files, or parts the site no longer shows.
  - No attachment is listed in two classes.
- **215 attachments are missing from the REST listing.** `X-WP-Total` is 10,505 but the listing returns 10,290. `scripts/hidden_media.py` probed the ID spans of the 39 short pages one by one: 214 answer 401 (they exist but are not public) and 1 (id 698) answers 200 now. None of them is a part of any class. 119 still redirect to a file from `/?attachment_id=` (64 Linode MP3s, 55 PDFs); 95 give 404. They are in `data/catalog/hidden_media/`.
- **15 classes have no speaker.** The walk by speaker finds 3,095 classes; the three language filters report 3,110. The language walk (`node scripts/pw_enum.js oz_lang`) shows the difference is exactly 15 classes with no `oz_presenter` term (ids 12926–13012, Tanya in Yiddish, and 45799, 46036, 46108); no class has two languages. The catalog now includes them with `presenter` `""`.
- **Filenames:** Hebrew, with a mix of raw UTF-8 and percent-encoded forms. They contain `״`/`׳`, underscores, and random 8-character prefixes on 2013 files. Normalize them and URL-encode carefully.
- **Dates:** they are upload dates, not recording dates. Only some newer titles include a Hebrew date.
- **Audio quality and formats:**
  - 2,674 files are 32 kbps, which is low quality.
  - The 66 WAV and 46 M4A files need transcoding if you want everything in one format.
- **Missing metadata:** 1,141 files from 2013 have no WordPress size or duration. Their sizes now come from HTTP (`size_http`) and their durations are estimated from the MP3 header (`length_s_probe`); confirm with ffprobe after download.
- **Slow server:** REST pages take 10–20 s each. Crawl sequentially. The bulk audio download should hit Linode (fast object storage), not the web server.
- **Junk content to filter out:** "טעסט" test files, "Hello world", placeholder slider text.

## Suggested pipeline
1. Re-walk REST and re-run the parts query to pick up anything added after 2026-12-09 (`X-WP-Total` was still 10,505).
2. Decide what to do with the 175 unlinked audio files and the 33 classes whose second part is listed as its own class.
3. Download from Linode with a resume-capable tool, checking each file against `size_http` (and `md5` where there is one), and run ffprobe on the 1,141 files that have no metadata.
4. Normalize the metadata and transliterate speaker names, then import into the target app.
