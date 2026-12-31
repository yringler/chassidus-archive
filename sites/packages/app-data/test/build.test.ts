/** What the phone app gets of the archive. Everything here is invented. */
import type { FollowChapter, FollowVisit, LineGuideChapter, RecordingNotes, Subject, TextChapter } from '@tlt/data/types';
import { describe, expect, it } from 'vitest';
import { catalogOf, closes, contentsOf, guideOf, lineOf, notesOf, staysOf, type Inputs } from '../src/build';

const subject = (s: Partial<Subject> & Pick<Subject, 'sid' | 'facet'>): Subject =>
  ({ parent: null, ord: 0, label_en: s.sid, label_he: null, ...s }) as Subject;

const subjects = [
  subject({ sid: 'work:x', facet: 'work', label_he: 'ספר' }),
  subject({ sid: 'sec:x:1', facet: 'section', parent: 0 }),
  subject({ sid: 'tag:t', facet: 'tag' }),
  subject({ sid: 'piece:m', facet: 'piece', parent: 1 }),
  subject({ sid: 'piece:folder', facet: 'piece', parent: 0 }),
  subject({ sid: 'topic:unused', facet: 'topic' }),
];

/** Six recordings: 0 and 5 in a series, 1 a copy of 0, 2 a duplicate, 3 has no audio, 4 is a piece of 0. */
const inputs = {
  index: {
    n: 6,
    id: ['a', 'b', 'c', 'd', 'e', 'f'], t: ['A', 'B', 'C', 'D', 'E', 'F'], sp: [1, 1, 1, 1, 1, 2], d: [60, 60, 60, 60, 60, null],
    l: ['en', 'en', 'en', 'en', 'en', null], p: [1, 1, 1, 1, 1, 2], f: [[3, 2], [], [], [], [], [4]],
    c: [null, 0, null, null, null, null], dup: [0, 0, 1, 0, 0, 0], pc: [null, null, null, null, 0, null],
    se: [7, 7, 7, 7, 7, 7], u: [null, null, null, null, null, null],
  },
  audio: { play_bases: ['https://p/'], link_bases: [], pb: [0, 0, 0, null, 0, 0], pu: ['a', 'b', 'c', null, 'e', 'f'], lb: [null, null, null, null, null, null], lu: [null, null, null, null, null, null] },
  subjects,
  speakers: [{ id: 1, name_en: 'One', name_he: null, role: 'teacher' }, { id: 2, name_en: 'Two', name_he: null, role: 'rebbe' }, { id: 3, name_en: 'None', name_he: null, role: 'teacher' }],
  series: [{ id: 7, name: 'Series', r: [5, 0, 1] }],
  units: [],
  pieces: [{ sid: 'piece:m', kind: 'maamar' }, { sid: 'piece:folder', kind: 'folder' }],
  manifest: { build: 'b', counts: { by_src: {} } },
  rounds: new Map([
    [0, { key: '5780', about: 'piece:m', no: 1, ord: 1, he: 'סדרה 1', en: 'Series 1', year: 5780, method: 'pass' }],
    [5, { key: '5781', about: 'piece:folder', no: null, ord: 2, he: 'x', en: 'x', year: 5781, method: 'pass' }],
  ]),
  retired: [{ id: 3, to: 7 }, { id: 4, to: 99 }],
} as unknown as Inputs;

describe('the catalog', () => {
  const { catalog, at } = catalogOf(inputs);

  it('has each recording that plays, once', () => {
    expect(catalog.recordings.id).toEqual(['a', 'f']);
    expect([...at]).toEqual([[0, 0], [5, 1]]);
  });

  it('says where what an old id named is now, if it is here', () => {
    expect(catalog.moved).toEqual({ recordings: { b: 'a' }, groups: { 's-3': 's-7' } });
  });

  it('leaves out the test uploads', () => {
    const id = ['a', 'b', 'c', 'd', 'e', '20330'];
    expect(catalogOf({ ...inputs, index: { ...inputs.index, id } } as Inputs).catalog.recordings.id).toEqual(['a']);
  });

  it('keeps the subjects a reader can browse, with what they are under', () => {
    expect(catalog.subjects.map((s) => [s.id, s.parent])).toEqual([['work:x', null], ['sec:x:1', 0], ['piece:m', 1]]);
    expect(catalog.recordings.subjects).toEqual([[2], []]);
  });

  it('keeps a series in its own order, and only the speakers who are heard', () => {
    expect(catalog.groups).toEqual([{ id: 's-7', t: 'Series', r: [1, 0] }]);
    expect(catalog.recordings.group).toEqual([0, 0]);
    expect(catalog.speakers.map((s) => s.role)).toEqual(['teacher', 'rebbe']);
  });
});

