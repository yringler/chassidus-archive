# chassidus_archive_data

Dart models and parser for the [Chassidus Shiurim Archive](https://archive.shiurim.torahlearningtools.com): classes on Chassidus and the Rambam by many teachers, what each is about, AI-generated notes on them, and the text of the sefarim they teach with the times each class reads each line.

The files come from [`chassidus_archive_snapshot`](https://pub.dev/packages/chassidus_archive_snapshot), which bundles them as Flutter assets. This package is pure Dart and reads bytes, so it doesn't care where they come from.

```dart
import 'package:chassidus_archive_data/chassidus_archive_data.dart';
import 'package:chassidus_archive_snapshot/chassidus_archive_snapshot.dart';
import 'package:flutter/services.dart';

Future<Uint8List> asset(String key) async =>
    Uint8List.sublistView(await rootBundle.load(key));

final catalog = parseCatalog(await asset(catalogAsset));
final books = parseLibrary(await asset(contentsAsset));

final recording = catalog.recordings.first;
if (recording.notesPack case final pack?) {
  final notes = parseNotes(await asset(notesAsset(pack)))[recording.id]!;
  print('${notes.notice}\n${notes.summary}');
}
```

The catalog holds more than 50,000 classes. Parse it once, off the UI isolate if a frame matters.

## What an app that shows this owes

- The notes are written by AI from computer transcripts, and nobody checked them. Show `RecordingNotes.notice` above them.
- The texts have licenses that ask for the edition to be named: `ArchiveBook.credits`. Most don't allow commercial use.
- When a saved id isn't in the catalog, look it up in `ArchiveCatalog.movedRecordings` or `movedGroups`: a class found to be a copy of another leaves the catalog, and these say which one stayed.
- Name where the recordings come from (`ArchiveCatalog.sources`), and link a class to its page there (`Recording.sourceUrl`).
- The Rebbe is not one of the teachers. Don't count or rank him with them (`Speaker.isRebbe`).
