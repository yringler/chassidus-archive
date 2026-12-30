import 'dart:convert';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:chassidus_archive_data/chassidus_archive_data.dart';
import 'package:test/test.dart';

Uint8List pack(Object? value) => Uint8List.fromList(
  const GZipEncoder().encodeBytes(utf8.encode(jsonEncode(value))),
);

Map<String, Object?> catalog({int schema = 2}) => {
  'schema': schema,
  'subjects': [
    {
      'id': 'sec:x:1',
      'facet': 'section',
      'name': ['Chapter 1', 'פרק א'],
      'parent': 1,
      'ord': 1,
    },
    {
      'id': 'work:x',
      'facet': 'work',
      'name': [null, 'ספר'],
      'short': ['X', null],
      'parent': null,
      'ord': 2,
    },
  ],
  'speakers': [
    {
      'id': 87,
      'name': ['The Rebbe', 'הרבי'],
      'role': 'rebbe',
    },
  ],
  'groups': [
    {
      'id': 's-1',
      't': 'סדרה',
      'r': [1, 0],
    },
  ],
  'moved': {
    'recordings': {'4': '5'},
    'groups': {'s-0': 's-1'},
  },
  'play_bases': ['https://a/'],
  'link_bases': ['https://s/'],
  'sources': [
    {
      'name': ['A', 'א'],
      'url': null,
    },
  ],
  'recordings': {
    'id': ['5', 'g-1'],
    'title': ['א', 'ב'],
    'speaker': [87, null],
    'seconds': [61, null],
    'lang': ['yi', null],
    'part': [2, 1],
    'subjects': [
      [0],
      <int>[],
    ],
    'group': [0, 0],
    'play_base': [0, 0],
    'play': ['5.mp3', 'g.mp3'],
    'link_base': [0, null],
    'link': ['5', null],
    'notes': [3, null],
    'round': [0, null],
  },
  'rounds': [
    {
      'id': '5780-5781',
      'name': ['Series 1 · 5780–5781', null],
      'about': 0,
      'ord': 1,
    },
  ],
};

