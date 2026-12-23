/** Class notes: the public tables become one file a recording. The texts here are invented. */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fetchNotes, idOfQid, readNotes, writeNotes } from '../src/notes';
import type { NotesIndex } from '../src/types';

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

  it('downloads what the list names, once, and refuses another file', async () => {
    const data = new TextEncoder().encode('x');
    const list = { url: 'https://x.test/', recordings: 1, files: [{ file: 'cards-yt.jsonl.gz', rows: 1, bytes: 1, sha256: createHash('sha256').update(data).digest('hex') }] };
    const to = join(dir, 'got');
    mkdirSync(to);
    writeFileSync(join(to, 'old.jsonl.gz'), 'old');
    const asked: string[] = [];
    const get = (url: string): Promise<Uint8Array> => { asked.push(url); return Promise.resolve(data); };
    expect(await fetchNotes(list, to, get)).toBe(1);
    expect(await fetchNotes(list, to, get)).toBe(0);
    expect(asked).toEqual(['https://x.test/cards-yt.jsonl.gz']);
    expect(existsSync(join(to, 'old.jsonl.gz'))).toBe(false);
    await expect(fetchNotes({ ...list, files: [{ ...list.files[0]!, sha256: '0' }] }, to, get)).rejects.toThrow('is not the file');
  });

  it('is empty while nothing is published', () => {
    expect(readNotes(join(dir, 'none'), new Map(), []).size).toBe(0);
  });
});
