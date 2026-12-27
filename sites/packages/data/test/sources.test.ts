import { describe, expect, it } from 'vitest';
import { SOURCES, joinNames, sourceList, sourcesIn } from '../src/sources';

const counts = { hm: 5, otzer: 4, chasidut: 3, ytchassidus: 2, yoelchazara: 1, zichronos: 1, gurari: 1, baras: 1, mgourarie: 1, mayonei: 1, heichalmonsey: 1, alperowitz: 1, klyne: 1, dalfin: 1 };

describe('sources', () => {
  it('names every public source with rows, and the students’ archives once', () => {
    const l = sourceList(counts);
    for (const s of Object.values(SOURCES).filter((x) => x.kind === 'public')) {
      expect(l.en).toContain(s.name.en);
      expect(l.he).toContain(s.name.he);
    }
    expect(l.en.match(/students/g)).toHaveLength(1);
    expect(l.en.match(/Drives/g)).toHaveLength(1);
    expect(l.en).not.toContain('Alperowitz');
    expect(l.en).toMatch(/ and archives kept by teachers’ students$/);
  });
  it('leaves out a source with no rows', () => {
    const { chasidut: _, mayonei: _m, heichalmonsey: _h, alperowitz: _a, klyne: _k, dalfin: _d, ...rest } = counts;
    expect(sourceList({ ...rest, ytchassidus: 0, yoelchazara: 0 }).en).toBe('Heichal Menachem, Otzer HaChassidus, Zichronos of the Rebbe and archives kept by teachers’ students');
    expect(sourcesIn({ hm: 1, gurari: 1 }, 'public').map((s) => s.src)).toEqual(['hm']);
  });
  it('prefixes every Hebrew item', () => {
    expect(joinNames([{ en: 'a', he: 'א' }, { en: 'b', he: 'ב' }, { en: 'c', he: 'ג' }], 'מ')).toEqual({ en: 'a, b and c', he: 'מא, מב ומג' });
    expect(joinNames([])).toEqual({ en: '', he: '' });
  });
});
