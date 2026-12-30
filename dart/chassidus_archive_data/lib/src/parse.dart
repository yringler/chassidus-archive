import 'dart:convert';
import 'dart:typed_data';

import 'package:archive/archive.dart';

import 'bilingual.dart';
import 'catalog.dart';
import 'guides.dart';
import 'library.dart';
import 'notes.dart';

/// The version of the format this package reads.
const archiveSchema = 2;

typedef _Json = Map<String, Object?>;

Object? _unpack(Uint8List file) => utf8.decoder
    .fuse(json.decoder)
    .convert(const GZipDecoder().decodeBytes(file));

Duration _seconds(Object? s) =>
    Duration(milliseconds: ((s! as num) * 1000).round());

ArchiveCatalog parseCatalog(Uint8List file) {
  final data = _unpack(file)! as _Json;
  if (data['schema'] != archiveSchema) {
    throw FormatException('Catalog format ${data['schema']}');
  }
  List<Object?> list(String key) => data[key]! as List<Object?>;

  // A parent can come after its child in the list, so subjects are made as
  // they are asked for.
  final rawSubjects = list('subjects');
  final made = List<Subject?>.filled(rawSubjects.length, null);
  Subject subject(int i) {
    if (made[i] case final done?) return done;
    final s = rawSubjects[i]! as _Json;
    final name = Bilingual.fromJson(s['name']! as List<Object?>);
    final short = Bilingual.orNull(s['short']);
    return made[i] = Subject(
      id: s['id']! as String,
      facet: s['facet']! as String,
      name: name,
      short: Bilingual(short?.en ?? name.en, short?.he ?? name.he),
      parent: switch (s['parent']) {
        final int p => subject(p),
        _ => null,
      },
      order: s['ord']! as int,
    );
  }

  final subjects = [for (var i = 0; i < rawSubjects.length; i++) subject(i)];
  final speakers = [
    for (final s in list('speakers').cast<_Json>())
      Speaker(
        id: s['id']! as int,
        name: Bilingual.fromJson(s['name']! as List<Object?>),
        role: switch (s['role']) {
          'rebbe' => SpeakerRole.rebbe,
          'rebbe_collection' => SpeakerRole.rebbeCollection,
          'collection' => SpeakerRole.collection,
          _ => SpeakerRole.teacher,
        },
      ),
  ];
  final speakerOf = {for (final s in speakers) s.id: s};
  final rawGroups = list('groups').cast<_Json>();
  final groups = [
    for (final g in rawGroups)
      RecordingGroup(id: g['id']! as String, title: g['t']! as String),
  ];
  final rounds = [
    for (final r in list('rounds').cast<_Json>())
      Round(
        id: r['id']! as String,
        name: Bilingual.fromJson(r['name']! as List<Object?>),
        about: subjects[r['about']! as int],
        order: r['ord']! as int,
      ),
  ];
  final languages = {for (final l in SpokenLanguage.values) l.code: l};
  final playBases = list('play_bases').cast<String>();
  final linkBases = list('link_bases').cast<String>();

  final r = data['recordings']! as _Json;
  List<Object?> column(String key) => r[key]! as List<Object?>;
  final id = column('id');
  final title = column('title');
  final speaker = column('speaker');
  final seconds = column('seconds');
  final lang = column('lang');
  final part = column('part');
  final about = column('subjects');
  final group = column('group');
  final round = column('round');
  final playBase = column('play_base');
  final play = column('play');
  final linkBase = column('link_base');
  final link = column('link');
  final notes = column('notes');

  final recordings = [
    for (var i = 0; i < id.length; i++)
      Recording(
        index: i,
        id: id[i]! as String,
        title: title[i]! as String,
        speaker: speakerOf[speaker[i]],
        duration: seconds[i] == null ? null : _seconds(seconds[i]),
        language: languages[lang[i]],
        part: part[i] as int?,
        subjects: [
          for (final s in about[i]! as List<Object?>) subjects[s! as int],
        ],
        group: switch (group[i]) {
          final int g => groups[g],
          _ => null,
        },
        round: switch (round[i]) {
          final int n => rounds[n],
          _ => null,
        },
        audioUrl: '${playBases[playBase[i]! as int]}${play[i]}',
        sourceUrl: switch (linkBase[i]) {
          final int b => '${linkBases[b]}${link[i]}',
          _ => null,
        },
        notesPack: notes[i] as int?,
      ),
  ];
  for (var i = 0; i < groups.length; i++) {
    groups[i].recordings = [
      for (final o in rawGroups[i]['r']! as List<Object?>)
        recordings[o! as int],
    ];
  }

  final moved = data['moved']! as _Json;
  Map<String, String> ids(String key) =>
      (moved[key]! as _Json).cast<String, String>();

  return ArchiveCatalog(
    subjects: subjects,
    speakers: speakers,
    groups: groups,
    recordings: recordings,
    sources: [
      for (final s in list('sources').cast<_Json>())
        Source(
          name: Bilingual.fromJson(s['name']! as List<Object?>),
          url: s['url'] as String?,
        ),
    ],
    movedRecordings: ids('recordings'),
    movedGroups: ids('groups'),
  );
}

