/** `../src/linked.ts`: the notes a linked source publishes, as the archive's own; and its places beside the archive's. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { placeFolders } from '../src/follow';
import type { DriveProject } from '../src/inputs';
import { emunasNotes, linkedNotes } from '../src/linked';

const top = mkdtempSync(join(tmpdir(), 'linked-'));
afterAll(() => rmSync(top, { recursive: true }));
const put = (path: string, body: string | Buffer): void => {
  mkdirSync(join(top, path, '..'), { recursive: true });
  writeFileSync(join(top, path), body);
};

const note = {
  version: 1, id: 'x-1', abstract: { en: 'About', he: 'על', yi: 'וועגן' },
  chapters: [{ title: { en: 'T', he: 'כ' }, summary: { en: 'S' }, t: 0, end: 50, kind: 'tangent' as const }],
  questions: [{ question: { en: 'Q' }, answer: { en: 'A' }, t: 30, answerAt: 40 }, { question: { en: 'Unsure' }, answer: {}, t: 35, soft: true as const }],
  stories: [{ title: { en: 'Story' }, text: { en: 'Told' }, t: 10, end: 20 }],
};

describe('notes of a linked source', () => {
  it('keeps the two languages of the sites, in the order of the class, without what the source was unsure of', () => {
    const n = emunasNotes('d-1', 'yi', '2026-12-24', note);
    expect(n.summary).toEqual(['About', 'על']);
    expect(n.outline).toEqual([{ s: 0, e: 50, kind: 'discussion', title: ['T', 'כ'], gist: ['S', null] }]);
    expect(n.moments.map((m) => [m.kind, m.s, m.e, m.title[0]])).toEqual([['story', 10, 20, 'Story'], ['question', 30, 40, 'Q']]);
    expect(JSON.stringify(n)).not.toMatch(/Unsure|וועגן/);
  });
  it('stops at a format it does not know', () => expect(() => emunasNotes('d-1', 'en', '', { ...note, version: 2 })).toThrow(/format 2/));

  const p = { src: 'emunas', archiveIds: { rows: [{ key: 36, item_id: 'x-1', spoken_lang: 'en' }, { key: 37, item_id: 'x-2', spoken_lang: 'en' }] } } as unknown as DriveProject;
  it('builds without them, and says so, when the package was not fetched; stops when it is another one', () => {
    const warnings: string[] = [];
    put('emunas/source.json', JSON.stringify({ version: '1.20261224.2', sha256: 'aa' }));
    expect(linkedNotes(join(top, 'sites'), p, warnings).size).toBe(0);
    expect(warnings).toHaveLength(1);
    put('emunas/work/package/SHA256', 'bb');
    expect(() => linkedNotes(join(top, 'sites'), p, [])).toThrow(/fetch:linked/);
  });
  it('dates them by the package, and gives a class with none nothing', () => {
    put('emunas/work/package/SHA256', 'aa');
    put('emunas/work/package/data/v1/notes/x-1.json.gzip', gzipSync(JSON.stringify(note)));
    const got = linkedNotes(join(top, 'sites'), p, []);
    expect([...got.keys()]).toEqual(['d-10']);
    expect(got.get('d-10')?.made).toBe('2026-12-24');
  });
  it('finds its places in the text only where they are', () => {
    const texts = join(top, 'texts');
    expect(placeFolders(texts, 'tanya')).toEqual([join(texts, 'data/follow')]);
    put('emunas/data/follow/manifest.json', '{}');
    expect(placeFolders(texts, 'tanya')).toEqual([join(texts, 'data/follow'), join(top, 'emunas/data/follow')]);
  });
});
