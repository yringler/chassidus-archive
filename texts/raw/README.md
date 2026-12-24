# raw/: how to recapture

Captures are not committed. `SHA256SUMS` records the one made on 2026-12-22.

- `python3 -I texts/scripts/fetch.py` writes `raw/tanya/<part>.json` and `SHA256SUMS`, then `python3 -I texts/scripts/build.py` builds the text and `python3 -I texts/scripts/link_tanya.py` its links.
- `python3 -I texts/scripts/fetch.py torah_or` writes `raw/torah_or/<parsha>.json` (31 requests, two seconds apart; captured 2026-12-24), then `python3 -I texts/scripts/build_maamarim.py` cuts it into maamarim. The text goes to `work/`, not to the repository. Expected: 153 maamarim, 2,983 paragraphs. It needs `chabadorg/data/nodes`.
- `https://www.sefaria.org/api/v3/texts/<reference>?version=hebrew`, no key: six requests, two seconds apart, a generic User-Agent. One request returns a whole part.
- Expected: 53, 12, 12, 32 and 9 chapters, and the 12 paragraphs of חינוך קטן.
- The answer also holds the server's other fields, so a new download may differ in its hash with the same text.
- `build.py` and `build_maamarim.py` stop if the version is not "Kehot Publication Society" or the license is not CC-BY-NC.
- `raw/toc/`: the table of contents of Tanya on chabad.org (`book-navigation/6237`, a path its robots.txt allows) and of its five parts on chabadlibrary.org (`main?path=3401310001` to `…5`). `scripts/toc.py` makes the requests, 5.5 seconds apart, when a `link_*.py` script needs one that is not kept. Ids and headings only.
- The text is HTML (`<b>`, `<small>`, `<br>`, `<i data-overlay>` page markers). Treat it as data.
