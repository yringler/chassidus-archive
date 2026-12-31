# linked/

How a source that already publishes its own data is brought into the archive. Tooling, not an archive: each linked source has a folder of its own ([emunas/](../emunas/README.md), [shaarhayichud/](../shaarhayichud/README.md)).

## Copied and linked

Most sources are **copied**: the archive crawls them, compares their audio with what it has and keeps the files in its own bucket ([INGESTING.md](../INGESTING.md)). That is the way when a source belongs to someone else, may change or vanish, and says little about its recordings.

A **linked** source is another project of the owner. It has a catalog, notes and timings of its own, kept right where they are made, and it publishes them. Copying that would make a second catalog to keep in step by hand. So the archive

1. **reads what the source serves online**, the newest files at the address in `<source>/source.json`;
2. **commits thin rows** made from it, in the same tables as a copied source (`archive_ids`, `items`, `r2`, `series`) and, when the source has timed its classes to a text, the tables of `texts/data/follow/`: only what the archive needs to file a class (speaker, sefer, chapter, series, order, language, length) and where it is;
3. **reads the heavy part**, the class notes, from those files at build time. It is in `<source>/work/package/`, not in git;
4. plays the audio from the source's own host, and links each class to its page there.

### Always the newest

The owner's choice (2026-12-31), so that he has no package to publish. Every run of `sites.yml` fetches what the sources serve and makes their rows anew before it builds.

| Source | Address | How it lists its files |
|---|---|---|
| Emunas | `app-data.emunas.com/v1/`, the data its app downloads | a manifest with a hash for each file |
| Shaar HaYichud | `www.shaarhayichudresources.com/data/v1/`, the data its site and app read | index files that name the others (`lists` in `source.json`) |

- **A correction reaches the archive by itself.** A merge to the source's `main` or `master` puts it online within minutes. The archive takes it with its next deploy, and `notes-publish.yml` looks every night whether there is something to deploy for. To have it at once: *Actions → sites → Run workflow* on `main`.
- **If a source can't be read, the build fails** and the live sites stay as they are. So does a class of Emunas that `build.py` can't file (one with no chapter).
- **What is new in kind is left out, with a warning** in the run's summary, so that it doesn't stop every other deploy: a series or a study guide of Shaar HaYichud that `build.py` or `linked.ts` doesn't know yet, a series it now hides.
- **One fetch for the whole run.** The job `data` fetches, and the job `texts` gets the same rows and files from it (the artifact `linked`).
- **The committed rows are the ones of the last time someone committed them.** They are for reading and for building with no network; the live sites can be ahead of them. An old commit builds with today's data.
- Checks that compare a build with a committed file leave these classes out (`ONLINE` in `sites/minisites/test/outbound.ts`): one can come or go without a commit here.

The rows go through the sites' data build like any other source's, so the sites, the open data and the phone app's package (`dart/`) all have the classes with no code of their own for it.

## Commands

```sh
python3 -I linked/scripts/package.py fetch              # what every linked source serves (npm run fetch:linked in sites/)
python3 -I emunas/scripts/build.py                      # the rows, again
python3 -I shaarhayichud/scripts/text.py                # a sefer whose text comes from the source itself
python3 -I shaarhayichud/scripts/build.py
python3 -I linked/scripts/test_package.py
python3 -I linked/scripts/test_places.py
```

Without these files the sites still build, without these notes, and the build says so.

## Files

| File | What |
|---|---|
| `scripts/package.py` | fetches the files a source serves and checks them. Nothing is run |
| `scripts/rows.py` | the columns every table needs, the ids, and the checks on them |
| `scripts/places.py`, `scripts/follow_tables.py` | a source's timings as chapters read and stays on paragraphs; the tables of `follow/` |
| `scripts/test_places.py` | tests of those |
| `scripts/test_package.py` | its tests, with no network |
| `../sites/packages/data/src/linked.ts` | a source's notes as the archive's own |

## Adding a linked source

1. `<source>/source.json`: the address of its data, and how it lists its files (`scripts/package.py`).
2. `<source>/scripts/build.py`: which classes are taken and what each is. It reads the fetched files, never the web. The id of a class is made from the source's own permanent id (`rows.key`), and recording addresses are made from it, so it must never change.
3. In the sites, the source's name in `DRIVE_SRCS` (`packages/data/src/types.ts`) and wherever the compiler then stops, its audio host in `audio.ts`, its notes in `linked.ts`, its study guides there too (`linkedGuides`), and its places in `BOOKS` (`follow.ts`) when it has them. A teacher's second time through a chapter goes in `<source>/data/rounds/`, with the columns of `unified/data/class_rounds`.
4. [INGESTING.md](../INGESTING.md), "Every place that names the sources".
5. Its rows in `.github/workflows/`: `sites.yml` makes the rows anew and hands them to `texts`, and `notes-publish.yml` looks whether the source has something new.
