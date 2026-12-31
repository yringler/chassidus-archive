# linked/

How a source that already publishes its own data is brought into the archive. Tooling, not an archive: each linked source has a folder of its own ([emunas/](../emunas/README.md), [shaarhayichud/](../shaarhayichud/README.md)).

## Copied and linked

Most sources are **copied**: the archive crawls them, compares their audio with what it has and keeps the files in its own bucket ([INGESTING.md](../INGESTING.md)). That is the way when a source belongs to someone else, may change or vanish, and says little about its recordings.

A **linked** source is another project of the owner. It has a catalog, notes and timings of its own, kept right where they are made, and it publishes them as a versioned package. Copying that would make a second catalog to keep in step by hand. So the archive

1. **pins** a version of the package by its SHA-256, in `<source>/source.json`;
2. **commits thin rows** made from it, in the same tables as a copied source (`archive_ids`, `items`, `r2`, `series`) and, when the source has timed its classes to a text, the tables of `texts/data/follow/`: only what the archive needs to file a class (speaker, sefer, chapter, series, order, language, length) and where it is;
3. **reads the heavy part**, the class notes, from the package at build time. It is in `<source>/work/package/`, not in git;
4. plays the audio from the source's own host, and links each class to its page there.

A pinned hash means that a new version changes nothing here until someone takes it, and that a build gives the same result every time. A version on pub.dev can't be changed or removed, so an old commit can still be built.

The rows go through the sites' data build like any other source's, so the sites, the open data and the phone app's package (`dart/`) all have the classes with no code of their own for it.

## Commands

```sh
python3 -I linked/scripts/package.py fetch              # every linked source's package (npm run fetch:linked in sites/)
python3 -I linked/scripts/package.py latest emunas      # is there a newer version?
python3 -I linked/scripts/package.py pin emunas         # take it: writes source.json and fetches
python3 -I emunas/scripts/build.py                      # the committed rows, again
python3 -I shaarhayichud/scripts/text.py                # a sefer whose text comes from the source itself
python3 -I shaarhayichud/scripts/build.py
python3 -I linked/scripts/test_package.py
python3 -I linked/scripts/test_places.py
```

Without the packages the sites still build, without these notes, and the build says so.

## Files

| File | What |
|---|---|
| `scripts/package.py` | fetches a package, checks its hash and unpacks its `data/` only. Nothing in a package is run |
| `scripts/rows.py` | the columns every table needs, the ids, and the checks on them |
| `scripts/places.py`, `scripts/follow_tables.py` | a source's timings as chapters read and stays on paragraphs; the tables of `follow/` |
| `scripts/test_places.py` | tests of those |
| `scripts/test_package.py` | tests of both, with no network |
| `../sites/packages/data/src/linked.ts` | a source's notes as the archive's own |

## Adding a linked source

1. `<source>/source.json`: the package, its version and hash (`package.py pin` writes those two).
2. `<source>/scripts/build.py`: which classes are taken and what each is. It reads the package, never the web. The id of a class is made from the source's own permanent id (`rows.key`), and recording addresses are made from it, so it must never change.
3. In the sites, the source's name in `DRIVE_SRCS` (`packages/data/src/types.ts`) and wherever the compiler then stops, its audio host in `audio.ts`, its notes in `linked.ts`, its study guides there too (`linkedGuides`), and its places in `BOOKS` (`follow.ts`) when it has them. A teacher's second time through a chapter goes in `<source>/data/rounds/`, with the columns of `unified/data/class_rounds`.
4. [INGESTING.md](../INGESTING.md), "Every place that names the sources".
5. Its rows in `.github/workflows/`: `sites.yml` checks that the committed rows are what the package gives.
