# downloader: the Chassidus Shiurim Downloader

A desktop program (Windows, Mac, Linux) for finding shiurim in the archive and downloading the ones you want. The archive is far too big to download whole (about 33,000 recordings, 17,000 hours), so there is no download-everything button. The program is built around finding: the same taxonomy the sites use (sefer, part, chapter, maamar; the day of the year; parsha; year; kind of shiur; topic; person), the speakers, their series, and the same search as the archive site.

This is a tooling project like [drive-sync/](../drive-sync/README.md): it has no `data/` and no `raw/`. It reads only the open data the archive site publishes.

## For everyone

1. Download the file for your computer from **[shiurim.torahlearningtools.com/download](https://shiurim.torahlearningtools.com/download)** (or the repository's **Releases** page, where github.com is not blocked): `Chassidus-Downloader-Windows.exe`, `…-Windows-ARM.exe`, `…-Mac-AppleSilicon.zip`, `…-Mac-Intel.zip` or `…-Linux.zip`, and double-click it. The first time, Windows and macOS warn that the program is not signed; the page and the release notes say how to open it anyway.
2. **Find** what you want: pick a sefer, a topic or a day on the left (**Seforim & topics**), or a speaker (**Speakers**), or type in the search box (English or Hebrew; nikud, quotes and final letters don't matter). The filters combine: Tanya, then Reb Yoel Kahn, then one of his Tanya series. Narrow by language at the top.
3. **Tick** the shiurim you want. **Tick all shown** ticks a whole list once it is narrowed (a sefer, a speaker, a series or a search, and at most 5,000 shiurim). Your ticks stay while you look elsewhere, and collect under **Your downloads** on the right, with the total time and an estimate of the size.
4. Choose the folder and press **Download**. You can press **Stop**, or close the program, at any time. Press **Download** again later with the same shiurim ticked and it continues where it stopped; files that are already complete are not fetched again.

Files are saved as `<speaker>/<series>/<part> - <title> [<id>].mp3`, for example `Reb Yoel Kahn/תניא - לקוטי אמרים - Series # 7/02 - פרק א - #2 [547].mp3`. The number in brackets is the recording's id in the archive (`https://archive.shiurim.torahlearningtools.com/r/<id>`); it keeps every name unique, so two shiurim with the same title never overwrite each other. Unfinished files end in `.part`. `download-state.json` remembers the size of each finished file; `download-log.txt` has the details of every run, for whoever helps you.

"Show copies": the same recording uploaded to more than one site is listed once (the sites' rule: the `c`, `dup` and `pc` columns). Tick it to see every copy.

## Where the audio comes from, and what may be downloaded

Most of the audio is on its original sites (Heichal Menachem, otzerhachassidus.com, zichronos.app); the Gurari and Baras files are on the project's own storage. **Owner decision 15** (2026-12-15, [sites/docs/owner-decisions.md](../sites/docs/owner-decisions.md)): every source that plays may be downloaded. The switch is `download` per source in [sites/config/audio-policy.json](../sites/config/audio-policy.json); the data build writes the result per recording as the `dl` column of `recordings/audio.json`, and the program offers a recording only when `dl` is 1 (and never when the column is missing). Turning a source off is a one-word edit and a data build; no new program is needed.

Because the files are on other people's servers, the program fetches at most **2 files at a time from one server** (`MainViewModel.MaxPerHost`, the engine's `DownloadSettings.MaxPerHost`) and alternates servers in the queue (`DownloadPlanner.Interleave`).

## For developers

.NET 10 (C# 14, nullable, warnings as errors), [Avalonia](https://avaloniaui.net/) 12.2 (Fluent 2 theme, compiled bindings), CommunityToolkit.Mvvm 8.4. The same stack as the Emunas downloader (`whyredevprojects/emunas`, `tools/downloader/`).

| Path | What |
|---|---|
| `src/Core/Catalog/` | No UI. `CatalogLoader` (the data files, checked against the manifest's sha256 and cached by hash), `ArchiveCatalog` (rows, the subject tree, search and filters), `TextNormalizer` (a port of the sites' `normalize()`), `FileLayout` (file names), `DownloadPlanner` (chosen rows → download list) |
| `src/Core/Engine/` | The download engine, **vendored verbatim** from emunas `tools/downloader/core/Engine/` (`Downloads.Engine`): `.part` files and `Range` resume, retries with backoff, `Retry-After`, sizes learned from the server and remembered, per-host cap. See `VENDORED.md`; don't edit it here. `tool/check-engine.sh <emunas checkout>` compares |
| `src/App/` | The Avalonia app: one window (`Views/MainWindow.axaml`), one view model (`ViewModels/MainViewModel.cs`) |
| `tests/` | xunit v3: normalizer parity, file names, catalog queries over the committed 58-row fixture, a download through the engine against an in-memory server, and, when a local data build exists, every real recording's path and the real window (Avalonia headless) |
| `publish.sh` | One self-contained, trimmed file per platform into `dist/` |

### The data it reads

The archive Worker serves all of `sites/dist/data/v1/` at `https://archive.shiurim.torahlearningtools.com/data/v1/` ([sites/docs/data-layer.md](../sites/docs/data-layer.md), "How each Worker gets the files"). The program reads `manifest.json` first, then, with `?b=<build>` as the sites do, five files: `recordings/index.json`, `recordings/audio.json`, `speakers.json`, `subjects.json`, `series.json` (about 11 MB, 1.5 MB over the wire). Each is checked against the manifest's sha256 and kept in the user's app-data folder under its hash, so a restart with an unchanged build reads only the manifest. `schema` other than 1 makes the program ask for a newer version.

It reads fields only; it never parses a title (AGENTS.md, "Sites never parse text"). The browse tree is `subjects.json`'s `parent` and `ord`; a subject filter matches a row whose `f` holds the subject or any subject under it; series order is `series.json`'s `r`; folder names are `Speaker.name_en`, `Series.name` and the index's `p`.

**Not deployed yet.** Until the archive site is live, the program cannot load anything by default. Developers point it at a local build:

```sh
cd sites && npm ci && npm run build:data          # writes sites/dist/data/v1
cd ../downloader
dotnet run --project src/App -- --data ../sites/dist/data/v1     # or CHASSIDUS_DATA=<folder or URL>
```

### Build, test, publish

```sh
cd downloader
dotnet test tests                       # 30 tests; the real-data and window tests skip without sites/dist/data/v1
SCREENSHOT_DIR=/tmp dotnet test tests   # also saves screenshots of the real window
./publish.sh linux-x64 win-x64          # or no arguments for all five platforms; Mac files need a Mac (codesign)
```

CI: `.github/workflows/downloader.yml` (tests with a fresh data build, and a trimmed Linux publish, on every change to `downloader/`, the data pipeline or the data). Releases: `.github/workflows/downloader-release.yml`, on a pushed tag `downloader-v<x.y.z>` or by hand, builds all five files (the Mac ones on a macOS runner for the ad-hoc signature), writes `SHA256SUMS.txt`, creates a GitHub Release, and then calls `.github/workflows/downloader-site.yml`.

### The download page

`https://shiurim.torahlearningtools.com/download` (the home site, [sites/apps/home](../sites/apps/home/README.md)) is where people get the program. github.com is blocked on many filtered connections, so the page links the files on the project's own host: `downloader-site.yml` copies each release into the R2 bucket `chassidus` (served at `https://chassidus.torahlearningtools.com/`, the Gurari and Baras audio host) as `downloader/latest/<asset name in lower case>`, plus `downloader/latest/sha256sums.txt` and, last, `downloader/latest.json` (version, date, tag, and each file's path, size and sha256), which the page reads for the version line and the sizes. The files are checked against the release's `SHA256SUMS.txt`, and the upload refuses a release that does not have exactly the five names above (`sites/apps/home/scripts/downloader-manifest.ts`; the page's list is `sites/apps/home/src/downloader.ts`, and a test keeps the two and `publish.sh` equal). **Renaming or adding a release file means changing those two files and the page.**

The upload uses its own R2 key, `DOWNLOADER_R2_ACCESS_KEY_ID` / `DOWNLOADER_R2_SECRET_ACCESS_KEY` ("Object Read & Write" on bucket `chassidus` only), and `CLOUDFLARE_ACCOUNT_ID`, as GitHub secrets. The one-time setup (the key, the secrets, the bucket's CORS rule, the first backfill with *Actions → archive-downloader-site → Run workflow* and an existing tag) is in [sites/docs/deploy.md](../sites/docs/deploy.md#downloader-files). Rerunning that workflow with an older tag puts the older version back.

`InvariantGlobalization` is off here (it is on in emunas): search needs Unicode NFKD, which invariant mode does not do on Linux and macOS.

### Not done yet

- Live downloads were not tried from the build machine (its network allows none of the audio hosts); the engine's behaviour is covered by its tests in emunas and by the in-memory end-to-end test here.
- No Hebrew interface yet (titles and names show in Hebrew as the data has them; the chrome is English).
- No calendar view of "today" (the luach) and no units/classes view; both are fields in the data (`calendar/luach.json`, `units.json`) if wanted.
