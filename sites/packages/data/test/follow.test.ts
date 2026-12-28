/** `buildFollow`: what lets a class's places out (../src/follow.ts). */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildFollow, followLangs, followPath, textFile } from '../src/follow';
import type { RecordingDetail, Subject } from '../src/types';

const top = mkdtempSync(join(tmpdir(), 'follow-'));
const sites = join(top, 'sites');
const put = (path: string, rows: unknown): void => {
  mkdirSync(join(top, path, '..'), { recursive: true });
  writeFileSync(join(top, path), Array.isArray(rows) ? rows.map((r) => `${JSON.stringify(r)}\n`).join('') : JSON.stringify(rows));
};
afterAll(() => rmSync(top, { recursive: true }));

const file = (name: string): { file: string; rows: number }[] => [{ file: name, rows: 1 }];
const visit = (qid: string, s: number, sec: string, p: number, sure = true): object => ({ qid, s, e: s + 5, sec, p, sure, score: 90, reads: [[s, s + 5, 0, 4]] });
const does = [{ sec: 'tanya/x:1', role: 'main', read_s: 10 }, { sec: 'tanya/x:2', role: 'runs_on', read_s: 5 }];
const row = (qid: string, lang: string, url: string): object => ({ qid, status: 'timed', lang, audio_url: url, audio_s: 100, chapters: qid === 'cn:2' ? [{ ...does[0], sec: 'tanya/x:1' }, { ...does[1], role: 'turns_to' }] : does });
put('sites/config/follow.json', { note: '', langs: ['he'], served: ['tanya', 'torah_or', 'rambam', 'tehillim', 'derech_chaim'] });
put('texts/data/manifest.json', { texts: { tanya: { files: file('t.jsonl'), source: 'S', version: 'V', version_he: 'ו', copyright: 'C', license: 'L' }, torah_or: { maamarim: 'm.jsonl', source: 'S', version: 'V', version_he: 'ו', copyright: 'C', license: 'L' },
  rambam: { maamarim: ['r1.jsonl', 'r2.jsonl'], source: 'S', version: 'V', version_he: 'ו', copyright: 'C', license: 'L' },
  tehillim: { maamarim: 'p.jsonl', source: 'S', version: 'V', version_he: 'ו', copyright: 'C', license: 'L' },
  derech_chaim: { maamarim: 'd.jsonl', source: 'scan', version: 'V', version_he: 'ו', copyright: 'C', license: 'L' } } });
put('texts/data/d.jsonl', [{ work: 'derech_chaim', section: 'hakdamah', part_he: 'הקדמה', part_en: 'Introduction', title_he: 'הקדמה', sids: ['sec:derech_chaim:הקדמה'], paras: 2 }]);
put('texts/data/follow_derech_chaim/manifest.json', { files: { classes: [], visits: [] } });
put('texts/data/p.jsonl', [{ work: 'tehillim', section: 'sefer_1/23', part_he: 'ספר ראשון', part_en: 'Book I', title_he: 'תהילים פרק כג', sids: ['sec:tehillim:23'], paras: 5, verses: [1, 4] }]);
put('texts/data/follow_tehillim/manifest.json', { files: { classes: [], visits: [] } });
const intro = { title: 'W', he: 'ויקי', copyright: 'WC', license: 'WL' };
put('texts/data/r1.jsonl', [{ work: 'rambam', section: 'hakdamah/mitzvos_asei', part_he: 'הקדמה', part_en: 'Introduction', title_he: 'מצוות עשה', sids: [], paras: 2, edition: intro }]);
put('texts/data/r2.jsonl', [{ work: 'rambam', section: 'ahava/krias_shema/2', part_he: 'ספר אהבה', part_en: 'Sefer Ahavah', title_he: 'הלכות קריאת שמע פרק ב', sids: [], paras: 3 }]);
put('texts/data/follow_rambam/manifest.json', { files: { classes: [], visits: [] } });
put('texts/data/m.jsonl', [{ work: 'torah_or', section: 'ki_sisa_hosafos/2', part_he: 'כי תשא, הוספות', part_en: 'Ki Sisa, Supplements', title_he: 'מאמר', sids: ['piece:a', 'piece:gone'], paras: 7 }]);
put('texts/data/follow_torah_or/manifest.json', { files: { classes: [], visits: [] } });
put('texts/data/t.jsonl', [{ work: 'tanya/x', section: '1', p: 1, text: 'אבגד הוז' }, { work: 'tanya/x', section: '2', p: 1, text: 'חטיכ למ', breaks: [5] }]);
put('texts/data/follow/manifest.json', { files: { classes: file('c.jsonl'), visits: file('v.jsonl') } });
put('texts/data/follow/c.jsonl', [row('cn:1', 'he', 'https://a/1.mp3'), row('cn:2', 'yi', 'https://a/2.mp3'), row('cn:3', 'he', 'https://a/3.mp3'), row('cn:4', 'he', 'https://a/4.mp3')]);
put('texts/data/follow/v.jsonl', [visit('cn:1', 10, 'tanya/x:1', 1), visit('cn:1', 20, 'tanya/x:2', 1), visit('cn:1', 30, 'tanya/x:1', 1, false), visit('cn:1', 40, 'tanya/x:1', 1),
  visit('cn:2', 10, 'tanya/x:1', 1), visit('cn:2', 20, 'tanya/x:2', 1), visit('cn:3', 10, 'tanya/x:1', 1), visit('cn:4', 10, 'tanya/x:1', 1)]);

