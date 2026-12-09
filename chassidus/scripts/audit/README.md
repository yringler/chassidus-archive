# scripts/audit/

The throwaway scripts used for the 2026-12-09 audit, kept for reproducibility. They are quick plain JavaScript/shell, not production code; write new tooling in TypeScript elsewhere in the repo. They need Node 18+ (global `fetch`), and the Playwright ones need `playwright` with Chromium. They write output to the current directory. To recapture the audit's raw files, run them from inside `chassidus/raw/`, which is gitignored apart from its README and SHA256SUMS; [`../../raw/README.md`](../../raw/README.md) gives the exact commands.

| Script | What it does | Usage |
|---|---|---|
| `cap.js` | Opens each URL in headless Chromium, logs all non-static requests/responses (JSON bodies truncated), and saves a screenshot, page text and links per page | `OUT=net.json node cap.js https://chassidus.com/ https://chassidus-content.com/yi/player/11013` |
| `probe.js` | Random-samples N item IDs in 1..MAX and records status/link/author/duration | `mkdir -p data && node probe.js 150 50500 run1` → `data/probe_run1.json` (cwd) |
| `probe2.js` | Random-samples item IDs in [lo,hi) and prints the existing / with-file / link counts and the max existing ID | `node probe2.js 47000 50000 60` |
| `probec.js` | Random-samples category IDs in [lo,hi) and prints existing / leaf / item-count stats and root distribution | `node probec.js 1 64000 120` |
| `probe.sh` | Early curl version of the item sampling (writes into the original scratch path; edit before reuse) | — |
| `search.js` | Checks which pages have `<input>`s and whether typing in the author search triggers network requests | `node search.js` |

All of them sleep 400–600 ms between requests. Keep it that way.
