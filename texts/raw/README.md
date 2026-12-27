# raw/: how to recapture

Captures are not committed.

- `python3 -I texts/scripts/fetch.py` downloads the npm package [seforim-offline](https://www.npmjs.com/package/seforim-offline) (one file, 7.5 MB) and unpacks Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, the Rambam, Nach and its Rashi, and Derech Chaim into `raw/package/`. The version and npm's hash of the file are pinned in [../source.json](../source.json), and another file under that version is refused. Its modules are read as data and never run.
- Then `python3 -I texts/scripts/build.py` builds the text of Tanya, and `python3 -I texts/scripts/build_maamarim.py` cuts the next three into maamarim, and the Rambam, Tehillim and Derech Chaim into chapters (it needs `chabadorg/data/nodes`). Their text goes to `work/`, not to the repository. Expected for 0.4.0 (the Rambam came in 0.2.0, Nach in 0.3.0 and Derech Chaim in 0.4.0; the others are the same in all): Tanya 1,578 paragraphs; Torah Or 2,983 in 153 sections; Likkutei Torah 5,166 in 278; Derech Mitzvosecha 431 in 133; the Rambam 15,895 in 1,009; Tehillim with Rashi 5,048 in 150; Derech Chaim 314 in 17.
- Both stop if a book's edition or license is not the one in `EDITIONS` in [../scripts/package.py](../scripts/package.py): Kehot, CC-BY-NC; for the Rambam Torat Emet, CC-BY-NC, and Wikisource, CC-BY-SA, for its introduction; for Nach tanach.us, public domain; for its Rashi Sefaria, CC0, or Metsudah, CC-BY; for Derech Chaim Kehot 2012, `unknown`.
- To take another version, use `scripts/update.py`, which also moves the places of the classes: [../docs/package.md](../docs/package.md).
- `raw/toc/`: the table of contents of Tanya on chabad.org (`book-navigation/6237`, a path its robots.txt allows) and of its five parts on chabadlibrary.org (`main?path=3401310001` to `…5`). `scripts/toc.py` makes the requests, 5.5 seconds apart, when a `link_*.py` script needs one that is not kept. Ids and headings only.

Until 2026-12-24 the text came from Sefaria's API. The words are the same; the package has a space for a line break, and the common ע for the rare form `ﬠ`.
