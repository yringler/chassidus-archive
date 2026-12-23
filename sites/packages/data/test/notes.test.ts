/** Class notes: the public tables become one file a recording. The texts here are invented. */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { idOfQid, readNotes, writeNotes } from '../src/notes';
import type { NotesIndex } from '../src/types';

let dir: string;
const put = (table: string, rows: object[]): void => {
  const d = join(dir, 'in', table, 'yt-000');
  mkdirSync(d, { recursive: true });
  const text = rows.map((r) => JSON.stringify(r) + '\n').join('');
  writeFileSync(join(d, '000.jsonl'), text);
  writeFileSync(join(d, 'manifest.json'), JSON.stringify({ rows: rows.length, shards: [{ file: '000.jsonl', rows: rows.length, sha256: createHash('sha256').update(text).digest('hex') }] }));
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'notes-'));
  put('cards', [
    { qid: 'yt:36', lang: 'en', langs: ['en'], made: '2026-12-23', map: false, sessions: [], sections: 1, moments: 1, title_en: 'A lamp', line_en: 'About a lamp.' },
    { qid: 'xx:1', lang: 'en', langs: ['en'], made: '2026-12-23', map: false, sessions: [], sections: 0, moments: 0 },
  ]);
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
  });

  it('is empty while nothing is published', () => {
    expect(readNotes(join(dir, 'none'), new Map(), []).size).toBe(0);
  });
});
