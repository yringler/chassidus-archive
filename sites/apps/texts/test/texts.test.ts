/** The files the Worker with the texts serves (../src/build.ts), on a small made-up book. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build, textId } from '../src/build';
import type { TextChapter } from '@tlt/data/types';

const top = mkdtempSync(join(tmpdir(), 'texts-'));
afterAll(() => rmSync(top, { recursive: true }));
const put = (path: string, value: unknown): void => {
  mkdirSync(join(top, path, '..'), { recursive: true });
  writeFileSync(join(top, path), Array.isArray(value) ? value.map((r) => `${JSON.stringify(r)}\n`).join('') : JSON.stringify(value));
};

const text = [{ work: 'tanya/x', section: '1', p: 1, id: 'aaaa', text: 'הגהה אבגד', breaks: [5] }, { work: 'tanya/x', section: '2', p: 1, id: 'bbbb', text: 'הוזח' }];
const visit = (qid: string, sec: string, sure = true): object => ({ qid, s: 1, e: 5, sec, p: 1, sure, score: 90, reads: [[1, 5, 0, 4]] });
const row = (qid: string, lang: string): object => ({ qid, status: 'timed', lang, audio_url: `https://a/${qid}`, audio_sha256: 'x', chapters: [{ sec: 'tanya/x:1', role: 'main' }, ...(qid === 'cn:2' ? [{ sec: 'tanya/x:2', role: 'turns_to' }] : [])] });
const meta = { files: [{ file: 't.jsonl' }], text_id: textId(text), package: 'seforim-offline@9.9.9', source: 'S', version: 'V', copyright: 'C', license: 'L' };
const places = (id: string): void => put('data/follow/manifest.json', { text_id: id, files: { classes: [{ file: 'c.jsonl' }], visits: [{ file: 'v.jsonl' }] } });
const rambam = [{ work: 'rambam', section: 'hakdamah/x', p: 1, id: 'cccc', text: 'אב' }, { work: 'rambam', section: 'mada/deos/1', p: 1, id: 'dddd', text: 'גד' }];
const psalm = [{ work: 'tehillim', section: 'sefer_1/23', p: 1, id: 'eeee', text: 'אב', verse: 1 }, { work: 'tehillim', section: 'sefer_1/23', p: 2, id: 'ffff', text: 'גד', verse: 1, by: 'rashi' }];
put('data/manifest.json', { texts: { tanya: meta, torah_or: { ...meta, files: undefined }, rambam: { ...meta, files: undefined, text_id: textId(rambam), maamarim: ['m1.jsonl', 'm2.jsonl'] },
  tehillim: { ...meta, files: undefined, text_id: textId(psalm), maamarim: 'p.jsonl' } } });
put('work/tehillim.jsonl', psalm);
put('data/p.jsonl', [{ work: 'tehillim', section: 'sefer_1/23', title_he: 'פ' }]);
put('data/follow_tehillim/manifest.json', { text_id: textId(psalm), files: { classes: [], visits: [] } });
put('work/rambam.jsonl', rambam);
put('data/m1.jsonl', [{ work: 'rambam', section: 'hakdamah/x', title_he: 'א', edition: { title: 'W', copyright: 'WC', license: 'WL' } }]);
put('data/m2.jsonl', [{ work: 'rambam', section: 'mada/deos/1', title_he: 'ב' }]);
put('data/follow_rambam/manifest.json', { text_id: textId(rambam), files: { classes: [], visits: [] } });
put('data/t.jsonl', text);
places(textId(text));
put('data/follow/c.jsonl', [row('cn:1', 'he'), row('cn:2', 'yi')]);
put('data/follow/v.jsonl', [visit('cn:1', 'tanya/x:1'), visit('cn:1', 'tanya/x:2', false), visit('cn:2', 'tanya/x:1'), visit('cn:2', 'tanya/x:2')]);

const out = join(top, 'dist');
const read = (file: string): TextChapter => JSON.parse(readFileSync(join(out, file), 'utf8')) as TextChapter;

describe('the files with the texts', () => {
  it('has text and places together, only sure ones, only in an open language', () => {
    const [book] = build(top, out, ['tanya'], ['he']).books;
    const [one, two] = (book?.chapters ?? []).map((c) => read(c.file));
    expect(book?.package).toBe('seforim-offline@9.9.9');
    expect(one?.lines).toEqual([{ id: 'aaaa', p: 1, text: 'הגהה אבגד', breaks: [5] }]);
    expect(one?.classes.map((c) => c.qid)).toEqual(['cn:1']);
    expect(two?.classes).toEqual([]);
  });
  it('leaves out a class that only refers to the chapter', () => {
    const [one, two] = (build(top, out, ['tanya'], ['he', 'yi']).books[0]?.chapters ?? []).map((c) => read(c.file).classes.map((k) => k.qid));
    expect([one, two]).toEqual([['cn:1', 'cn:2'], []]);
  });
  it('makes a file\'s address from its ids alone', () => {
    const files = (langs: ('he' | 'yi')[]): string[] => (build(top, out, ['tanya'], langs).books[0]?.chapters ?? []).map((c) => c.file);
    const [a, b] = [files(['he']), files(['he', 'yi'])];
    expect(a).toEqual(['/tanya/x.1.json', '/tanya/x.2.json']);
    expect(b).toEqual(a);
  });
  it('credits a chapter to its own edition when it has one', () => {
    const [a, b] = (build(top, out, ['rambam'], ['he']).books[0]?.chapters ?? []).map((c) => read(c.file));
    expect(a).toMatchObject({ title_he: 'א', credit: { source: 'S', edition: 'W', copyright: 'WC', license: 'WL' } });
    expect(b).toMatchObject({ title_he: 'ב', credit: { source: 'S', edition: 'V', copyright: 'C', license: 'L' } });
  });
  it('says of a line which verse it is on, and that it is Rashi', () => {
    const [c] = build(top, out, ['tehillim'], ['he']).books[0]?.chapters ?? [];
    expect(read(c!.file).lines).toEqual([{ id: 'eeee', p: 1, text: 'אב', verse: 1 }, { id: 'ffff', p: 2, text: 'גד', verse: 1, by: 'rashi' }]);
  });
  it('stops when the places are in another version of the text', () => {
    places('0000000000000000');
    expect(() => build(top, out, ['tanya'], ['he'])).toThrow(/update\.py/);
    places(textId(text));
  });
  it('stops when a text that is not in the repository was not fetched', () => expect(() => build(top, out, ['torah_or'], ['he'])).toThrow(/fetch\.py/));
});
