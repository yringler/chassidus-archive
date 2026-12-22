/**
 * A group cut by a page boundary (`groupedBlock`): the one row left on a page keeps its own group there and is
 * not counted among the one-recording groups (check:consumable R4, /genres/farbrengen 2026-12-22).
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Ordinal } from '@tlt/data/types';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import { groupedBlock, type Grouping, PAGE, SINGLES_ID } from '../../pages/a2/list';

const SITES = join(import.meta.dirname, '../../../../..');
const model = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
const ctx = createCtx(model, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });

// Synthetic lists: ordinals index `keys`, on fixture rows (only their durations are read).
function block(keys: readonly string[], page: number, maxGroups?: number) {
  const all = keys.map((_, i) => i as Ordinal);
  const g: Grouping = { key: (o) => keys[o]!, head: (k) => k, id: (k) => `t-${k}`, ...(maxGroups ? { maxGroups } : {}) };
  const m = { ...model, rows: all.map((i) => model.rows[i % model.rows.length]!) } as typeof model;
  const c = { ...ctx, recordingRow: (o: Ordinal) => `<li class="rec">${o}</li>` } as typeof ctx;
  const b = groupedBlock(c, m, all, g, { base: '/x', page });
  return { html: b.html, at: (id: string) => b.entries.filter((e) => e.href.endsWith(`#${id}`)).map((e) => e.n) };
}
const rep = (k: string, n: number) => Array<string>(n).fill(k);

describe('a group cut by a page boundary', () => {
  for (const page of [1, 2]) {
    it(`3 + 1: the one row left is its own group, not a one-recording one (page ${page})`, () => {
      const b = block([...rep('big', PAGE - 3), ...rep('cut', 4), 'a', 'b', 'c', 'd'], page);
      expect(b.at('t-cut')).toEqual([3, 1]);
      expect(b.at(SINGLES_ID)).toEqual([4]);
      expect(b.html).toMatch(/<details[^>]*id="t-cut"/);
    });
    it(`1 + 1 on a page over its group limit: its own group on both pages (page ${page})`, () => {
      const b = block([...rep('big', PAGE - 7), ...rep('x', 2), ...rep('y', 2), ...rep('z', 2), ...rep('cut', 2), 'a', 'b', 'c'], page, 3);
      expect(b.at('t-cut')).toEqual([1, 1]);
      expect(b.html).toMatch(/<details[^>]*id="t-cut"/);
    });
  }
});