describe('the rounds of what a teacher taught more than once', () => {
  it('are kept where what they are of is', () => {
    const { catalog } = catalogOf(inputs);
    expect(catalog.rounds).toEqual([{ id: '5780', name: ['Series 1', 'סדרה 1'], about: 2, ord: 1 }]);
    expect(catalog.recordings.round).toEqual([0, null]);
  });
});

describe('notes', () => {
  const notes = (n: Partial<RecordingNotes>): RecordingNotes =>
    ({ langs: ['en'], lang: 'en', made: '2026-12-25', map: false, rough: false, summary: null, outline: [], questions: [], moments: [], ...n }) as unknown as RecordingNotes;

  it('takes only the stories of the moments', () => {
    const moment = (kind: string, gist: [string, null] | null) => ({ s: 5, e: 9, kind, title: [kind, null], gist, extent: 'full' });
    const n = notesOf(notes({ moments: [moment('story', ['told', null]), moment('mashal', ['m', null]), moment('story', null)] as unknown as RecordingNotes['moments'] }))!;
    expect(n.stories).toEqual([[5, ['story', null], ['told', null]]]);
    expect(n.notice[0]).toMatch(/AI/);
  });

  it('is null when nothing is left to read', () => {
    expect(notesOf(notes({}))).toBeNull();
  });
});

describe('the stays of a class on a line', () => {
  const lines: TextChapter['lines'] = [{ id: 'a', p: 1, text: 'אבג דהו', verse: 12 }, { id: 'b', p: 2, text: 'זחט' }];
  const timed: FollowVisit[] = [{ s: 5, e: 9, p: 2, reads: [[5, 9, 0, 3]] }, { s: 10, e: 40, p: 1, reads: [[10, 12, 0, 3], [30, 40, 4, 7]] }];
  const visits = timed.map(({ s, e, p }) => ({ s, e, p }));

  it('say which characters are read when, counting the verse number in front', () => {
    const stays = staysOf('x:1', visits, timed, lines);
    expect(stays).toEqual([[5, 9, 1, [[5, 9, 0, 3]]], [10, 40, 0, [[10, 12, 5, 8], [30, 40, 9, 12]]]]);
    const [, , line, reads] = stays[1]!;
    expect(reads.map(([, , a, b]) => lineOf(lines[line]!)[1].slice(a, b))).toEqual(['אבג', 'דהו']);
  });

  it('must be the same in the text as on the sites', () => {
    expect(() => staysOf('x:1', visits, timed.slice(1), lines)).toThrow('build:texts');
    expect(() => staysOf('x:1', visits, [timed[1]!, timed[0]!], lines)).toThrow('build:texts');
  });
});

describe('the contents of a book', () => {
  const edition = { edition: { en: 'E', he: 'ה' }, copyright: 'C', license: 'L' };
  const chapter = (c: Partial<FollowChapter>): FollowChapter => ({ title_he: null, part: null, ...edition, ...c }) as FollowChapter;
  const list = [
    subject({ sid: 'work:r', facet: 'work' }),
    subject({ sid: 'sec:r:h', facet: 'section', parent: 0, label_en: 'Halachos' }),
    subject({ sid: 'sec:r:h/1', facet: 'section', parent: 1, label_en: 'Chapter 1', n: 1 } as Partial<Subject> & Pick<Subject, 'sid' | 'facet'>),
  ];
  const place = (): { pack: number; classes: number[]; opens: number[] } => ({ pack: 0, classes: [], opens: [] });

  it('names an introduction in both languages', () => {
    const intro = subject({ sid: 'sec:r:i', facet: 'section', parent: 0, label_en: 'Introduction', label_he: 'הקדמה', level: 'front_matter', n: null } as Partial<Subject> & Pick<Subject, 'sid' | 'facet'>);
    const book = contentsOf('r', [chapter({ sec: 'r:i', sids: ['sec:r:i'], title_he: 'הקדמה', part: { en: 'Introduction', he: 'הקדמה' } })], [...list, intro], place);
    expect(book.nodes[0]!.chapters[0]!.name).toEqual(['Introduction', 'הקדמה']);
  });

  it('puts a chapter under its halachos, in their part, and names the edition once', () => {
    const book = contentsOf('r', [
      chapter({ sec: 'r:h/1', sids: ['sec:r:h/1'], part: { en: 'Sefer', he: 'ספר' } }),
      chapter({ sec: 'r:m', sids: [], title_he: 'מאמר', part: { en: 'Sefer', he: 'ספר' } }),
    ], list, place);
    const [sefer] = book.nodes;
    expect(sefer!.nodes[0]!.name[0]).toBe('Halachos');
    expect(sefer!.nodes[0]!.chapters[0]).toMatchObject({ sec: 'r:h/1', n: 1 });
    expect(sefer!.chapters[0]).toMatchObject({ sec: 'r:m', n: null, name: [null, 'מאמר'] });
    expect(book.credits).toHaveLength(1);
  });
  it('numbers a verse, and sets Rashi and a note smaller', () => {
    expect([{ id: 'a', p: 1, text: 'אב', verse: 12 }, { id: 'b', p: 2, text: 'גד', verse: 12, by: 'rashi' as const }, { id: 'c', p: 1, text: 'הו' }, { id: 'd', p: 1, text: 'זח', breaks: [1] }].map(lineOf))
      .toEqual([['a', '(יב) אב'], ['b', 'גד', 1], ['c', 'הו'], ['d', 'זח', 1]]);
  });
  it('does not put one of Tehillim\'s books under itself', () => {
    const list = [
      subject({ sid: 'work:t', facet: 'work' }), subject({ sid: 'sec:t:1', facet: 'section', parent: 0, label_en: 'Book I' }), subject({ sid: 'sec:t:23', facet: 'section', parent: 1, n: 23 }),
    ];
    const [one] = contentsOf('t', [chapter({ sec: 't:1/23', sids: ['sec:t:23'], part: { en: 'Book I', he: 'ספר ראשון' } })], list, place).nodes;
    expect(one).toMatchObject({ name: ['Book I', 'ספר ראשון'], nodes: [], chapters: [{ sec: 't:1/23', n: 23 }] });
  });
});

