import { describe, expect, it } from 'vitest';
import { Bitset } from '../src/bitset';
import { matchLevel, prepareEntities, prepareTitles, searchEntities, searchRecordings } from '../src/search';
import { fx } from './fixture';

const LA27 = '/seforim/s/tanya/likkutei_amarim/27';
const parents = fx.subjects.map((s) => s.parent);
const byPath = prepareEntities(fx.entities);
const byParent = prepareEntities(fx.entities, parents);
const titles = prepareTitles(fx.index);
const ids = (os: number[]) => os.map((o) => fx.index.id[o]);

describe('matchLevel', () => {
  it('ranks whole word over word start over inside', () => {
    expect(matchLevel('פרק כז', 'כז')).toBe(3);
    expect(matchLevel('תניא יומי', 'תני')).toBe(2);
    expect(matchLevel('ספר המאמרימ', 'מאמרימ')).toBe(2); // after the proclitic ה
    expect(matchLevel('ובתניא', 'תניא')).toBe(2); // after two proclitics
    expect(matchLevel('likutei amarim', 'kutei')).toBe(1);
    expect(matchLevel('אמרימ', 'רימ')).toBe(1);
    expect(matchLevel('a\nkahn', 'kahn')).toBe(3);
    expect(matchLevel('abc', 'x')).toBe(0);
  });
});

describe('searchEntities', () => {
  for (const [name, es] of [['path ancestry', byPath], ['parent column', byParent]] as const) {
    describe(name, () => {
      it.each(['תניא פרק כז', 'tanya 27', 'Tanya, chapter 27', 'תַּנְיָא פֶּרֶק כ"ז', 'פרק כ״ז'])('%s puts Likkutei Amarim chapter 27 first', (q) => {
        expect(searchEntities(es, q)[0]?.entity.path).toBe(LA27);
      });
    });
  }

  it('finds speakers, works and series by prefix, either language', () => {
    expect(searchEntities(byPath, 'yoel')[0]?.entity).toMatchObject({ k: 'speaker', id: 8 });
    expect(searchEntities(byPath, "ר' יואל כהן")[0]?.entity).toMatchObject({ k: 'speaker', id: 8 });
    expect(searchEntities(byPath, 'tanya')[0]?.entity.path).toBe('/seforim/w/tanya');
    expect(searchEntities(byPath, 'תני')[0]?.entity.path).toBe('/seforim/w/tanya');
    expect(searchEntities(byPath, 'ליקוטי אמרים')[0]?.entity.path).toBe('/seforim/w/tanya/likkutei_amarim');
    expect(searchEntities(byPath, 'manis friedman').map((h) => h.entity.k)).toEqual(['speaker', 'series']);
  });

  it('ANDs the words and orders ties by size', () => {
    const hits = searchEntities(byPath, 'כסלו', 100);
    expect(hits.length).toBeGreaterThan(1);
    for (const h of hits) expect(h.entity.n.some((n) => n.includes('כסלו'))).toBe(true);
    for (let i = 1; i < hits.length; i++) {
      const [a, b] = [hits[i - 1]!, hits[i]!];
      expect(a.score > b.score || (a.score === b.score && a.entity.r >= b.entity.r)).toBe(true);
    }
    expect(searchEntities(byPath, 'tanya kislev')).toEqual([]);
    expect(searchEntities(byPath, '   ')).toEqual([]);
  });
});

describe('searchRecordings', () => {
  it('matches Hebrew titles through nikud, gershayim and final letters', () => {
    expect(ids(searchRecordings(fx.index, titles, 'מְחִיַּית עֲמָלֵק').ordinals)).toEqual(['2412', '1006841']);
    expect(ids(searchRecordings(fx.index, titles, 'תשל״ט').ordinals)).toEqual(['339']);
    expect(ids(searchRecordings(fx.index, titles, 'יביאו לבוש חלק').ordinals).slice(0, 3)).toEqual(['1003412', '1003415', '1003413']);
  });

  it('puts whole-word and word-start matches before inside matches', () => {
    // `כז` is a whole word in the chapter 27 titles and inside nothing else; `רק` only inside `פרק`.
    const r = searchRecordings(fx.index, titles, 'פרק כז');
    expect(ids(r.ordinals)).toEqual(['918', '937', '4227', '4386', '4387', '938']);
    const inside = searchRecordings(fx.index, titles, 'רק כז');
    expect(inside.total).toBe(6);
    const prefix = searchRecordings(fx.index, titles, 'likut');
    expect(ids(prefix.ordinals)).toEqual(['3076', 'b-60hrrt97']);
  });

  it('respects a facet filter and the limit', () => {
    const only = Bitset.of(fx.index.n, [fx.index.id.indexOf('4227')]);
    expect(ids(searchRecordings(fx.index, titles, 'פרק כז', { filter: only }).ordinals)).toEqual(['4227']);
    const r = searchRecordings(fx.index, titles, 'תורה אור', { limit: 2 });
    expect(r.ordinals).toHaveLength(2);
    expect(r.total).toBe(13);
    expect(searchRecordings(fx.index, titles, '').total).toBe(0);
  });
});
