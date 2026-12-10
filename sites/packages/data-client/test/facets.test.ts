import type { Facet } from '@tlt/data/types';
import { describe, expect, it } from 'vitest';
import { Bitset } from '../src/bitset';
import { buildFacets, counts, durationBucket, select, type FacetGroup, type FacetValue, type Filter } from '../src/facets';
import { fx } from './fixture';

const ix = fx.index;
const facetOf: Facet[] = fx.subjects.map((s) => s.facet);
const fi = buildFacets(ix, facetOf);

/** The values a row has in a group, computed straight from the columns. */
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

function passes(o: number, filter: Filter, except?: FacetGroup): boolean {
  return (Object.keys(filter) as FacetGroup[]).every(
    (g) => g === except || !filter[g]?.length || valuesOf(o, g).some((v) => filter[g]!.includes(v)),
  );
}

function bruteCounts(filter: Filter, g: FacetGroup): Map<FacetValue, number> {
  const m = new Map<FacetValue, number>();
  for (let o = 0; o < ix.n; o++) {
    if (!passes(o, filter, g)) continue;
    for (const v of valuesOf(o, g)) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return m;
}

function check(filter: Filter, base?: Bitset) {
  const got = counts(fi, filter, base);
  for (const [g, values] of fi.groups) {
    const want = bruteCounts(filter, g);
    for (const [v] of values) {
      const w = [...Array(ix.n).keys()].filter((o) => (!base || base.has(o)) && passes(o, filter, g) && valuesOf(o, g).includes(v)).length;
      expect(got.get(g)!.get(v), `${g}=${v}`).toBe(base ? w : (want.get(v) ?? 0));
    }
  }
  const rows = select(fi, filter, base).toArray();
  expect(rows).toEqual([...Array(ix.n).keys()].filter((o) => (!base || base.has(o)) && passes(o, filter)));
}

describe('facets', () => {
  it('groups subject values by facet and covers every row', () => {
    expect([...fi.groups.keys()].sort()).toEqual(
      ['calendar', 'canonical', 'copy', 'dur', 'genre', 'l', 'parsha', 'person', 'piece', 'pl', 'rebbe', 'se', 'section', 'sp', 'src', 'tag', 'topic', 'work', 'year'],
    );
    expect(fi.groups.get('src')!.get('hm')!.rows.length).toBe(38);
    expect(fi.groups.get('canonical')!.get(1)!.rows.length).toBe(54);
    expect(fi.groups.get('pl')!.get(1)!.rows.length).toBe(57);
    expect(buildFacets(ix).groups.get('f')!.size).toBe(new Set(ix.f.flat()).size);
  });

  it('counts with no filter equal the column totals', () => check({}));

  it('canonical leaves out teacher-file duplicates as well as cluster copies', () => {
    // A canonical row (c null) flagged `dup` is not counted, so default Browse and its counts skip it.
    const o = ix.c.findIndex((c, i) => c == null && !ix.c.includes(i));
    expect(o).toBeGreaterThanOrEqual(0);
    const dup = Array.from({ length: ix.n }, (_, i) => (i === o ? 1 : 0)) as (0 | 1)[];
    const g = buildFacets({ ...ix, dup }, facetOf);
    const canon = (f: ReturnType<typeof buildFacets>, v: number) => Array.from(f.groups.get('canonical')!.get(v)?.rows ?? []);
    expect(canon(fi, 1)).toContain(o);
    expect(canon(g, 1)).not.toContain(o);
    expect(canon(g, 0)).toContain(o);
    expect(canon(g, 1).length).toBe(canon(fi, 1).length - 1);
    // Under the default filter (canonical = 1) each of its subjects counts one row fewer.
    for (const s of ix.f[o]!) {
      const g1 = facetOf[s]!;
      const before = counts(fi, { canonical: [1] }).get(g1)!.get(s)!;
      expect(counts(g, { canonical: [1] }).get(g1)!.get(s), `${g1}=${s}`).toBe(before - 1);
    }
    expect(ix.f[o]!.length).toBeGreaterThan(0);
  });

  it('counts equal a brute-force count for fixed filters', () => {
    const tanya = fx.subjects.find((s) => s.sid === 'work:tanya')!.i;
    check({ sp: [8] });
    check({ sp: [8, 58], l: ['yi'] });
    check({ work: [tanya], canonical: [1] });
    check({ src: ['otzer'], dur: [0, 1, 2] });
    check({ copy: [1] });
    check({ sp: [999999] });
    check({ sp: [8] }, Bitset.of(ix.n, [0, 1, 2, 7, 40, 41]));
  });

  it('counts equal a brute-force count for 30 random filters', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const groups = [...fi.groups.keys()];
    for (let t = 0; t < 30; t++) {
      const filter: Filter = {};
      for (let k = 0, m = 1 + Math.floor(rnd() * 3); k < m; k++) {
        const g = groups[Math.floor(rnd() * groups.length)]!;
        const vals = [...fi.groups.get(g)!.keys()];
        filter[g] = vals.filter(() => rnd() < 0.4).slice(0, 3);
      }
      check(filter);
    }
  });

  it('bitset basics', () => {
    const b = Bitset.of(70, [0, 31, 32, 69]);
    expect(b.count()).toBe(4);
    expect(b.toArray()).toEqual([0, 31, 32, 69]);
    expect(Bitset.all(70).count()).toBe(70);
    expect(Bitset.all(64).count()).toBe(64);
    expect(b.clone().and(Bitset.of(70, [31, 50])).toArray()).toEqual([31]);
    expect(b.andCount(Bitset.all(70))).toBe(4);
  });
});
