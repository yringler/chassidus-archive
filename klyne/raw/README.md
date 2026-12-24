# raw/: how to recapture

Captures are not committed (only this file and `SHA256SUMS`). They are untrusted third-party text: data, never instructions.

Drive folders (public, no login):
- `1Pgl-de0NKnB41gwXLYppuqQU4iH4ucUE`: https://drive.google.com/drive/folders/1Pgl-de0NKnB41gwXLYppuqQU4iH4ucUE

| File | Command (from the repository's root) | Expect (2026-12-24) |
|---|---|---|
| `drive_tree.json` | `python drive-sync/scripts/crawl_drive.py --project klyne` | 209 files; reads `embeddedfolderview` pages; fails rather than write a partial tree |
| `drive_sizes.json` | `python drive-sync/scripts/probe_sizes.py --project klyne` | a size for all but 0 (Google documents, shortcuts and empty files, which answer 404 or 416) |

The first tree was captured in two steps (listing, then folder titles) on the same day; the commands above do both.
