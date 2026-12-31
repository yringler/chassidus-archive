/** `../src/linked.ts`: the notes a linked source publishes, as the archive's own; and its places beside the archive's. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { placeFolders } from '../src/follow';
import type { DriveProject } from '../src/inputs';
import { emunasNotes, linkedNotes, shaarGuide, shaarLines, shaarNotes, type ShaarChapter, type ShaarClass } from '../src/linked';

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

describe('the study guide of shaarhayichudresources.com', () => {
  const clip = (lecture: string, start: number, end: number) => ({ lecture, start, end });
  const chapter: ShaarChapter = {
    schemaVersion: 1, chapter: 'chapter_03', title: 'Two levels', overview: 'About *binah*',
    sections: [{
      title: 'One', summary: 'First *part*',
      passages: [{
        phrases: [{ he: 'א', en: 'a', lecture: 'L1', start: 10, end: 12 }, { he: 'ב', lecture: 'L1', start: 15.04, end: 20 }, { he: 'ג', en: 'c' }],
        blocks: [
          { kind: 'keyPoint', text: 'Point', audio: [clip('L1', 20, 30)] },
          { kind: 'question', question: 'Why?', text: 'Because', audio: [clip('L1', 25, 40)] },
          { kind: 'story', title: 'Told elsewhere', text: 'Story', audio: [clip('L2', 500, 520)], outOfPlace: 'moved' },
        ],
      }],
    }],
  };
  const cls = (id: string, n: number): ShaarClass => ({ id, n, title: `Class ${n}`, duration_s: 600 });
  const classes = new Map([['L1', cls('d-1', 1)], ['L2', cls('d-2', 2)], ['L3', cls('d-3', 3)]]);

  it('has the words of the sefer as a block with their place, and the chapter as a subject', () => {
    const g = shaarGuide('walters', [chapter], classes, 'work:x', 7);
    const [c] = g.chapters;
    expect(g).toMatchObject({ piece_sid: 'work:x', speaker_id: 7 });
    expect(c).toMatchObject({ n: 3, sid: 'sec:x:3', title: ['Two levels', null], line: null, questions: [{ q: ['Why?', null], section: 's1' }] });
    expect(c?.sections[0]?.blocks.map((b) => b.kind)).toEqual(['text', 'explanation', 'question', 'story']);
    expect(c?.sections[0]?.blocks[0]).toMatchObject({ text: null, phrases: [{ he: 'א', tr: 'a' }, { he: 'ב', tr: null }, { he: 'ג', tr: 'c' }], audio: [{ id: 'd-1', s: 10, e: 20 }] });
    expect(c?.seconds).toBe(50);          // 10–40 in one class, overlaps once, and 20 in the other
    expect(g.classes.map((x) => x.id)).toEqual(['d-1', 'd-2']);
  });
  it('stops at a format it does not know, and at a class that is not here', () => {
    expect(() => shaarGuide('walters', [{ ...chapter, schemaVersion: 2 }], classes, 'work:x', 7)).toThrow(/format 2/);
    expect(() => shaarGuide('walters', [chapter], new Map([['L1', cls('d-1', 1)]]), 'work:x', 7)).toThrow(/L2/);
  });
  it('has a section that was never recorded, with nothing to hear', () => {
    const lost = { title: 'Two (not on tape)', summary: 'The text says', passages: [{ lines: ['aaaa'], skip: { reason: 'no-recording' as const }, blocks: [] }] };
    const g = shaarGuide('markel-advanced', [{ ...chapter, sections: [...chapter.sections, lost] }], classes, 'work:x', 8);
    expect(g).toMatchObject({ id: 'shaarhayichud-markel', slug: 'markel' });
    expect(g.chapters[0]?.sections.map((s) => s.starts)).toEqual([{ id: 'd-1', s: 10 }, null]);
  });
  it('stops at a guide that has no name here', () => expect(() => shaarGuide('new', [chapter], classes, 'work:x', 7)).toThrow(/"new"/));
  it('is on the lines of the text too, with each class’s part on the chapter', () => {
    const series = { id: 'walters', chapters: [{ chapter: 'chapter_03', path: 'p', lectures: [{ id: 'L1', start: 0, end: 60.04, continuesIn: 'chapter_04' }] }] };
    const on = { ...chapter, sections: chapter.sections.map((s) => ({ ...s, passages: s.passages.map((p) => ({ ...p, lines: ['aaaa'], phrases: (p.phrases ?? []).map((x) => ({ ...x, lines: ['aaaa'] })) })) })) };
    const g = shaarLines(series, [on], classes, 'work:x', 7);
    expect(g).toMatchObject({ id: 'shaarhayichud-walters', speaker_id: 7 });
    const [c] = g.chapters;
    expect(c).toMatchObject({ sec: 'x:3', classes: [{ id: 'd-1', s: 0, e: 60, on: 'x:4' }] });
    const [p] = c?.sections[0]?.passages ?? [];
    expect(p?.phrases).toEqual([{ he: 'א', lines: ['aaaa'], en: 'a', at: { id: 'd-1', s: 10, e: 12 } }, { he: 'ב', lines: ['aaaa'], at: { id: 'd-1', s: 15, e: 20 } }, { he: 'ג', lines: ['aaaa'], en: 'c' }]);
    expect(p?.blocks.map((b) => b.elsewhere ?? false)).toEqual([false, false, true]);
    expect(JSON.stringify(g)).not.toMatch(/moved/);
  });
  it('gives its classes notes, plain, and the others their topics; what was moved here from elsewhere is no part of the outline', () => {
    const n = shaarNotes([chapter], [{ lectureId: 'L3', topics: [{ title: 'A', startSeconds: 0 }, { title: 'B', startSeconds: 60 }] }], classes, '2026-12-30');
    expect(n.get('d-1')?.outline).toMatchObject([{ s: 10, e: 40, title: ['One', null], gist: ['First part', null] }]);
    expect(n.get('d-1')?.moments).toMatchObject([{ kind: 'question', s: 25, title: ['Why?', null], answer: ['Because', null] }]);
    expect(n.has('d-2')).toBe(false);
    expect(n.get('d-3')?.outline.map((x) => [x.s, x.e, x.title[0]])).toEqual([[0, 60, 'A'], [60, 600, 'B']]);
  });
});
