# The phone app's data

Everything the app shows but the audio: the catalog, the class notes, and the sefarim with the times classes read them. The app has none of it in it. It downloads it the first time it is opened, and again whatever has changed since. Static files, no script, served by the Worker `shiurim-app-data` at `https://app-data.shiurim.torahlearningtools.com` (`app_data` in `config/site.json`).

| Address | What | Kept |
|---|---|---|
| `/v2/manifest.json` | the build, and each file's path, size and SHA-256 | asked for again each time |
| `/v2/files/<sha256>.json.gz` | a file, gzipped JSON | for good: another content has another address |

[src/types.ts](src/types.ts) has the shapes, and [`chassidus_archive_data`](../../../dart/README.md) reads them.

- `catalog.json` (2.9 MB) and `contents.json`: enough for the app to open.
- `texts/<n>.json`, `notes/<n>.json` and `guides/<n>.json`: about 330 files of 100 KB. The guides are Shaar HaYichud's, one of each teacher ([linked](../../../shaarhayichud/README.md)); those of other sefarim the app makes from the notes. The app gets the rest of them while it is in use, and one that is asked for before then first. A browser can take each when it is needed.

## Small updates

A phone downloads the files whose hash it doesn't have, so what matters is how many files a change touches:

- Files are cut where the ids say (`closes` in [src/build.ts](src/build.ts)), not every so many: a class that is added doesn't move all those after it to other files.
- Only the catalog and the contents name a class by its number in the catalog, which moves whenever a class is added. The texts go by the order in the contents.
- Nothing in a file says when or from what it was built. `build` in the manifest is a hash of the files.

Taking one class out of the archive (2026-12-30) changed 2 files of 314, 2.9 MB of 37.

## Building and deploying

```sh
python3 annotations/scripts/public.py --repo <checkout of chassidus-annotations>   # from the root: the notes that may be published
cd sites && npm ci && npm run fetch:linked
npm run build:data && npm run fetch:texts && npm run build:texts
npm run build:app-data                                                             # into dist/app
```

`.github/workflows/sites.yml` builds it, reads every file with the app's parser, and deploys it when it changed: from `main` as above, and from `staging` to `https://app-data-staging.shiurim.torahlearningtools.com`, which the app's web previews read. Wrangler uploads only the files Cloudflare doesn't have.

A deploy replaces the whole folder, so the files of the build before are gone. An app in the middle of a download then finds one missing, asks for the manifest again and keeps what it has. A note withdrawn from the sites is withdrawn here with the same deploy, and from each phone when it next updates.

Of the notes the app gets the summary, the outline, the questions and the stories. The other timed moments are on the sites only: they would double the download.

## Changing the format

Installed apps go on asking for the version they know, for years. **A field that they can do without** is just added. **For anything else** raise `APP_SCHEMA`, `archiveSchema` and the Dart package's major version, and go on building the old version's folder beside the new one: an app that finds its folder gone keeps the data it has, but one just installed can only say that it needs an update.
