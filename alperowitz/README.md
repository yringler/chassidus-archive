# Rabbi Zushe Alperowitz

Two public Drives of one teacher: classes ("R' Zushe Shiurim", label `classes`) and farbrengens ("הרב זושא אלפרוביץ", label `farbrengens`). Teacher: unified speaker 27, from both folder titles.

Drive: 1258 files, last modified 2020-05-31 to 2025-05-12 (2020: 24, 2021: 2, 2023: 1228, 2025: 1).

**Status, 2026-12-25:** every audio and video file (1,160) is compared by audio and copied: `data/audio/files/` says for each whether it is in R2 (`uploaded`) or a copy of a recording the archive has (`held`, `same_as`). The spoken language is not detected yet.

| Path | What |
|---|---|
| [data/](data/README.md) | `items/` (one row per file and video), the Drive catalog, `sync_state.json`, `source.json` |
| [docs/survey.md](docs/survey.md) | What the source holds, how active it is, what is measured and what is estimated |
| [docs/resync.md](docs/resync.md) | How to bring it up to date |
| [raw/README.md](raw/README.md) | How to recapture the listings |
| `sync.json` | Settings read by [drive-sync](../drive-sync/README.md) |
| `scripts/build_catalog.py` | raw captures → `data/` (the rules are in `drive-sync/scripts/source_catalog.py`) |
