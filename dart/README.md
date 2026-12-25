# dart/

Two Dart packages that carry the archive's data to phone apps, which import them from pub.dev:

| Package | What |
|---|---|
| [chassidus_archive_data](chassidus_archive_data/README.md) | Models and parser. Pure Dart. Its version changes when the format does |
| [chassidus_archive_snapshot](chassidus_archive_snapshot/README.md) | The data itself, as Flutter assets. A new version for each new day of data |

The app is `apps/chassidus_archive` in the private repository lessons2.

## Where the data comes from

`sites/packages/app-data` writes `chassidus_archive_snapshot/data/v1/` from the sites' data build, so the app and the sites show the same thing. It is not in git: it holds the texts of the sefarim and the class notes, which this repository doesn't keep. To make it:

```sh
python3 annotations/scripts/public.py --repo <checkout of chassidus-annotations>   # the notes that may be published
cd sites && npm ci
npm run build:data && npm run fetch:texts && npm run build:texts
npm run build:app-data
cd ../dart && dart pub get
(cd chassidus_archive_data && dart test)
(cd chassidus_archive_snapshot && dart test)   # reads every file that was made
```

Of the notes it takes the summary, the outline, the questions and the stories. The other timed moments are on the sites only: they would double the package, which grows with every class that gets notes, and Google Play limits what an app may weigh.

## Publishing

**A version on pub.dev can't be taken back.** It can be retracted for seven days, which hides it from new installs and doesn't delete it. A note that is withdrawn from the sites disappears from them at once; in the packages it is only gone from the next version, and an app has it until it updates.

**The first time**, a person has to publish, since pub.dev lets a workflow publish only a package that exists:

1. Actions → dart → Run workflow, on main. It builds the data, tests it and keeps the two packages, ready, as the artifact `dart-packages`.
2. Unzip it, and in it: `dart pub get`, then `dart pub publish` in `chassidus_archive_data`, then in `chassidus_archive_snapshot`.
3. On pub.dev, in the Admin tab of each package, enable publishing from GitHub Actions for `yringler/chassidus-archive`, with the tag pattern `chassidus_archive_data-v{{version}}` or `chassidus_archive_snapshot-v{{version}}`.

**After that**, push a tag, and [the workflow](../.github/workflows/dart.yml) publishes it:

- `chassidus_archive_snapshot-v1.<YYYYMMDD>.<n>` for new data. The version is taken from the tag; the one in `pubspec.yaml` doesn't matter.
- `chassidus_archive_data-v<version>`, the same as in its `pubspec.yaml`, for a change to the models. When the format changes, raise `APP_SCHEMA` and `archiveSchema` with both packages' major versions, and publish this one first.
