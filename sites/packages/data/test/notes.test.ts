/** Class notes: the public tables become one file a recording. The texts here are invented. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NotesSearchIndex } from '../src/notes-search';
import { idOfQid, readNotes, readPassages, toldStories, writeNotes } from '../src/notes';
import type { NotesIndex, NotesRatings } from '../src/types';

let dir: string;
const put = (table: string, rows: object[]): void => {
  mkdirSync(join(dir, 'in'), { recursive: true });
  writeFileSync(join(dir, 'in', `${table}-yt.jsonl.gz`), gzipSync(rows.map((r) => JSON.stringify(r) + '\n').join('')));
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'notes-'));
  put('cards', [
    { qid: 'yt:36', lang: 'en', langs: ['en'], made: '2026-12-23', map: false, rough: false, sessions: [], sections: 1, moments: 1, title_en: 'A lamp', line_en: 'About a lamp.' },
    { qid: 'xx:1', lang: 'en', langs: ['en'], made: '2026-12-23', map: false, rough: false, sessions: [], sections: 0, moments: 0 },
  ]);
  put('ratings', [{ qid: 'yt:36', background: 1, complexity: 2, kabbalah: 3, explained: 1, from: 'notes' }]);
  put('outline', [{ qid: 'yt:36', s: 0, e: 60, kind: 'explanation', title_en: 'The wick', gist_en: null }]);
  put('moments', [{ qid: 'yt:36', s: 20, e: 30, kind: 'mashal', title_en: 'Oil', gist_en: 'g', teaches_en: null, answer_en: null, extent: 'full', basis: null, stands_alone: true, hedged: false }]);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('class notes', () => {
  it('names a recording as the sites do', () => {
    const z = new Map([[7, '12b']]);
    expect(idOfQid('rid:1004111', z)).toBe('1004111');
    expect(idOfQid('yt:36', z)).toBe('y-10');
    expect(idOfQid('zi:7', z)).toBe('z-12b');
    expect(idOfQid('zi:8', z)).toBeNull();
    expect(idOfQid('xx:1', z)).toBeNull();
  });

  it('joins the tables, keeps a language that is not approved out, and warns about an unknown id', () => {
    const warnings: string[] = [];
    const n = readNotes(join(dir, 'in'), new Map(), warnings);
    expect([...n.keys()]).toEqual(['y-10']);
    expect(warnings).toHaveLength(1);
    const x = n.get('y-10')!;
    expect(x.title).toEqual(['A lamp', null]);
    expect(x.summary).toBeNull();
    expect(x.outline[0]).toEqual({ s: 0, e: 60, kind: 'explanation', title: ['The wick', null], gist: null });
    expect(x.moments[0]!.teaches).toBeNull();
    writeNotes(join(dir, 'out'), 'b1', n);
    expect((JSON.parse(readFileSync(join(dir, 'out/index.json'), 'utf8')) as NotesIndex).parts).toEqual({ 'y-10': 1 });
    const rated = { background: 1, complexity: 2, kabbalah: 3, explained: 1, from: 'notes' };
    expect(x.ratings).toEqual(rated);
    expect((JSON.parse(readFileSync(join(dir, 'out/ratings.json'), 'utf8')) as NotesRatings).ratings).toEqual({ 'y-10': rated });
    const index = (): NotesSearchIndex => JSON.parse(readFileSync(join(dir, 'out/search/index.json'), 'utf8')) as NotesSearchIndex;
    expect(index().of).toBeUndefined();
    writeNotes(join(dir, 'out'), 'b1', n, undefined, undefined, undefined, 40);
    expect(index()).toMatchObject({ ids: ['y-10'], of: 40 });
  });

  it('puts the parts of classes on the passages of a maamar, only those that have notes', () => {
    put('passages', [
      { piece: 'aa', id: 'one', title_en: 'The lamp', at: [['yt:36', 0], ['yt:36', 7], ['yt:37', 0]] },
      { piece: 'aa', id: 'two', title_en: 'The oil', at: [['yt:37', 0]] },
    ]);
    const n = readNotes(join(dir, 'in'), new Map(), []);
    const p = readPassages(join(dir, 'in'), new Map(), n);
    expect(p).toEqual([{ piece: 'aa', passages: [{ id: 'one', title: ['The lamp', null], at: [{ id: 'y-10', s: 0, title: ['The wick', null], gist: null, rough: false }] }] }]);
  });

  it('lists by teller only the stories told whole that stand alone', () => {
    const n = readNotes(join(dir, 'in'), new Map(), []).get('y-10')!;
    const m = n.moments[0]!;
    const story = { ...m, kind: 'story' as const };
    const moments = [m, story, { ...story, alone: false }, { ...story, extent: 'brief' as const }];
    const told = toldStories([{ ...n, moments }, { ...n, id: 'y-11', moments }], (id) => (id === 'y-10' ? 5 : null));
    expect([...told]).toEqual([[5, [{ id: 'y-10', s: 20, e: 30, title: ['Oil', null], gist: ['g', null], teaches: null, basis: null }]]]);
  });

  it('is empty while nothing is published', () => {
    expect(readNotes(join(dir, 'none'), new Map(), []).size).toBe(0);
  });
});
