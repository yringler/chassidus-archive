/**
 * normalize and slug: ported from @tlt/data-client's tests (package D2). The canonical
 * implementation lives here (lead decision); data-client re-exports it.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalize, queryWords } from '../src/normalize';
import { slug, subjectSlug } from '../src/slug';
import type { RecordingIndex, SearchEntity, Speaker, Subject } from '../src/types';

const V1 = resolve(import.meta.dirname, '../fixtures/v1');
const read = <T>(p: string): T => JSON.parse(readFileSync(join(V1, p), 'utf8')) as T;
const fx = {
  index: read<RecordingIndex>('recordings/index.json'),
  entities: read<SearchEntity[]>('search/entities.json'),
  subjects: read<Subject[]>('subjects.json'),
  speakers: read<Speaker[]>('speakers.json'),
};
describe('normalize', () => {
  it('removes nikud and cantillation', () => {
    expect(normalize('בְּרֵאשִׁ֖ית בָּרָ֣א')).toBe('בראשית ברא');
    expect(normalize('תַּנְיָא')).toBe('תניא');
    // Presentation forms decompose under NFKD (שּׁ, אַ).
    expect(normalize('שּׁאַ')).toBe('שא');
  });

  it('drops gershayim in four forms and geresh in three', () => {
    for (const g of ['"', '״', '”', "''"]) expect(normalize(`תשל${g}ט`)).toBe('תשלט');
    expect(normalize('“אדמו״ר”')).toBe('אדמור');
    for (const g of ["'", '׳', '’']) expect(normalize(`יט${g} כסלו`)).toBe('יט כסלו');
    expect(normalize('ה׳תשנ״ו')).toBe('התשנו');
  });

  it('folds final letters', () => {
    expect(normalize('ךםןףץ')).toBe('כמנפצ');
    expect(normalize('שלום אמן')).toBe('שלומ אמנ');
    expect(normalize('ר\' יואל כהן')).toBe('ר יואל כהנ');
  });

  it('treats maqaf, hyphens, dashes, slashes, brackets and commas as spaces', () => {
    expect(normalize('פרק כו-כז')).toBe('פרק כו כז');
    expect(normalize('בני־ישראל')).toBe('בני ישראל');
    expect(normalize('חלק – א / ב (ג) [ד] {ה}, ו')).toBe('חלק א ב ג ד ה ו');
  });

  it('handles mixed Hebrew and Latin', () => {
    expect(normalize('Likutei Amarim - Chapter 27: Spiritual Blues')).toBe('likutei amarim chapter 27: spiritual blues');
    expect(normalize('לקוטי אמרים - תניא - שיעור 23 (Perek 12 (2))')).toBe('לקוטי אמרימ תניא שיעור 23 perek 12 2');
    expect(normalize('  Tanya   תניא  ')).toBe('tanya תניא');
    expect(normalize('Café Rebbe’s')).toBe('cafe rebbes');
  });

  it('spells out Yiddish ligatures', () => {
    expect(normalize('\u05f2\u05f0\u05f1')).toBe('ייוווי');
    expect(normalize('\ufb1f')).toBe('יי');
  });

  it('is idempotent and query words are deduplicated', () => {
    for (const t of fx.index.t) expect(normalize(normalize(t))).toBe(normalize(t));
    expect(queryWords('תניא  תניא, פרק')).toEqual(['תניא', 'פרק']);
    expect(queryWords(' - ')).toEqual([]);
  });

  it('matches every normalized string in the fixture entities', () => {
    const byKey = new Map(fx.entities.map((e) => [`${e.k}:${e.id}`, e]));
    for (const s of fx.subjects) {
      const e = byKey.get(`subject:${s.i}`)!;
      const own = [s.label_he, s.label_en, ...s.aliases].filter((x): x is string => !!x).map(normalize).filter(Boolean);
      expect(e.n).toEqual([...new Set(own)]);
    }
    for (const s of fx.speakers) {
      const e = byKey.get(`speaker:${s.id}`)!;
      expect(e.n).toEqual([...new Set([s.name_he, s.name_en].filter((x): x is string => !!x).map(normalize))]);
    }
    for (const e of fx.entities) for (const n of e.n) expect(normalize(n)).toBe(n);
  });
});

describe('slug', () => {
  it('reproduces every subject slug of the fixture', () => {
    for (const s of fx.subjects) expect(subjectSlug(s.sid, s.key)).toBe(s.slug);
    expect(subjectSlug('sec:tanya/likkutei_amarim:27', 1)).toBe('tanya/likkutei_amarim/27');
  });

  it('reproduces every speaker slug of the fixture', () => {
    for (const s of fx.speakers) expect(slug(s.name_en ?? '')).toBe(s.slug);
    expect(slug("The Rebbe's voice")).toBe('the-rebbes-voice');
    expect(slug('ר׳ יואל')).toBe('');
    expect(slug('  Rabbi  Élie -- Kahn ')).toBe('rabbi-elie-kahn');
  });
});
