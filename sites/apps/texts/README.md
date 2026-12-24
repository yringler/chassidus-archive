# The Worker with the texts

Serves the printed texts that classes teach, with the classes' places in them, so that a page can load a chapter when it is opened. Static JSON files, no script. **Not deployed yet**, and no site reads it: the Tanya site still has its text built in, from the same data.

| Address | What | Kept by browsers |
|---|---|---|
| `/index.json` | the books, and for each chapter or maamar its file | 5 minutes |
| `/<book>/<chapter>.<hash>.json` | one chapter: its lines, and each class's places in them | for good: another content has another address |

The text and the places are in one file, so they can't be of two versions. The shapes are in [src/types.ts](src/types.ts). The build also hashes the text and stops when the places in `texts/data/` were made for another one.

```sh
npm run build:texts                                  # the books in config/follow.json `served`
TEXTS_BOOKS=tanya,torah_or npm run build:texts       # Torah Or too, on your own machine
(cd apps/texts && npx wrangler dev)
```

The text of Torah Or is not in the repository. Make it first, from the repository's root: `python3 -I texts/scripts/fetch.py && python3 -I texts/scripts/build_maamarim.py`.

Built from 0.1.0: Tanya 119 files, 6.4 MB; Torah Or 153 files, 4.3 MB. The largest is 165 KB, 44 KB compressed.

## To put it online

Each of these is the owner's decision:

1. **Deploy it**: `(cd apps/texts && npx wrangler deploy)`, which creates `texts.shiurim.torahlearningtools.com`. To have GitHub do it, add it to the sites in `config/site.json`, `test/wrangler-config.ts` and `sites.yml`.
2. **Torah Or**: add `torah_or` to `served` in `config/follow.json`, and the two Python commands above to the job that builds.
3. **Let a page load from it**: the Tanya site's text page, or a new one for Torah Or.
