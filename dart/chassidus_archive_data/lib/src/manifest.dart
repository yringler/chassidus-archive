import 'dart:convert';

import 'parse.dart' show archiveSchema;

/// Where the archive serves its data.
final archiveDataServer = Uri.https('app-data.shiurim.torahlearningtools.com');

/// The path of the catalog. Parse it with `parseCatalog`.
const catalogFile = 'catalog.json';

/// The path of the sefarim's tables of contents. Parse it with
/// `parseLibrary`.
const contentsFile = 'contents.json';

/// The path of a file of class notes, by the number a recording has for it
/// (`Recording.notesPack`). Parse it with `parseNotes`.
String notesFile(int pack) => 'notes/$pack.json';

/// The path of a file of chapters, by the number a chapter has for it
/// (`BookChapter.pack`). Parse it with `parseChapters`.
String textsFile(int pack) => 'texts/$pack.json';

/// The path of a file of study guides, by the number a chapter has for it
/// (`BookChapter.guidesPack`). Parse it with `parseGuides`.
String guidesFile(int pack) => 'guides/$pack.json';

/// The address, under the server's, of the manifest of the data that this
/// package reads.
const manifestAddress = 'v$archiveSchema/manifest.json';

/// The address of a file, under the server's. What is there never changes.
String fileAddress(ArchiveFile file) =>
    'v$archiveSchema/files/${file.sha256}.json.gz';

/// The files of one build. They fit together, and not with another build's.
final class ArchiveManifest {
  const ArchiveManifest({required this.build, required this.files});

  /// Names what is in the files: the same files, the same build.
  final String build;

  /// By path.
  final Map<String, ArchiveFile> files;
}

final class ArchiveFile {
  const ArchiveFile({
    required this.path,
    required this.bytes,
    required this.sha256,
  });

  final String path;

  /// Of the file as it is served, gzipped.
  final int bytes;
  final String sha256;
}

ArchiveManifest parseManifest(String text) {
  final data = jsonDecode(text);
  if (data is! Map<String, Object?> || data['schema'] != archiveSchema) {
    throw const FormatException('Not a manifest of this format');
  }
  return ArchiveManifest(
    build: data['build']! as String,
    files: {
      for (final f
          in (data['files']! as List<Object?>).cast<Map<String, Object?>>())
        f['path']! as String: ArchiveFile(
          path: f['path']! as String,
          bytes: f['bytes']! as int,
          sha256: f['sha256']! as String,
        ),
    },
  );
}