const rec = (o: number, url: string, canonical = true): RecordingDetail => ({ o, canonical, play: { url } }) as unknown as RecordingDetail;
// recording 2's file is another upload of the class that was timed (cn:3); recording 3 is a copy
const recs = [rec(0, 'https://a/1.mp3'), rec(1, 'https://a/2.mp3'), rec(2, 'https://b/3.mp3'), rec(3, 'https://a/4.mp3', false)];

const subjects = [{ sid: 'work:tanya/x', parent: null, slug: 'x' }, { sid: 'sec:tanya/x:1', parent: 0, slug: 'tanya/x/1' }, { sid: 'piece:a', parent: null, slug: 'a' }] as unknown as Subject[];

describe('follow along with the text', () => {
  it('writes nothing when no language is open', () => {
    expect(buildFollow(sites, recs, subjects, [])).toEqual([]);
    expect(followLangs(join(top, 'nowhere'), undefined)).toEqual([]);
  });
  it('reads the open languages from config/follow.json, or from FOLLOW_LANGS for a preview', () => {
    expect(followLangs(sites, undefined)).toEqual(['he']);
    expect(followLangs(sites, 'he,yi,xx')).toEqual(['he', 'yi']);
    expect(followLangs(sites, '')).toEqual([]);
  });
  it('keeps only classes in an open language whose playing file is the one that was timed', () => {
    const [one] = buildFollow(sites, recs, subjects, ['he']);
    expect(one?.classes.map((c) => c.o)).toEqual([0]);
    expect(buildFollow(sites, recs, subjects, ['he', 'yi'])[0]?.classes.map((c) => c.o)).toEqual([0, 1]);
  });
  it('keeps only sure places, and says when the class is in another chapter', () => {
    const [one, two] = buildFollow(sites, recs, subjects, ['he']);
    expect(one?.classes[0]?.visits.map((v) => v.s)).toEqual([10, 40]);
    expect(one?.classes[0]?.away).toEqual([[20, 'tanya/x:2']]);
    expect(two?.classes[0]?.away).toEqual([[10, 'tanya/x:1'], [40, 'tanya/x:1']]);
  });
  it('says what the class does in each chapter, and how long it stays there each time', () => {
    const [one, two] = buildFollow(sites, recs, subjects, ['he']);
    expect(one?.classes[0]).toMatchObject({ role: 'main', stays: [[10, 15], [40, 45]] });
    expect(one?.classes[0]?.on).toBeUndefined();
    expect(two?.classes[0]).toMatchObject({ role: 'runs_on', on: 'tanya/x:1', stays: [[20, 25]] });
  });
  it('leaves a class that only refers to a chapter off its list, and still says when it is away there', () => {
    const [one, two] = buildFollow(sites, recs, subjects, ['he', 'yi']);
    expect(two?.classes.map((c) => c.o)).toEqual([0]);
    expect(one?.classes.find((c) => c.o === 1)?.away).toEqual([[20, 'tanya/x:2']]);
  });
  it('names a chapter by its subject, its page and its file, and counts its paragraphs', () => {
    const [one, two] = buildFollow(sites, recs, subjects, ['he']);
    expect(one).toMatchObject({ sec: 'tanya/x:1', book: 'tanya', n: 0, sids: ['sec:tanya/x:1'], page: '/tanya/x/1/text/', file: '/tanya/x.1.json', paras: 1 });
    expect(two?.page).toBeNull();
  });
  it('has each maamar with its title, its parsha and the ids the archive knows, also with no class', () => {
    expect(buildFollow(sites, recs, subjects, ['he'])[2]).toEqual({
      sec: 'torah_or:ki_sisa_hosafos/2', book: 'torah_or', n: 0, sids: ['piece:a'], title_he: 'מאמר', part: { he: 'כי תשא, הוספות', en: 'Ki Sisa, Supplements' },
      page: '/likkutei-torah/torah-or/text/ki-sisa-hosafos/2/', file: '/torah_or/ki_sisa_hosafos.2.json', edition: { en: 'V', he: 'ו' }, copyright: 'C', license: 'L', paras: 7, classes: [],
    });
  });
  it('has the Rambam from several files, each chapter under its own page, and the introduction with the edition it is from', () => {
    const [a, b] = buildFollow(sites, recs, subjects, ['he']).slice(3);
    expect(a).toMatchObject({ n: 0, page: '/rambam/hakdamah/mitzvos-asei/text/', edition: { en: 'W', he: 'ויקי' }, copyright: 'WC', license: 'WL' });
    expect(b).toMatchObject({ n: 1, page: '/rambam/ahava/krias-shema/2/text/', file: '/rambam/ahava.krias_shema.2.json', edition: { en: 'V', he: 'ו' }, copyright: 'C', license: 'L' });
  });
  it('has a chapter of Tehillim with the lines that are its verses, on the page of its book', () => {
    const c = buildFollow(sites, recs, subjects, ['he']).find((x) => x.book === 'tehillim');
    expect(c).toMatchObject({ page: '/reb-chaim-shalom/tehillim/sefer-1/23/text/', verses: [1, 4], paras: 5, part: { en: 'Book I' } });
  });
  it('says which text was read from a scan, on the page of its chapter', () => {
    const all = buildFollow(sites, recs, subjects, ['he']);
    expect(all.find((x) => x.book === 'derech_chaim')).toMatchObject({ page: '/derech-chaim/chapters/hakdamah/text/', scan: true });
    expect(all.filter((x) => x.scan)).toHaveLength(1);
  });
  it('names the files by the ids', () => {
    expect(followPath('tanya/likkutei_amarim:3')).toBe('follow/tanya.likkutei_amarim.3.json');
    expect(textFile('tanya', 'tanya/likkutei_amarim:3')).toBe('/tanya/likkutei_amarim.3.json');
  });
});
