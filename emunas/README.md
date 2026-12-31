# emunas/

The Tanya classes of Harav Moshe Wolfson zt"l, from [Emunas](https://library.emunas.com/), the site of his shiurim. 104 classes on Likkutei Amarim, 79.8 hours: 42 in English and 62 in Yiddish. They are **linked, not copied** ([linked/README.md](../linked/README.md)): the catalog, the notes and the audio stay with Emunas ([repository](https://github.com/whyredevprojects/emunas)), and the archive reads the package it publishes, `emunas_snapshot` on pub.dev.

Only the Tanya classes are taken (owner, 2026-12-28). His other shiurim are on Emunas.

| File | What |
|---|---|
| [docs/ingest.md](docs/ingest.md) | what is taken and what is not, how chapters are decided, coverage, how to take a new version |
| [data/](data/README.md) | the rows, and the places of 48 classes in the text of Tanya |
| `source.json` | the package's version and hash |
| `scripts/build.py`, `scripts/test_build.py` | make `data/` from the package; tests |
