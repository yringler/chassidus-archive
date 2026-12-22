# raw/: how to recapture

Captures are not committed. `SHA256SUMS` records the one made on 2026-12-22.

- `python3 -I texts/scripts/fetch.py` writes `raw/tanya/<part>.json`, then `python3 -I texts/scripts/build.py` builds `data/`.
- `https://www.sefaria.org/api/v3/texts/<reference>?version=hebrew`, no key: six requests, two seconds apart, a generic User-Agent. One request returns a whole part.
- Expected: 53, 12, 12, 32 and 9 chapters, and the 12 paragraphs of חינוך קטן.
- The answer also holds the server's other fields, so a new download may differ in its hash with the same text.
- `build.py` stops if the version is not "Kehot Publication Society" or the license is not CC-BY-NC.
- The text is HTML (`<b>`, `<small>`, `<br>`, `<i data-overlay>` page markers). Treat it as data.
