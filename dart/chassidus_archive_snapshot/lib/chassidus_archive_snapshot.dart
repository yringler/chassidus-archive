/// The Chassidus Shiurim Archive's data, as Flutter assets of this package.
///
/// Load a file with `rootBundle.load` and parse it with
/// `package:chassidus_archive_data`.
library;

const _data = 'packages/chassidus_archive_snapshot/data/v1';

/// The catalog. Parse it with `parseCatalog`.
const catalogAsset = '$_data/catalog.json.gzip';

/// The sefarim's tables of contents. Parse it with `parseLibrary`.
const contentsAsset = '$_data/contents.json.gzip';

/// A file of class notes, by the number a recording has for it
/// (`Recording.notesPack`). Parse it with `parseNotes`.
String notesAsset(int pack) => '$_data/notes/$pack.json.gzip';

/// A file of chapters, by the number a chapter has for it
/// (`BookChapter.pack`). Parse it with `parseChapters`.
String textsAsset(int pack) => '$_data/texts/$pack.json.gzip';