void main() {
  test('the catalog, joined up', () {
    final c = parseCatalog(pack(catalog()));
    final [first, second] = c.recordings;
    expect(first.audioUrl, 'https://a/5.mp3');
    expect(first.sourceUrl, 'https://s/5');
    expect(first.duration, const Duration(seconds: 61));
    expect(first.language, SpokenLanguage.yiddish);
    expect(first.speaker!.isRebbe, isTrue);
    expect(first.notesPack, 3);
    expect(first.subjects.single.parent!.id, 'work:x');
    expect(first.subjects.single.parent!.name.isHebrew, isTrue);
    expect(first.subjects.single.parent!.short.text, 'X');
    expect(c.groups.single.recordings, [second, first]);
    expect(c.movedRecordings, {'4': '5'});
    expect(c.movedGroups, {'s-0': 's-1'});
    expect([
      second.speaker,
      second.duration,
      second.language,
      second.sourceUrl,
    ], everyElement(isNull));
  });

  test('the round a class is from', () {
    final [first, second] = parseCatalog(pack(catalog())).recordings;
    expect(first.round!.id, '5780-5781');
    expect(first.round!.about, first.subjects.single);
    expect(first.round!.order, 1);
    expect(second.round, isNull);
  });

  test('a format it does not know is refused', () {
    expect(() => parseCatalog(pack(catalog(schema: 1))), throwsFormatException);
  });

  test('the manifest says where each file is served', () {
    final file = {'path': 'catalog.json', 'bytes': 7, 'sha256': 'ab'};
    final m = parseManifest(
      jsonEncode({
        'schema': 2,
        'build': 'b',
        'files': [file],
      }),
    );
    expect(m.files[catalogFile]!.bytes, 7);
    expect(fileAddress(m.files[catalogFile]!), 'v2/files/ab.json.gz');
    expect(
      () => parseManifest('{"schema": 3, "build": "b", "files": []}'),
      throwsFormatException,
    );
    expect(() => parseManifest('<html>'), throwsFormatException);
  });

  test('notes', () {
    final n = parseNotes(
      pack({
        '5': {
          'notice': ['AI', 'בינה'],
          'langs': ['en'],
          'summary': null,
          'outline': [
            [
              1.5,
              ['Start', null],
              null,
            ],
          ],
          'questions': [
            [
              2,
              ['Why?', null],
            ],
          ],
          'stories': <Object?>[],
        },
      }),
    )['5']!;
    expect(n.summary, isNull);
    expect(n.outline.single.start, const Duration(milliseconds: 1500));
    expect(n.questions.single.title.text, 'Why?');
  });

  test('a book and a chapter of it', () {
    final chapter = {
      'sec': 'x:1',
      'name': ['Chapter 1', null],
      'n': 1,
      'pack': 0,
      'classes': [1],
      'opens': [1],
    };
    ArchiveBook read() => parseLibrary(
      pack({
        'books': [
          {
            'id': 'x',
            'name': ['X', null],
            'credits': [
              {
                'edition': ['E', null],
                'copyright': 'C',
                'license': 'L',
              },
            ],
            'nodes': [
              {
                'id': 'x/a',
                'name': ['A', null],
                'nodes': <Object?>[],
                'chapters': [chapter],
              },
            ],
          },
        ],
      }),
    ).single;
    final book = read();
    expect(book.nodes.single.chapters.single.number, 1);
    expect(book.nodes.single.chapters.single.opens, [1]);
    expect(book.nodes.single.chapters.single.over, isEmpty);

    chapter['over'] = [
      [1, 'x:2'],
    ];
    expect(read().nodes.single.chapters.single.over, {1: 'x:2'});

    expect(read().nodes.single.chapters.single.guidesPack, isNull);
    chapter['guides'] = 3;
    expect(read().nodes.single.chapters.single.guidesPack, 3);

    BookChapter only(String _) => book.nodes.single.chapters.single;
    Uint8List file(List<Object?> stays) => pack({
      'x:1': {
        'lines': [
          ['aaaa', 'א'],
          ['bbbb', 'ב', 1],
        ],
        'stays': stays,
      },
    });
    final text = parseChapters(
      file([
        [
          [0.5, 3, 1, <Object?>[]],
          [
            4,
            9,
            0,
            [
              [4, 5.5, 0, 1],
              [8, 9, 0, 1],
            ],
          ],
        ],
      ]),
      only,
    )['x:1']!;
    expect([for (final l in text.lines) l.isNote], [false, true]);
    final [before, reading] = text.readings[1]!;
    expect(before.line, 1);
    expect(before.words, isEmpty);
    expect(
      [for (final w in reading.words) (w.start, w.end, w.from, w.to)],
      [
        (const Duration(seconds: 4), const Duration(milliseconds: 5500), 0, 1),
        (const Duration(seconds: 8), const Duration(seconds: 9), 0, 1),
      ],
    );
    // The contents of one build and the text of another.
    expect(() => parseChapters(file([]), only), throwsFormatException);
  });

  test('the study guides of a chapter', () {
    final guides = parseGuides(
      pack({
        'x:1': {
          'notice': ['Written by AI', 'נכתב בבינה מלאכותית'],
          'guides': [
            {
              'speaker': 87,
              'title': 'One',
              'overview': 'About',
              'classes': [
                ['5', 1.5, 90, 'x:2'],
                ['g-1', null, null, null],
              ],
              'sections': [
                {
                  'title': 'S',
                  'summary': 'Sum',
                  'passages': [
                    {
                      'lines': ['aaaa'],
                      'phrases': [
                        [
                          'א',
                          ['aaaa'],
                          'a',
                          [0, 2, 3.5],
                        ],
                        [
                          'ב',
                          ['aaaa'],
                          '',
                          [0, 4, 5],
                        ],
                        ['ג', <String>[]],
                      ],
                      'blocks': [
                        {
                          'kind': 'question',
                          'question': 'Why?',
                          'askedBy': 'student',
                          'text': 'So',
                          'audio': [
                            [1, 7, 8],
                          ],
                          'elsewhere': true,
                        },
                        {
                          'kind': 'later',
                          'text': 'New',
                          'audio': <Object?>[],
                          'join': true,
                        },
                      ],
                    },
                    {
                      'lines': ['bbbb'],
                      'skip': 'read-only',
                      'blocks': <Object?>[],
                    },
                  ],
                },
              ],
            },
          ],
        },
      }),
    )['x:1']!;
    expect(guides.notice.en, 'Written by AI');
    final guide = guides.guides.single;
    final only = guide.classes.single;
    expect((only.recording, only.continuesIn), ('5', 'x:2'));
    expect(only.start, const Duration(milliseconds: 1500));

    final [first, second] = guide.sections.single.passages;
    expect([for (final p in first.phrases) p.translation], ['a', null, null]);
    expect(
      [for (final p in first.phrases) p.clip?.recording],
      ['5', '5', null],
    );
    final [asked, later] = first.blocks;
    expect((asked.kind, asked.askedBy), (GuideBlockKind.question, 'student'));
    expect((asked.isElsewhere, asked.joins), (true, false));
    expect(asked.clips.single.recording, 'g-1');
    expect(later.kind, GuideBlockKind.explanation);
    expect(later.joins, isTrue);
    expect((first.skip, second.skip), (null, GuideSkip.readOnly));
  });
}
