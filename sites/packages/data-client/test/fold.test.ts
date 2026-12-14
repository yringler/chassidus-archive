/**
 * Zichronos pieces (index `pc`, pipeline d1-11): a piece is left out wherever its full recording is
 * also listed (`foldPieces`, `counts(…, { fold })`, `listOnce`). The fixture has no `pc`, so these
 * tests give some of its rows one and compare with a brute-force fold.
 */
import type { Facet, RecordingIndex } from '@tlt/data/types';
import { describe, expect, it } from 'vitest';
import { Bitset } from '../src/bitset';
import { buildFacets, counts, durationBucket, foldPieces, select, type FacetGroup, type FacetValue, type Filter } from '../src/facets';
import { listOnce } from '../src/fold';
import { fx } from './fixture';

const facetOf: Facet[] = fx.subjects.map((s) => s.facet);
// Pieces: rows 1, 2, 3 inside row 0; row 5 inside row 4; row 7 inside row 6 (6 itself a piece of 4).
const pcOf: Record<number, number> = { 1: 0, 2: 0, 3: 0, 5: 4, 7: 6, 6: 4 };
const ix: RecordingIndex = { ...fx.index, pc: Array.from({ length: fx.index.n }, (_, o) => pcOf[o] ?? null) };
const fi = buildFacets(ix, facetOf);

function valuesOf(o: number, g: FacetGroup): FacetValue[] {
  switch (g) {
    case 'sp': return ix.sp[o] == null ? [] : [ix.sp[o]!];
    case 'l': return ix.l[o] == null ? [] : [ix.l[o]!];
    case 'src': return [ix.src[o]!];
    case 'se': return ix.se[o] == null ? [] : [ix.se[o]!];
    case 'dur': return ix.d[o] == null ? [] : [durationBucket(ix.d[o]!)];
    case 'canonical': return [ix.c[o] == null && !ix.dup?.[o] ? 1 : 0];
    case 'pl': return [ix.pl[o]!];
    case 'copy': return [ix.c[o] != null || ix.c.includes(o) ? 1 : 0];
    case 'f': return [];
    default: return ix.f[o]!.filter((s) => facetOf[s] === g);
  }
}
const passes = (o: number, filter: Filter, except?: FacetGroup) =>
  (Object.keys(filter) as FacetGroup[]).every((g) => g === except || !filter[g]?.length || valuesOf(o, g).some((v) => filter[g]!.includes(v)));
/** The rows a list shows: passing, minus pieces whose full recording also passes. */
const shown = (pass: (o: number) => boolean) =>
  [...Array(ix.n).keys()].filter((o) => pass(o) && !(pcOf[o] !== undefined && pass(pcOf[o]!)));

function check(filter: Filter) {
  expect(foldPieces(fi, select(fi, filter)).toArray(), JSON.stringify(filter)).toEqual(shown((o) => passes(o, filter)));
  const got = counts(fi, filter, null, undefined, { fold: true });
  for (const [g, values] of fi.groups)
    for (const [v] of values) {
      const want = shown((o) => passes(o, filter, g) && valuesOf(o, g).includes(v)).length;
      expect(got.get(g)!.get(v), `${JSON.stringify(filter)} ${g}=${v}`).toBe(want);
    }
}

describe('zichronos pieces', () => {
  it('records each piece with the values it shares with its full recording', () => {
    expect(fi.pieces.map((p) => [p.o, p.full])).toEqual([[1, 0], [2, 0], [3, 0], [5, 4], [6, 4], [7, 6]]);
    expect(buildFacets(fx.index, facetOf).pieces).toEqual([]);
    const p = fi.pieces[0]!;
    expect(p.shared.get('src')).toEqual(ix.src[0] === ix.src[1] ? [ix.src[0]] : undefined);
  });

  it('folds a piece only where its full recording is listed too', () => {
    const b = foldPieces(fi, Bitset.of(ix.n, [0, 1, 5, 6, 7]));
    expect(b.toArray()).toEqual([0, 5, 6]); // 1 in 0; 7 in 6; 5 and 6 stay (4 is not listed)
  });

  it('fold counts equal a brute-force fold', () => {
    check({});
    check({ canonical: [1] });
    check({ sp: [ix.sp[0]!] });
    for (const s of new Set([...ix.f[0]!, ...ix.f[1]!, ...ix.f[4]!, ...ix.f[5]!])) check({ [facetOf[s]!]: [s] });
    let seed = 11;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const groups = [...fi.groups.keys()];
    for (let t = 0; t < 30; t++) {
      const filter: Filter = {};
      const g = groups[Math.floor(rnd() * groups.length)]!;
      filter[g] = [...fi.groups.get(g)!.keys()].filter(() => rnd() < 0.5).slice(0, 3);
      check(filter);
    }
  });

  it('counts without fold are unchanged', () => {
    expect(counts(fi, {})).toEqual(counts(buildFacets(fx.index, facetOf), {}));
  });

  it('listOnce: copies, duplicates and pieces whose full recording is in the list', () => {
    const dup = Array.from({ length: ix.n }, (_, o) => (o === 5 ? 1 : 0)) as (0 | 1)[];
    const copy = ix.c.findIndex((c) => c != null);
    expect(listOnce({ ...ix, dup }, [0, 1, 2, 4, 5, 7, copy])).toEqual([0, 4, 7]);
    expect(listOnce(fx.index, [1, 2])).toEqual([1, 2]);
  });
});
