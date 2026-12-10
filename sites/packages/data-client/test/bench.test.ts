/**
 * D2 acceptance: a three-word query over a synthetic 36,000-row index answers in under 30 ms
 * in Node. The index is the fixture's 58 rows repeated with varied titles, speakers and facets.
 *
 * Timing on a shared machine is noisy (38 ms medians were seen with eight builds running), so
 * each check takes the best of its runs, which load barely moves, against the target, and
 * allows the median twice the target. `TLT_BENCH_STRICT=1` holds the median to the target too.
 */
import type { RecordingIndex } from '@tlt/data/types';
import { describe, expect, it } from 'vitest';
import { buildFacets, counts } from '../src/facets';
import { prepareTitles, searchRecordings } from '../src/search';
import { fx } from './fixture';

const N = 36_000;
const WORDS = ['תניא', 'פרק', 'שיעור', 'מאמר', 'ד״ה', 'תורה', 'אור', 'לקוטי', 'שיחות', 'פרשת', 'chapter', 'tanya', 'maamar', 'farbrengen', 'חלק', 'כסלו', 'תשל״ט'];

function synthetic(): RecordingIndex {
  let seed = 1;
  // mulberry32
  const rnd = (k: number) => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % k;
  };
  const src = fx.index;
  const pick = <T>(col: T[], o: number): T => col[o % src.n]!;
  const ix: RecordingIndex = { n: N, id: [], t: [], sp: [], d: [], l: [], src: [], f: [], se: [], p: [], c: [], u: [], pl: [], tr: [] };
  for (let o = 0; o < N; o++) {
    ix.id.push(String(o));
    ix.t.push(`${pick(src.t, o)} ${WORDS[rnd(WORDS.length)]} ${WORDS[rnd(WORDS.length)]} ${rnd(500)}`);
    ix.sp.push(rnd(210));
    ix.d.push(rnd(5000));
    ix.l.push(pick(src.l, o));
    ix.src.push(pick(src.src, o));
    ix.f.push([...new Set([rnd(5000), rnd(5000), rnd(60), rnd(10), 5000 + rnd(400)])].sort((a, b) => a - b));
    ix.se.push(rnd(4) ? null : String(rnd(700)));
    ix.p.push(rnd(30) || null);
    ix.c.push(rnd(10) ? null : rnd(N));
    ix.u.push(null);
    ix.pl.push(1);
    ix.tr.push(0);
  }
  return ix;
}

const SLACK = process.env['TLT_BENCH_STRICT'] === '1' ? 1 : 2;

/** Best and median of `runs` timed calls (after three warm-ups). */
function timed(f: () => void, runs = 15): { best: number; median: number } {
  for (let i = 0; i < 3; i++) f();
  const t: number[] = [];
  for (let i = 0; i < runs; i++) {
    const s = performance.now();
    f();
    t.push(performance.now() - s);
  }
  t.sort((a, b) => a - b);
  return { best: t[0]!, median: t[runs >> 1]! };
}

function expectWithin(ms: { best: number; median: number }, target: number): void {
  expect(ms.best).toBeLessThan(target);
  expect(ms.median).toBeLessThan(target * SLACK);
}

describe('benchmark, 36,000 rows', () => {
  const ix = synthetic();
  let titles: string[] = [];
  const prep = timed(() => (titles = prepareTitles(ix)), 3).median;

  it('three-word queries answer in under 30 ms', () => {
    for (const q of ['תורה אור חלק', 'פרק כז תניא', 'likutei amarim chapter', 'ת ש ל']) {
      let total = 0;
      const ms = timed(() => (total = searchRecordings(ix, titles, q).total));
      console.log(`search "${q}": median ${ms.median.toFixed(2)} ms, best ${ms.best.toFixed(2)} ms, ${total} hits (titles prepared in ${prep.toFixed(1)} ms)`);
      expectWithin(ms, 30);
    }
  });

  it('facet counts for a filter change stay under 50 ms', () => {
    const fi = buildFacets(ix);
    let n = 0;
    const ms = timed(() => {
      const c = counts(fi, { sp: [3, 4, 5], l: ['yi'] });
      n = c.get('f')!.size;
    }, 7);
    console.log(`counts over ${n} subject values + other groups: median ${ms.median.toFixed(2)} ms, best ${ms.best.toFixed(2)} ms`);
    expectWithin(ms, 50);
  });
});
