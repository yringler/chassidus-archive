# The Worker with the texts

Serves the printed texts that classes teach, with the classes' places in them, so that a page can load a chapter when it is opened. Static JSON files, no script. It is at `https://texts.shiurim.torahlearningtools.com` (`texts` in `config/site.json`), and `.github/workflows/sites.yml` builds and deploys it with the sites.

| Address | What | Kept by browsers |
|---|---|---|
| `/index.json` | the books, and for each chapter or maamar its file | 5 minutes |
| `/<book>/<chapter>.json`, such as `/tanya/likkutei_amarim.4.json` | one chapter: its lines, and each class's places in them | 5 minutes |

The text and the places are in one file, so they can't be of two versions. The shapes are `TextIndex` in [src/types.ts](src/types.ts) and `TextChapter` in [the data's types](../../packages/data/src/types.ts). The build also hashes the text and stops when the places in `texts/data/` were made for another one.

```sh
npm run fetch:texts        # the texts that are not in the repository, from the npm package that texts/source.json pins
npm run build:texts        # the books in config/follow.json `served`
(cd apps/texts && npx wrangler dev)
```

The text of Torah Or and Likkutei Torah is not in the repository and must not be put there (the owner, 2026-12-24), and that of Derech Mitzvosecha, the Rambam, Tehillim, Derech Chaim and Shaar HaYichud is treated the same way: `fetch:texts` writes it to a folder that git ignores.

An address is made from the ids alone, so a page that knows its chapter needs one request.

Built from 0.2.0: Tanya 119 files, 6.4 MB; Torah Or 153 files, 4.3 MB; Likkutei Torah 278 files, 8.3 MB; Derech Mitzvosecha 133 files, 2.7 MB; the Rambam 1,009 files, 14.7 MB. From 0.3.0, Tehillim 150 files, 2.2 MB. From 0.4.0, Derech Chaim 17 files, 0.5 MB. Shaar HaYichud, 54 files, comes from a linked source's package (`shaarhayichud/scripts/text.py`). The largest is 165 KB, 44 KB compressed.

## To add a book

1. Its text, titles and places in `texts/` ([../../../texts/README.md](../../../texts/README.md)), and its line in `BOOKS` in [../../packages/data/src/follow.ts](../../packages/data/src/follow.ts): the folder of its places, the page that lists its texts, and what a text is called there.
2. Its name in `served` in `config/follow.json`: from then on it is public at this address. That is the owner's decision (all five: 2026-12-24).
