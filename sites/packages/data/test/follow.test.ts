/** `buildFollow`: what lets a class's places out (../src/follow.ts). */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildFollow, followLangs, followPath } from '../src/follow';
import type { RecordingDetail } from '../src/types';

const top = mkdtempSync(join(tmpdir(), 'follow-'));
const sites = join(top, 'sites');
const put = (path: string, rows: unknown): void => {
  mkdirSync(join(top, path, '..'), { recursive: true });
  writeFileSync(join(top, path), Array.isArray(rows) ? rows.map((r) => `${JSON.stringify(r)}\n`).join('') : JSON.stringify(rows));
};
afterAll(() => rmSync(top, { recursive: true }));

const file = (name: string): { file: string; rows: number }[] => [{ file: name, rows: 1 }];
const visit = (qid: string, s: number, sec: string, p: number, sure = true): object => ({ qid, s, e: s + 5, sec, p, sure, score: 90, reads: [[s, s + 5, 0, 4]] });
const row = (qid: string, lang: string, url: string): object => ({ qid, status: 'timed', lang, audio_url: url, audio_s: 100 });
put('sites/config/follow.json', { note: '', langs: ['he'] });
put('texts/data/manifest.json', { texts: { tanya: { files: file('t.jsonl'), source: 'S', copyright: 'C', license: 'L' } } });
put('texts/data/t.jsonl', [{ work: 'tanya/x', section: '1', p: 1, text: 'אבגד הוז' }, { work: 'tanya/x', section: '2', p: 1, text: 'חטיכ למ', breaks: [5] }]);
put('texts/data/follow/manifest.json', { files: { classes: file('c.jsonl'), visits: file('v.jsonl') } });
put('texts/data/follow/c.jsonl', [row('cn:1', 'he', 'https://a/1.mp3'), row('cn:2', 'yi', 'https://a/2.mp3'), row('cn:3', 'he', 'https://a/3.mp3'), row('cn:4', 'he', 'https://a/4.mp3')]);
put('texts/data/follow/v.jsonl', [visit('cn:1', 10, 'tanya/x:1', 1), visit('cn:1', 20, 'tanya/x:2', 1), visit('cn:1', 30, 'tanya/x:1', 1, false), visit('cn:1', 40, 'tanya/x:1', 1),
  visit('cn:2', 10, 'tanya/x:1', 1), visit('cn:3', 10, 'tanya/x:1', 1), visit('cn:4', 10, 'tanya/x:1', 1)]);

const rec = (o: number, url: string, canonical = true): RecordingDetail => ({ o, canonical, play: { url } }) as unknown as RecordingDetail;
// recording 2's file is another upload of the class that was timed (cn:3); recording 3 is a copy
const recs = [rec(0, 'https://a/1.mp3'), rec(1, 'https://a/2.mp3'), rec(2, 'https://b/3.mp3'), rec(3, 'https://a/4.mp3', false)];

describe('follow along with the text', () => {
  it('writes nothing when no language is open', () => {
    expect(buildFollow(sites, recs, [])).toEqual([]);
    expect(followLangs(join(top, 'nowhere'), undefined)).toEqual([]);
  });
  it('reads the open languages from config/follow.json, or from FOLLOW_LANGS for a preview', () => {
    expect(followLangs(sites, undefined)).toEqual(['he']);
    expect(followLangs(sites, 'he,yi,xx')).toEqual(['he', 'yi']);
    expect(followLangs(sites, '')).toEqual([]);
  });
  it('keeps only classes in an open language whose playing file is the one that was timed', () => {
    const [one] = buildFollow(sites, recs, ['he']);
    expect(one?.classes.map((c) => c.o)).toEqual([0]);
    expect(buildFollow(sites, recs, ['he', 'yi'])[0]?.classes.map((c) => c.o)).toEqual([0, 1]);
  });
  it('keeps only sure places, and says when the class is in another chapter', () => {
    const [one, two] = buildFollow(sites, recs, ['he']);
    expect(one?.classes[0]?.visits.map((v) => v.s)).toEqual([10, 40]);
    expect(one?.classes[0]?.away).toEqual([[20, 'sec:tanya/x:2']]);
    expect(two?.classes[0]?.away).toEqual([[10, 'sec:tanya/x:1'], [40, 'sec:tanya/x:1']]);
  });
  it('begins a new line of print where the text says so, and every character keeps its place', () => {
    const [one, two] = buildFollow(sites, recs, ['he']);
    expect([one?.paras[0]?.text, two?.paras[0]?.text]).toEqual(['אבגד הוז', 'חטיכ\nלמ']);
  });
  it('names a chapter file by its sid', () => expect(followPath('sec:tanya/likkutei_amarim:3')).toBe('follow/tanya.likkutei_amarim.3.json'));
});
