import 'dart:io';
import 'dart:typed_data';

import 'package:chassidus_archive_data/chassidus_archive_data.dart';
import 'package:test/test.dart';

/// Every file that was built, read with the parser an app uses: data whose
/// parts don't fit is never deployed. `APP_DATA` names the folder
/// (../../README.md); without it there is nothing to read.
void main() {
  final folder = Platform.environment['APP_DATA'];
  if (folder == null) {
    test('the built data', () {}, skip: 'APP_DATA is not set');
    return;
  }
  final root = Directory(folder).absolute.uri;
  final manifest = parseManifest(
    File.fromUri(root.resolve(manifestAddress)).readAsStringSync(),
  );
  Uint8List load(String path) => File.fromUri(
    root.resolve(fileAddress(manifest.files[path]!)),
  ).readAsBytesSync();

  test('every file is there, whole, and small enough to serve', () {
    for (final f in manifest.files.values) {
      expect(load(f.path).length, f.bytes, reason: f.path);
      expect(f.bytes, lessThan(5000000), reason: f.path);
    }
  });

  final catalog = parseCatalog(load(catalogFile));
  final books = parseLibrary(load(contentsFile));

  test('the catalog has its classes, each with an id and audio of its own', () {
    expect(catalog.recordings.length, greaterThan(50000));
    expect(
      {for (final r in catalog.recordings) r.id}.length,
      catalog.recordings.length,
    );
    for (final r in catalog.recordings) {
      expect(Uri.parse(r.audioUrl).isAbsolute, isTrue, reason: r.id);
    }
    for (final g in catalog.groups) {
      expect(g.recordings.length, greaterThan(1), reason: g.id);
      expect(g.recordings.every((r) => r.group == g), isTrue, reason: g.id);
    }
  });

  test('a class of a round is on what the round is of', () {
    final rounds = catalog.recordings.where((r) => r.round != null);
    expect(rounds.length, greaterThan(5000));
    for (final r in rounds) {
      expect(r.speaker, isNotNull, reason: r.id);
      expect(r.round!.name.text, isNotEmpty, reason: r.id);
    }
  });

  test('an old id leads to one that is here, and is not here itself', () {
    final ids = {for (final r in catalog.recordings) r.id};
    final groups = {for (final g in catalog.groups) g.id};
    expect(catalog.movedRecordings, isNotEmpty);
    expect(catalog.movedRecordings.keys.where(ids.contains), isEmpty);
    expect(ids.containsAll(catalog.movedRecordings.values), isTrue);
    expect(catalog.movedGroups.keys.where(groups.contains), isEmpty);
    expect(groups.containsAll(catalog.movedGroups.values), isTrue);
  });

  test('every class that says it has notes has them', () {
    final byPack = <int, List<String>>{};
    for (final r in catalog.recordings) {
      if (r.notesPack case final pack?) (byPack[pack] ??= []).add(r.id);
    }
    expect(byPack, isNotEmpty);
    byPack.forEach((pack, ids) {
      final notes = parseNotes(load(notesFile(pack)));
      expect(notes.keys.toSet(), ids.toSet());
      expect(notes.values.every((n) => n.notice.text.isNotEmpty), isTrue);
    });
  });

  test('every chapter has its text, and its classes read lines of it', () {
    final ids = <String>{};
    final lines = <String>{};
    final reads = <int>{};
    final opens = <int>{};
    final over = <String>{};
    final packs = <int, Map<String, ChapterText>>{};
    final chapters = <String, BookChapter>{};
    void find(BookNode node) {
      node.nodes.forEach(find);
      for (final c in node.chapters) {
        chapters[c.id] = c;
      }
    }

    for (final b in books) {
      b.nodes.forEach(find);
    }
    void visit(BookNode node) {
      node.nodes.forEach(visit);
      for (final c in node.chapters) {
        expect(ids.add(c.id), isTrue, reason: c.id);
        final text = (packs[c.pack] ??= parseChapters(
          load(textsFile(c.pack)),
          (id) => chapters[id]!,
        ))[c.id]!;
        expect(text.lines, isNotEmpty, reason: c.id);
        for (final l in text.lines) {
          expect(lines.add(l.id), isTrue, reason: '${c.id} ${l.id}');
        }
        expect(text.readings.keys.toSet(), c.recordings.toSet());
        reads.addAll(c.recordings);
        opens.addAll(c.opens);
        expect(c.recordings.toSet().containsAll(c.opens), isTrue);
        expect(c.recordings.toSet().containsAll(c.over.keys), isTrue);
        over.addAll(c.over.values);
        for (final r in text.readings.values.expand((r) => r)) {
          expect(r.line, inInclusiveRange(0, text.lines.length - 1));
          final length = text.lines[r.line].text.length;
          expect(r.words, isNotEmpty, reason: c.id);
          for (final w in r.words) {
            if (w.start < r.start ||
                w.end > r.end ||
                w.from < 0 ||
                w.from >= w.to ||
                w.to > length) {
              fail('${c.id} ${text.lines[r.line].id}: ${w.from}-${w.to}');
            }
          }
        }
      }
    }

    for (final b in books) {
      b.nodes.forEach(visit);
      expect(b.credits, isNotEmpty);
    }

    final byId = {for (final r in catalog.recordings) r.id: r};
    final guidePacks = {for (final c in chapters.values) ?c.guidesPack};
    expect(guidePacks, isNotEmpty);
    final guided = <String>{};
    for (final pack in guidePacks) {
      parseGuides(load(guidesFile(pack))).forEach((id, c) {
        expect(chapters[id]!.guidesPack, pack, reason: id);
        guided.add(id);
        expect(c.notice.text, isNotEmpty);
        expect(c.guides, isNotEmpty);
        final own = {
          for (final l in packs[chapters[id]!.pack]![id]!.lines) l.id,
        };
        for (final g in c.guides) {
          for (final k in g.classes) {
            expect(byId[k.recording]!.speaker!.id, g.speaker, reason: id);
            if (k.continuesIn case final on?) expect(chapters, contains(on));
          }
          for (final p in g.sections.expand((s) => s.passages)) {
            expect(own.containsAll(p.lines), isTrue, reason: id);
            for (final x in p.phrases) {
              expect(own.containsAll(x.lines), isTrue, reason: id);
            }
            for (final a in [
              for (final x in p.phrases) ?x.clip,
              for (final b in p.blocks) ...b.clips,
            ]) {
              expect(byId, contains(a.recording), reason: id);
              expect(a.end, greaterThanOrEqualTo(a.start), reason: id);
            }
          }
        }
      });
    }
    expect(guided, {
      for (final c in chapters.values)
        if (c.guidesPack != null) c.id,
    });
    expect(ids.length, greaterThan(1500));
    expect(ids.containsAll(over), isTrue);
    expect(opens, reads, reason: 'each class opens at a chapter');
  });
}
