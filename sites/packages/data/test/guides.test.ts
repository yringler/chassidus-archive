/** Study guides as the sites read them: the files of the public build, with the archive's ids. The texts here are invented. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readGuides } from '../src/guides';

const none = new Map<number, string>();
const both = (...fields: string[]): Record<string, string> => Object.fromEntries(fields.flatMap((f) => [[`${f}_en`, `${f} in English`], [`${f}_he`, 'בעברית']]));
let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'guides-'));
  const put = (name: string, row: object): void => writeFileSync(join(dir, 'g1', name), JSON.stringify(row));
  mkdirSync(join(dir, 'g1'));
  put('guide.json', {
    guide_id: 'g1', site: 'a-site', slug: 'a-guide', teacher_id: 5, piece_sid: 'p', text_links: [], chapters: [1], ...both('title', 'line', 'overview'),
    classes: [{ qid: 'rid:7', n: 1, rough: true, ...both('title') }],
  });
  const audio = (role: string): object[] => [{ qid: 'rid:7', s: 10, e: 20, role }];
  put('chapter-01.json', {
    n: 1, class_seconds: 60, text_links: [], questions: [{ section_id: 's1', ...both('q') }], terms: [], ...both('title', 'line', 'overview'),
    sections: [{
      section_id: 's1', on_text: true, opening_words_he: null, starts: { qid: 'rid:7', s: 10 }, ...both('title', 'summary'),
      blocks: [
        { block_id: 'b1', kind: 'mashal', audio: audio('main'), ...both('title', 'text') },
        { block_id: 'b2', kind: 'explanation', audio: audio('unclear'), text_en: null, text_he: null, ...both('title') },
      ],
    }],
  });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('study guides', () => {
  it('reads a guide in both languages, with ids for qids', () => {
    const warnings: string[] = [];
    const [g] = readGuides(dir, none, () => true, warnings);
    expect(warnings).toEqual([]);
    expect(g?.classes[0]).toEqual({ id: '7', n: 1, title: ['title in English', 'בעברית'], rough: true });
    expect(g?.chapters[0]?.sections[0]?.starts).toEqual({ id: '7', s: 10 });
    expect(g?.chapters[0]?.questions[0]?.section).toBe('s1');
  });
  it('keeps a place where the transcript lost the words, with its clip', () => {
    const blocks = readGuides(dir, none, () => true, [])[0]?.chapters[0]?.sections[0]?.blocks;
    expect(blocks?.map((b) => [b.text === null, b.audio[0]?.role])).toEqual([[false, 'main'], [true, 'unclear']]);
  });
  it('leaves out a guide with a class the build does not have', () => {
    const warnings: string[] = [];
    expect(readGuides(dir, none, () => false, warnings)).toEqual([]);
    expect(warnings[0]).toContain('rid:7');
  });
  it('is empty when the build has no guides', () => {
    expect(readGuides(join(dir, 'none'), none, () => true, [])).toEqual([]);
  });
});