describe('a study guide of a chapter', () => {
  const chapter: LineGuideChapter = {
    sec: 'x:1', title: 'T', overview: 'O', classes: [{ id: 'a', s: 0, e: 60, on: 'x:2' }],
    sections: [{ title: 'S', summary: 's', passages: [
      { lines: ['l1'], phrases: [{ he: 'א', lines: ['l1'], en: 'a', at: { id: 'a', s: 1, e: 2 } }, { he: 'ב', lines: ['l1'], at: { id: 'a', s: 3, e: 4 } }, { he: 'ג', lines: [] }],
        blocks: [{ kind: 'story', text: 'told', audio: [{ id: 'f', s: 5, e: 9 }], elsewhere: true }] },
      { lines: ['l2'], skip: 'no-recording', phrases: [], blocks: [] },
    ] }],
  };
  const all = new Set(['l1', 'l2']);

  it('names each class once, and last those it only takes from', () => {
    const g = guideOf(7, chapter, all, () => true);
    expect(g.classes).toEqual([['a', 0, 60, 'x:2'], ['f', null, null, null]]);
    expect(g.sections[0]?.passages).toEqual([
      { lines: ['l1'], phrases: [['א', ['l1'], 'a', [0, 1, 2]], ['ב', ['l1'], '', [0, 3, 4]], ['ג', []]], blocks: [{ kind: 'story', text: 'told', audio: [[1, 5, 9]], elsewhere: true }] },
      { lines: ['l2'], skip: 'no-recording', blocks: [] },
    ]);
  });
  it('must be on lines of the chapter, and of classes the app has', () => {
    expect(() => guideOf(7, chapter, new Set(['l1']), () => true)).toThrow(/l2/);
    expect(() => guideOf(7, chapter, all, (id) => id === 'a')).toThrow(/class f/);
  });
});

describe('where a file ends', () => {
  const cut = { min: 5, max: 40, every: 8 };
  const filesOf = (ids: readonly string[]): string[] => {
    const files: string[] = [];
    let open: string[] = [];
    for (const id of ids) {
      open.push(id);
      if (!closes(id, open.length, cut)) continue;
      files.push(open.join());
      open = [];
    }
    return [...files, open.join()];
  };

  it('stays where it was when a class is added before it', () => {
    const ids = Array.from({ length: 2000 }, (_, i) => `r${i}`);
    const before = filesOf(ids);
    const after = filesOf([...ids.slice(0, 700), 'new', ...ids.slice(700)]);
    expect(before.length).toBeGreaterThan(100);
    expect(after.filter((f) => !before.includes(f)).length).toBeLessThan(4);
  });

  it('is never far', () => {
    expect(Math.max(...filesOf(Array.from({ length: 2000 }, (_, i) => `x${i}`)).map((f) => f.split(',').length))).toBeLessThanOrEqual(40);
  });
});
