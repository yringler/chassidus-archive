/**
 * Tanya Yomi portions on the archive (pipeline d1-10): a chapter page's "Daily Tanya portions in
 * this chapter" block and a daily-Tanya recording's "Part of" line. The fixture has no
 * `calendar/tanya-yomi.json`, so the portions here are synthetic, on fixture subjects and rows.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RecordingDetail, TanyaYomiPortion } from '@tlt/data/types';
import type { Model } from '../contract';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import { portionsBlock } from '../../pages/a2/tanya';
import { renderRecording } from '../../pages/recording';

const SITES = join(import.meta.dirname, '../../../../..');
const base = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
const LA12 = 'sec:tanya/likkutei_amarim:12';
const LA23 = 'sec:tanya/likkutei_amarim:23';
const portions: TanyaYomiPortion[] = [
  { tyid: 2040, cycle: 'leap', ord: 40, cal: ['cal:01-13'], from: 'LA 12:3', until: 'LA 23:1', chapters: [{ sid: LA12, unit: 'LA 12', part: 'end' }], r: [2] },
  { tyid: 1039, cycle: 'regular', ord: 39, cal: ['cal:01-06'], from: 'LA 12:4', until: 'LA 23:2', chapters: [{ sid: LA12, unit: 'LA 12', part: 'end' }, { sid: LA23, unit: 'LA 23', part: 'start' }], r: [0, 1] },
  { tyid: 1038, cycle: 'regular', ord: 38, cal: ['cal:01'], from: 'LA 12:1', until: 'LA 12:4', chapters: [{ sid: LA12, unit: 'LA 12', part: 'start' }], r: [3] },
];
const byTyid = new Map(portions.map((p) => [p.tyid, p]));
const model: Model = {
  ...base,
  tanyaYomi: { portions, by_sid: { [LA12]: [1038, 1039, 2040], [LA23]: [1039] } },
  tanyaPortions: (sid) => (sid === LA12 ? [byTyid.get(1038)!, byTyid.get(1039)!, byTyid.get(2040)!] : sid === LA23 ? [byTyid.get(1039)!] : []),
  tanyaPortion: (tyid) => byTyid.get(tyid),
};
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
const ctx = createCtx(model, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });
const strip = (h: string) => h.replace(/<t-h>.*?<\/t-h>/g, '');

describe('a Tanya chapter page lists the daily portions inside it', () => {
  const html = strip(portionsBlock(ctx, model, model.subject(LA12)!));

  it('groups them by cycle, regular year first, each portion in cycle order with its anchor', () => {
    expect(html.indexOf('Regular year')).toBeLessThan(html.indexOf('Leap year'));
    expect(html.indexOf('id="ty-1038"')).toBeLessThan(html.indexOf('id="ty-1039"'));
    expect(html).toContain('id="ty-2040"');
    expect(html).toMatch(/2 portions, 3 classes/);
    expect(html).toMatch(/1 portion, 1 classes/);
  });

  it('labels each as a part of this chapter and links the chapter it runs into', () => {
    expect(html).toMatch(/id="ty-1039"><h4[^>]*>.*?End of<\/t-e> <t-e>this chapter<\/t-e> · <t-e>with<\/t-e> <t-e>Start of<\/t-e> <a href="\/seforim\/s\/tanya\/likkutei_amarim\/23">/);
    expect(html).toContain('not counted in its total');
    // Closed folds: the chapter's own classes stay the page's subject; a #ty- link opens its fold.
    expect(html).not.toMatch(/<details[^>]* open/);
    expect(html).toContain('<div data-fold>');
  });

  it('is empty on a chapter with no portions and without the file', () => {
    expect(portionsBlock(ctx, model, model.subject('sec:tanya/likkutei_amarim:1')!)).toBe('');
    expect(portionsBlock(ctx, base, model.subject(LA12)!)).toBe('');
  });
});

describe('a daily-Tanya recording says which chapters it is part of', () => {
  it('links each chapter, the portion’s entry, and names the portion’s cycle', () => {
    const r: RecordingDetail = { ...model.rows[0]!, tanya_portion: { tyid: 1039, chapters: portions[1]!.chapters } };
    const html = strip(renderRecording(model, ctx, r, `/r/${r.id}`));
    expect(html).toMatch(/Part of<\/t-e>: <t-e>End of<\/t-e> <a href="\/seforim\/s\/tanya\/likkutei_amarim\/12">.*?<t-e>and<\/t-e> <t-e>Start of<\/t-e> <a href="\/seforim\/s\/tanya\/likkutei_amarim\/23">/);
    expect(html).toContain('href="/seforim/s/tanya/likkutei_amarim/12#ty-1039"');
    expect(html).toContain('Regular year');
    expect(strip(renderRecording(base, ctx, model.rows[0]!, '/r/x'))).not.toContain('ty-of');
  });
});
