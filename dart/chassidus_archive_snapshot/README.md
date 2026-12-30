# chassidus_archive_snapshot

The [Chassidus Shiurim Archive](https://archive.shiurim.torahlearningtools.com), bundled as Flutter assets. An app that depends on this package has everything but the audio offline. It adds about 33 MB to the app.

- `catalog.json.gzip`: every class, with its audio link, and the teachers, sefarim, days and topics it is filed under
- `contents.json.gzip`: the contents of Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha and the Rambam
- `texts/<n>.json.gzip`: their text, and when each class reads each line, and which words of it
- `notes/<n>.json.gzip`: notes on classes, in English, Hebrew or both

The notes are written by AI from computer transcripts and are not reviewed. The texts are from Sefaria, under the licenses that `contents.json.gzip` names, most of which don't allow commercial use.

Parse the files with [`chassidus_archive_data`](https://pub.dev/packages/chassidus_archive_data), whose README has an example. This package has no code beyond the asset names, and no Flutter dependency.

## Versions

`1.<YYYYMMDD>.<n>`: the major version is the version of the format, the minor is the day the data was built. Any `^1.x` constraint accepts newer data, and the app's `pubspec.lock` pins what it ships.