/// The books, in order.
List<ArchiveBook> parseLibrary(Uint8List file) {
  Bilingual name(_Json j) => Bilingual.fromJson(j['name']! as List<Object?>);
  List<_Json> list(_Json j, String key) =>
      (j[key]! as List<Object?>).cast<_Json>();

  BookNode node(_Json n) => BookNode(
    id: n['id']! as String,
    name: name(n),
    nodes: [for (final c in list(n, 'nodes')) node(c)],
    chapters: [
      for (final c in list(n, 'chapters'))
        BookChapter(
          id: c['sec']! as String,
          name: name(c),
          number: c['n'] as int?,
          pack: c['pack']! as int,
          recordings: (c['classes']! as List<Object?>).cast<int>(),
          opens: (c['opens']! as List<Object?>).cast<int>(),
          over: {
            for (final o in (c['over'] as List<Object?>? ?? const []))
              (o! as List<Object?>)[0]! as int:
                  (o as List<Object?>)[1]! as String,
          },
          guidesPack: c['guides'] as int?,
        ),
    ],
  );

  return [
    for (final b in list(_unpack(file)! as _Json, 'books'))
      ArchiveBook(
        id: b['id']! as String,
        name: name(b),
        nodes: [for (final n in list(b, 'nodes')) node(n)],
        credits: [
          for (final c in list(b, 'credits'))
            BookCredit(
              edition: Bilingual.fromJson(c['edition']! as List<Object?>),
              copyright: c['copyright']! as String,
              license: c['license']! as String,
            ),
        ],
      ),
  ];
}

/// A file of notes, by [Recording.id].
Map<String, RecordingNotes> parseNotes(Uint8List file) {
  List<NoteMoment> moments(Object? list) => [
    for (final m in (list! as List<Object?>).cast<List<Object?>>())
      NoteMoment(
        start: _seconds(m[0]),
        title: Bilingual.fromJson(m[1]! as List<Object?>),
        text: m.length > 2 ? Bilingual.orNull(m[2]) : null,
      ),
  ];

  return (_unpack(file)! as _Json).map((id, value) {
    final n = value! as _Json;
    return MapEntry(
      id,
      RecordingNotes(
        notice: Bilingual.fromJson(n['notice']! as List<Object?>),
        languages: (n['langs']! as List<Object?>).cast<String>(),
        summary: Bilingual.orNull(n['summary']),
        outline: moments(n['outline']),
        questions: moments(n['questions']),
        stories: moments(n['stories']),
      ),
    );
  });
}

