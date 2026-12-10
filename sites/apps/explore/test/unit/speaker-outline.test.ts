/**
 * The speaker page's list plan (AGENTS.md "Pagination and counts"): above the limit the list is an
 * outline, and every entry's count equals what its Browse filter returns.
 */
import { describe, expect, it } from 'vitest';
import { buildFacets } from '@tlt/data-client';
import type { RecordingIndex } from '@tlt/data/types';
import { browseHref, readBrowse, slugMap } from '../../src/lib/browse';
import { runQuery, type EngineState } from '../../src/lib/query';
import { bySeries, facts, buildLook, NONE, pass, planList, type Sel } from '../../src/views/speaker/model';
import { index, subjects } from './fixture';

// Every row given to one speaker, so the whole fixture is one speaker's list.
const x: RecordingIndex = { ...index, sp: index.sp.map(() => 1) };
const look = buildLook(subjects);
const st: EngineState = { index: x, fx: buildFacets(x, subjects.map((s) => s.facet)), titles: [], order: new Uint32Array() };
const sm = slugMap(subjects);
const none: Sel = { rebbe: null, work: null, from: null, to: null };

function browseCount(sel: Sel, level: string, v: number | string): number {
  const filter: Record<string, (number | string)[]> = { sp: [1] };
  if (sel.rebbe !== null) filter['rebbe'] = [sel.rebbe];
  if (sel.work !== null) filter['work'] = [sel.work];
  filter[level] = [v];
  const q = new URL('http://x' + browseHref({ filter }, sm)).searchParams;
  return runQuery(st, { filter: readBrowse(q, sm).filter, limit: 0 }).total;
}

describe('planList', () => {
  const rows = facts(x, look, 1);

  it('lists everything at or under the limit', () => {
    const p = planList(x, look, rows, none, rows.length);
    expect(p.sections).toEqual([]);
    expect(p.rest.length).toBe(rows.length);
  });

  it('outlines above the limit, each count equal to Browse', () => {
    const p = planList(x, look, rows, none, 10);
    expect(p.sections.length).toBeGreaterThan(0);
    for (const sec of p.sections) {
      expect(sec.level).not.toBe('page');
      expect(sec.entries.length).toBeGreaterThanOrEqual(2);
      for (const e of sec.entries) expect(browseCount(none, sec.level, e.v)).toBe(e.n);
    }
    // The rest is what no entry holds.
    const held = new Set<number>();
    for (const sec of p.sections)
      for (const f of rows) for (const e of sec.entries) if (rowHas(f.o, sec.level, e.v)) held.add(f.o);
    for (const f of p.rest) expect(held.has(f.o)).toBe(false);
  });

  it('splits a "none" selection on this page, by year', () => {
    const sel: Sel = { ...none, work: NONE };
    const listed = rows.filter((f) => pass(f, sel));
    const p = planList(x, look, listed, sel, 3);
    for (const sec of p.sections) {
      expect(sec.level).toBe('page');
      for (const e of sec.entries) expect(listed.filter((f) => pass(f, { ...sel, from: e.v as number, to: e.v as number })).length).toBe(e.n);
    }
  });

  it('groups rows by series, rows in no series last', () => {
    const g = bySeries(x, rows);
    expect(g.reduce((s, r) => s + r.rows.length, 0)).toBe(rows.length);
    if (g.some((r) => r.se === null)) expect(g[g.length - 1]!.se).toBeNull();
  });
});

function rowHas(o: number, level: string, v: number | string): boolean {
  return level === 'se' ? x.se[o] === v : (x.f[o] ?? []).includes(v as number);
}
