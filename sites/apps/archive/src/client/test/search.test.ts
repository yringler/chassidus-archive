/** The search worker's logic on the P0 fixture (acceptance A3: both Tanya 27 queries). */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RecordingIndex, SearchEntity, Speaker } from '@tlt/data/types';
import { addIndex, entities, prepare, recordings, type Query } from '../search.core';

const V1 = resolve(import.meta.dirname, '../../../../../packages/data/fixtures/v1');
const read = <T>(p: string): T => JSON.parse(readFileSync(join(V1, p), 'utf8')) as T;
const index = read<RecordingIndex>('recordings/index.json');
const x = prepare(read<SearchEntity[]>('search/entities.json'));
addIndex(x, index, read<Speaker[]>('speakers.json'));
const LA27 = '/seforim/s/tanya/likkutei_amarim/27';
const ask = (q: string, more: Partial<Query> = {}) => {
  const query: Query = { id: 1, q, ...more };
  return recordings(x, query, entities(x, query));
};

describe('search', () => {
  it.each(['תניא פרק כז', 'tanya 27'])('%s puts Likkutei Amarim chapter 27 first', (q) => {
    const a = ask(q);
    expect(a.e[0]?.path).toBe(LA27);
    // Recordings: the section's recordings follow, though their titles do not say "tanya 27".
    const tagged = index.id.filter((_, o) => index.f[o]!.includes(read<SearchEntity[]>('search/entities.json').find((e) => e.path === LA27)!.id as number) && index.c[o] == null);
    expect(tagged.length).toBeGreaterThan(0);
    for (const id of tagged) expect(a.r!.map((r) => r.id)).toContain(id);
  });

  it('leaves copies out and counts filters with their own group left out', () => {
    const all = ask('tanya');
    expect(all.total).toBeGreaterThan(0);
    for (const r of all.r!) expect(index.c[index.id.indexOf(r.id)]).toBeNull();
    const [lang, n] = all.c!.l[0]!;
    const only = ask('tanya', { l: lang });
    expect(only.total).toBe(n);
    // The language counts do not shrink when a language is chosen.
    expect(only.c!.l).toEqual(all.c!.l);
    expect(only.r!.every((r) => r.l === lang)).toBe(true);
  });

  it('limits recordings to n and returns entities only when asked', () => {
    expect(ask('tanya', { n: 2 }).r!.length).toBeLessThanOrEqual(2);
    const e = entities(x, { id: 2, q: 'kahn', ent: true });
    expect(e.r).toBeUndefined();
    expect(e.e.length).toBeLessThanOrEqual(8);
    expect(e.e[0]?.k).toBe('speaker');
  });

  it('finds nothing for an empty query', () => {
    expect(ask('  ').r).toEqual([]);
  });
});

// The same on the real build: `A3_DATA`, else dist/data/v1 when `npm run build:data` wrote real data there.
const REAL = process.env['A3_DATA'] ?? resolve(import.meta.dirname, '../../../../../dist/data/v1');
const real = existsSync(join(REAL, 'manifest.json')) && JSON.parse(readFileSync(join(REAL, 'manifest.json'), 'utf8')).counts.recordings > 1000;
describe.skipIf(!real)('search on dist/data/v1 (real data)', () => {
  const r = <T>(p: string): T => JSON.parse(readFileSync(join(REAL, p), 'utf8')) as T;
  it.each(['תניא פרק כז', 'tanya 27'])('%s puts Likkutei Amarim chapter 27 first, in under 100 ms', (q) => {
    const y = prepare(r<SearchEntity[]>('search/entities.json'));
    addIndex(y, r<RecordingIndex>('recordings/index.json'), r<Speaker[]>('speakers.json'));
    const t = performance.now();
    const query: Query = { id: 1, q };
    const a = recordings(y, query, entities(y, query));
    const ms = performance.now() - t;
    expect(a.e[0]?.path).toBe(LA27);
    expect(a.total).toBeGreaterThan(10);
    expect(ms).toBeLessThan(100);
  });
});