/// A file of chapters, by [BookChapter.id]. Which classes read them is in the
/// contents: [chapter] gives the chapter of an id, from [parseLibrary]'s books
/// of the same build.
Map<String, ChapterText> parseChapters(
  Uint8List file,
  BookChapter Function(String id) chapter,
) => (_unpack(file)! as _Json).map((id, value) {
  final c = value! as _Json;
  final recordings = chapter(id).recordings;
  final stays = (c['stays']! as List<Object?>).cast<List<Object?>>();
  if (stays.length != recordings.length) {
    throw FormatException('$id is not of the same build as the contents');
  }
  return MapEntry(
    id,
    ChapterText(
      lines: [
        for (final l in (c['lines']! as List<Object?>).cast<List<Object?>>())
          TextLine(
            id: l[0]! as String,
            text: l[1]! as String,
            isNote: l.length > 2,
          ),
      ],
      readings: {
        for (final (i, own) in stays.indexed)
          recordings[i]: [
            for (final v in own.cast<List<Object?>>())
              Reading(
                start: _seconds(v[0]),
                end: _seconds(v[1]),
                line: v[2]! as int,
                words: [
                  for (final w
                      in (v[3]! as List<Object?>).cast<List<Object?>>())
                    WordsRead(
                      start: _seconds(w[0]),
                      end: _seconds(w[1]),
                      from: w[2]! as int,
                      to: w[3]! as int,
                    ),
                ],
              ),
          ],
      },
    ),
  );
});

/// A file of study guides, by [BookChapter.id].
Map<String, ChapterGuides> parseGuides(Uint8List file) =>
    (_unpack(file)! as _Json).map((id, value) {
      final c = value! as _Json;
      return MapEntry(
        id,
        ChapterGuides(
          notice: Bilingual.fromJson(c['notice']! as List<Object?>),
          guides: [
            for (final g in (c['guides']! as List<Object?>).cast<_Json>())
              _guide(g),
          ],
        ),
      );
    });

ChapterGuide _guide(_Json g) {
  List<_Json> list(_Json j, String key) =>
      (j[key]! as List<Object?>).cast<_Json>();
  List<String> lines(Object? l) => (l! as List<Object?>).cast<String>();

  final classes = (g['classes']! as List<Object?>).cast<List<Object?>>();
  GuideClip clip(Object? json) {
    final [of, start, end] = json! as List<Object?>;
    return GuideClip(
      recording: classes[of! as int][0]! as String,
      start: _seconds(start),
      end: _seconds(end),
    );
  }

  GuidePhrase phrase(List<Object?> p) => GuidePhrase(
    hebrew: p[0]! as String,
    lines: lines(p[1]),
    translation: switch (p.elementAtOrNull(2)) {
      final String t when t.isNotEmpty => t,
      _ => null,
    },
    clip: p.length > 3 ? clip(p[3]) : null,
  );

  GuideBlock block(_Json b) => GuideBlock(
    // A kind that came after this version is shown as plain text.
    kind:
        GuideBlockKind.values.asNameMap()[b['kind']] ??
        GuideBlockKind.explanation,
    title: b['title'] as String?,
    question: b['question'] as String?,
    askedBy: b['askedBy'] as String?,
    text: b['text']! as String,
    clips: [for (final a in b['audio']! as List<Object?>) clip(a)],
    joins: b['join'] == true,
    isElsewhere: b['elsewhere'] == true,
  );

  return ChapterGuide(
    speaker: g['speaker']! as int,
    title: g['title']! as String,
    overview: g['overview']! as String,
    classes: [
      // One with no times is only taken from.
      for (final c in classes)
        if (c[1] != null)
          GuideClass(
            recording: c[0]! as String,
            start: _seconds(c[1]),
            end: _seconds(c[2]),
            continuesIn: c[3] as String?,
          ),
    ],
    sections: [
      for (final s in list(g, 'sections'))
        GuideSection(
          title: s['title']! as String,
          summary: s['summary']! as String,
          passages: [
            for (final p in list(s, 'passages'))
              GuidePassage(
                lines: lines(p['lines']),
                skip: switch (p['skip']) {
                  null => null,
                  'read-only' => GuideSkip.readOnly,
                  _ => GuideSkip.noRecording,
                },
                phrases: [
                  for (final x in p['phrases'] as List<Object?>? ?? const [])
                    phrase(x! as List<Object?>),
                ],
                blocks: [for (final b in list(p, 'blocks')) block(b)],
              ),
          ],
        ),
    ],
  );
}
