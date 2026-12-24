# raw/: how to recapture

Captures are not committed.

- `python3 -I texts/scripts/fetch.py` downloads the npm package [seforim-offline](https://www.npmjs.com/package/seforim-offline) (one file, 5 MB) and unpacks Tanya and Torah Or into `raw/package/`. The version and npm's hash of the file are pinned in [../source.json](../source.json), and another file under that version is refused. Its modules are read as data and never run.
- Then `python3 -I texts/scripts/build.py` builds the text of Tanya, and `python3 -I texts/scripts/build_maamarim.py` cuts Torah Or into maamarim (it needs `chabadorg/data/nodes`). The text of Torah Or goes to `work/`, not to the repository. Expected for 0.1.0: 1,578 and 2,983 paragraphs, 153 maamarim.
- Both stop if the edition is not "Kehot Publication Society" or the license is not CC-BY-NC.
- To take another version, use `scripts/update.py`, which also moves the places of the classes: [../docs/package.md](../docs/package.md).
- `raw/toc/`: the table of contents of Tanya on chabad.org (`book-navigation/6237`, a path its robots.txt allows) and of its five parts on chabadlibrary.org (`main?path=3401310001` to `…5`). `scripts/toc.py` makes the requests, 5.5 seconds apart, when a `link_*.py` script needs one that is not kept. Ids and headings only.

Until 2026-12-24 the text came from Sefaria's API. The words are the same; the package has a space for a line break, and the common ע for the rare form `ﬠ`.
