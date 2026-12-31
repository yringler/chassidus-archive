import { describe, expect, it } from 'vitest';
import { FIXTURE_DATA } from '../paths';
import { loadModel } from '../data';
import { deriveCycle } from '../derive';
import { resolveName, validateSite } from '../config';
import { compile, DEFAULT_SOURCES, select, validateExpr } from '../select';

const model = loadModel(FIXTURE_DATA);
const env = { cycle: deriveCycle(model) };

describe('select DSL', () => {
  it('validates expressions', () => {
    expect(() => validateExpr({ has: ['work', 'work:tanya'] })).not.toThrow();
    expect(() => validateExpr({ nope: 1 })).toThrow();
    expect(() => validateExpr({ has: ['work'] })).toThrow();
  });
  it('keeps canonical hm/otzer/chasidut/ytchassidus/yoelchazara rows unless told otherwise', () => {
    const all = select(model.rows, {}, env);
    for (const r of all) {
      expect(['hm', 'otzer', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin']).toContain(r.src);
      expect(r.canonical).toBe(true);
    }
    const extra = select(model.rows, { extra_sources: ['gurari', 'baras'] } as never, env);
    expect(extra.length).toBeGreaterThanOrEqual(all.length);
  });
  it('chasidut is a default source (2026-12-18); naming sources leaves it out', () => {
    expect(() => validateExpr({ src: 'chasidut' })).not.toThrow();
    expect(() => validateExpr({ src: ['hm', 'chasidut'] })).not.toThrow();
    const row = (src: string) => ({ src, canonical: true }) as never;
    const rows = [row('hm'), row('otzer'), row('chasidut'), row('gurari')];
    expect(select(rows, { sources: ['hm', 'otzer'] } as never, env).map((r) => r.src)).toEqual(['hm', 'otzer']);
    expect(select(rows, { extra_sources: ['gurari'] } as never, env).map((r) => r.src)).toEqual(['hm', 'otzer', 'chasidut', 'gurari']);
  });
  it('ytchassidus is a default source (2026-12-21); its copies stay out; a pin leaves it out', () => {
    expect(DEFAULT_SOURCES).toEqual(['hm', 'otzer', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud']);
    const row = (src: string, canonical = true) => ({ src, canonical }) as never;
    const rows = [row('hm'), row('otzer'), row('chasidut'), row('ytchassidus'), row('ytchassidus', false), row('yoelchazara'), row('yoelchazara', false), row('gurari')];
    expect(select(rows, {}, env).map((r) => r.src)).toEqual(['hm', 'otzer', 'chasidut', 'ytchassidus', 'yoelchazara']);
    expect(select(rows, { sources: ['hm', 'otzer', 'chasidut'] } as never, env).map((r) => r.src)).toEqual(['hm', 'otzer', 'chasidut']);
  });
  it('combines all / any / not', () => {
    const tanya = select(model.rows, { has: ['work', 'work:tanya'] } as never, env);
    const notTanya = select(model.rows, { not: { has: ['work', 'work:tanya'] } } as never, env);
    const both = select(model.rows, { any: [{ has: ['work', 'work:tanya'] }, { not: { has: ['work', 'work:tanya'] } }] } as never, env);
    expect(tanya.length + notTanya.length).toBe(both.length);
    expect(tanya.length).toBeGreaterThan(0);
    const p = compile({ all: [{ has: ['work', 'work:tanya'] }, { not: { has: ['work', 'work:tanya'] } }] } as never, env);
    expect(model.rows.filter(p)).toHaveLength(0);
  });
  it('class_kind: a kind, a list, null for none', () => {
    expect(() => validateExpr({ class_kind: 'summary' })).not.toThrow();
    expect(() => validateExpr({ class_kind: ['summary', null] })).not.toThrow();
    expect(() => validateExpr({ class_kind: 'lecture' })).toThrow();
    expect(() => validateExpr({ class_kind: [] })).toThrow();
    const row = (k: string | null) => ({ class_kind: k === null ? undefined : { kind: k, method: 'title' } }) as never;
    const summary = compile({ class_kind: 'summary' } as never, env);
    const notSummary = compile({ not: { class_kind: 'summary' } } as never, env);
    const none = compile({ class_kind: null } as never, env);
    expect([summary(row('summary')), summary(row('course_part')), summary(row(null))]).toEqual([true, false, false]);
    expect([notSummary(row('summary')), notSummary(row('course_part')), notSummary(row(null))]).toEqual([false, true, true]);
    expect([none(row('summary')), none(row(null))]).toEqual([false, true]);
  });
});

describe('select DSL: lt, taught_year and pass', () => {
  const row = (x: Record<string, unknown>) => ({ src: 'hm', canonical: true, ...x }) as never;
  it('lt: a numeric column below a number; null never matches', () => {
    expect(() => validateExpr({ lt: ['duration_s', 600] })).not.toThrow();
    expect(() => validateExpr({ lt: ['title', 600] })).toThrow();
    expect(() => validateExpr({ lt: ['duration_s', '600'] })).toThrow();
    const p = compile({ lt: ['duration_s', 600] });
    expect([row({ duration_s: 599 }), row({ duration_s: 600 }), row({ duration_s: null })].map(p)).toEqual([true, false, false]);
  });
  it('taught_year: a year, a list, null for none', () => {
    expect(() => validateExpr({ taught_year: 5785 })).not.toThrow();
    expect(() => validateExpr({ taught_year: [5784, null] })).not.toThrow();
    expect(() => validateExpr({ taught_year: '5785' })).toThrow();
    expect(() => validateExpr({ taught_year: [] })).toThrow();
    const rows = [row({ class_date: { taught_year: 5785 } }), row({ class_date: { taught_year: 5777 } }), row({ class_date: null }), row({})];
    expect(rows.map(compile({ taught_year: 5785 }))).toEqual([true, false, false, false]);
    expect(rows.map(compile({ taught_year: null }))).toEqual([false, false, true, true]);
    expect(rows.map(compile({ taught_year: [5777, null] }))).toEqual([false, true, true, true]);
  });
  it('pass: a whole key, a list, "*" for any, null for none (backward compatible: old operators unchanged)', () => {
    expect(() => validateExpr({ pass: 'tanya/likkutei_amarim:58:5772' })).not.toThrow();
    expect(() => validateExpr({ pass: ['tanya/likkutei_amarim:58:5772', null] })).not.toThrow();
    expect(() => validateExpr({ pass: '*' })).not.toThrow();
    expect(() => validateExpr({ pass: 5772 })).toThrow();
    expect(() => validateExpr({ pass: [] })).toThrow();
    expect(() => validateExpr({ pass: '' })).toThrow();
    const rows = [row({ pass: { key: 'a:58:5772', year: 5772, pos: 1 } }), row({ pass: { key: 'a:58:5773', year: 5773, pos: 1 } }), row({ pass: null }), row({})];
    expect(rows.map(compile({ pass: 'a:58:5772' }))).toEqual([true, false, false, false]);
    expect(rows.map(compile({ pass: '*' }))).toEqual([true, true, false, false]);
    expect(rows.map(compile({ pass: null }))).toEqual([false, false, true, true]);
    expect(rows.map(compile({ pass: ['a:58:5773', null] }))).toEqual([false, true, true, true]);
    // A key is compared whole: a prefix of it is not a match (no glob, no splitting).
    expect(rows.map(compile({ pass: 'a:58' }))).toEqual([false, false, false, false]);
    expect(select(rows, { any: [{ all: [{ pass: null }] }, { pass: ['a:58:5772'] }] } as never).length).toBe(3);
  });
});

describe('site.json name_from', () => {
  const base = { slug: 'x', tagline: { he: 'ת', en: 't' }, group: 'voices', ui_langs: ['en'], wa: { theme: 'default', palette: 'default', brand: 'indigo', scheme: 'light' },
    brand_key: '#123456', fonts: ['assistant'], routes: [{ path: '/', module: 'home' }] };
  const fonts = new Set(['assistant']);
  it('takes the name from the speaker record of the select', () => {
    const s = validateSite({ ...base, name_from: 'speaker', select: { speaker: 7 } }, fonts);
    const got = resolveName(s, (id) => (id === 7 ? { name_he: 'הרב', name_en: 'Rabbi' } : undefined));
    expect(got.name).toEqual({ he: 'הרב', en: 'Rabbi' });
    expect(() => resolveName(s, () => undefined)).toThrow(/speaker 7/);
  });
  it('refuses a hand-set name beside it, and a select of no one speaker', () => {
    expect(() => validateSite({ ...base, name_from: 'speaker', name: { he: 'א', en: 'a' }, select: { speaker: 7 } }, fonts)).toThrow(/set one/);
    expect(() => validateSite({ ...base, name_from: 'speaker', select: { speaker: [7, 8] } }, fonts)).toThrow(/one speaker/);
    expect(() => validateSite({ ...base, name_from: 'author', select: { speaker: 7 } }, fonts)).toThrow(/name_from/);
    const plain = validateSite({ ...base, name: { he: 'א', en: 'a' }, select: { speaker: 7 } }, fonts);
    expect(resolveName(plain, () => undefined)).toBe(plain);
  });
});

