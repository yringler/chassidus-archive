# dart/

[chassidus_archive_data](chassidus_archive_data/README.md): the models and parser with which phone apps read the archive's data. Pure Dart, on pub.dev. Its version changes when the format does.

The data itself is not a package: apps download it. [sites/packages/app-data](../sites/packages/app-data/README.md) says how it is built, served and brought up to date. Until 2026-12-30 it came in a package of its own, `chassidus_archive_snapshot`, whose versions are still on pub.dev for the apps that were built with them.

The app is `apps/chassidus_archive` in the private repository lessons2.

## Working on it

```sh
cd dart && dart pub get
cd chassidus_archive_data && dart test
APP_DATA=../../sites/dist/app dart test   # also reads every file of a build
```

## Publishing

**A version on pub.dev can't be taken back.** It can be retracted for seven days, which hides it from new installs and doesn't delete it.

Push a tag `chassidus_archive_data-v<version>`, the same version as in `pubspec.yaml`, and [the workflow](../.github/workflows/dart.yml) publishes it. When the format changes, raise `APP_SCHEMA`, `archiveSchema` and the package's major version together ([how](../sites/packages/app-data/README.md#changing-the-format)).
