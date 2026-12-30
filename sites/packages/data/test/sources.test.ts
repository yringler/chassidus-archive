import { describe, expect, it } from 'vitest';
import { SOURCES, joinNames, linkable, sourceList, sourcesIn, supportable } from '../src/sources';

const counts = { hm: 5, otzer: 4, chasidut: 3, ytchassidus: 2, yoelchazara: 1, zichronos: 1, gurari: 1, baras: 1, mgourarie: 1, mayonei: 1, heichalmonsey: 1, alperowitz: 1, klyne: 1, dalfin: 1, emunas: 1, shaarhayichud: 1 };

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
    const { chasidut: _, mayonei: _m, heichalmonsey: _h, alperowitz: _a, klyne: _k, dalfin: _d, emunas: _e, shaarhayichud: _s, ...rest } = counts;
    expect(sourceList({ ...rest, ytchassidus: 0, yoelchazara: 0 }).en).toBe('Heichal Menachem, Otzer HaChassidus, Zichronos of the Rebbe and archives kept by teachers’ students');
    expect(sourcesIn({ hm: 1, gurari: 1 }, 'public').map((s) => s.src)).toEqual(['hm']);
  });
  it('prefixes every Hebrew item', () => {
    expect(joinNames([{ en: 'a', he: 'א' }, { en: 'b', he: 'ב' }, { en: 'c', he: 'ג' }], 'מ')).toEqual({ en: 'a, b and c', he: 'מא, מב ומג' });
    expect(joinNames([])).toEqual({ en: '', he: '' });
  });
  it('names a source we don’t link to without its address (NO_LINK_HOSTS)', () => {
    expect(sourcesIn({ otzer: 4 })[0]).toMatchObject({ name: { en: 'Otzer HaChassidus' }, url: null, site: null });
    expect(sourcesIn({ hm: 4 })[0]?.url).toBe('https://chassidus.com/');
  });
  it('knows an address on such a host, its subdomains included', () => {
    for (const u of ['https://otzerhachassidus.com/play/', 'https://www.otzerhachassidus.com', 'http://OTZERHACHASSIDUS.com/wp-content/uploads/a.pdf']) expect(linkable(u), u).toBeNull();
    for (const u of ['https://chassidus.com/', 'https://notzerhachassidus.com/', 'https://us-east-1.linodeobjects.com/otzerhachassidus.com/a.mp3']) expect(linkable(u), u).toBe(u);
    expect(linkable(null)).toBeNull();
  });
  it('gives a payment page only over https, and says where a form on another company’s site is linked from', () => {
    expect(supportable(counts).map((s) => s.src)).toEqual(['hm', 'ytchassidus', 'dalfin', null]);
    expect(supportable({ hm: 0, dalfin: 1 }).map((s) => s.src)).toEqual(['dalfin', null]);
    for (const { src, name, support } of supportable(counts)) {
      expect(support.url, name.en).toMatch(/^https:/);
      expect(linkable(support.url), name.en).toBe(support.url);
      if (/cardknox/.test(support.url)) expect(support.official?.url, src ?? name.en).toMatch(/^https:/);
    }
  });
});
