// MF2 checks that need no build: the registry rules, the group order, the filter's text, the
// page's directory and counts (at the planned 35 sites), and the calendar slot's rule.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Registry, RegistryEntry } from '@tlt/data/types';
import { card, checkRegistry, filterText, fold, page, rotateDays, sortGroup, yomTovRuns } from '../build';

const ROOT = join(__dirname, '../../../..');
const cfg = JSON.parse(readFileSync(join(__dirname, '../config.json'), 'utf8'));
const groups = cfg.groups.map((g: { key: string }) => g.key);
const fixture = (): Registry => JSON.parse(readFileSync(join(ROOT, 'packages/data/fixtures/mini/sites.json'), 'utf8'));

describe('registry checks', () => {
  it('accepts the fixture registry', () => expect(() => checkRegistry(fixture(), groups)).not.toThrow());
  it('fails a tagline over 90 characters', () => {
    const r = fixture();
    r.sites[0]!.tagline.en = 'x'.repeat(91);
    expect(() => checkRegistry(r, groups)).toThrow(/tagline\.en is 91 characters/);
  });
  it('fails a missing short_name and warns on a long one', () => {
    const r = fixture();
    delete (r.sites[0] as { short_name?: unknown }).short_name;
    expect(() => checkRegistry(r, groups)).toThrow(/short_name\.en is missing/);
    const r2 = fixture();
    r2.sites[0]!.short_name = { en: 'Reb Chaim Shalom Deitch', he: 'x' };
    expect(checkRegistry(r2, groups)).toEqual([expect.stringMatching(/short_name\.en is 23 characters/)]);
  });
  it('fails a duplicate featured rank and an unknown group', () => {
    const r = fixture();
    r.sites[1]!.featured = r.sites[0]!.featured;
    (r.sites[2] as { group: string }).group = 'nowhere';
    expect(() => checkRegistry(r, groups)).toThrow(/featured rank .*\n.*|group "nowhere"/s);
  });
});

/** The fixture plus `extra` made-up teachers: the collection at its planned size. */
function grown(extra: number): RegistryEntry[] {
  const r = fixture();
  const t = r.sites.find((s) => s.group === 'voices') as RegistryEntry;
  for (let i = 0; i < extra; i++) r.sites.push({ ...t, slug: `t-${i}`, name: { en: `Reb Teacher ${i}`, he: `ר' מגיד ${i}` }, short_name: { en: `Teacher ${i}`, he: `מגיד ${i}` }, hours: 100 + i * 37 % 500, featured: null });
  return r.sites;
}

describe('the page', () => {
  const sites = grown(28);
  const groups = cfg.groups.map((g: { key: string }) => [g, sortGroup(g, sites.filter((s) => s.group === g.key))]);
  const html = page({ cfg, sites, groups, dark: new Set(), css: 'x.css', js: 'x.js', icon: 'x.svg', lang: '', meta: '{}', hosts: { home: 'h.example', archive: 'a.example', explore: 'e.example', mini: { en: 'Collections', he: 'אוספים' } }, rotate: { before: null, otherwise: null } });
  it('orders teachers by hours, most first', () => {
    const v = groups.find(([g]: [{ key: string }]) => g.key === 'voices')[1] as RegistryEntry[];
    expect(v.length).toBe(29);
    expect(v.map((s) => s.hours)).toEqual([...v.map((s) => s.hours)].sort((a, b) => b - a));
  });
  it('has one directory pill per site, linking to the site, and no colour bar', () => {
    const pills = [...html.matchAll(/<a class="ix-pill ix-c-([a-z0-9-]+)" href="([^"]+)"/g)];
    expect(pills.length).toBe(sites.length);
    for (const p of pills) expect(p[2]).toBe(`/${p[1]}/`);
    expect(html).not.toMatch(/ix-spectrum|href="#c-/);
    expect(html).toContain('ix-dir-many');
  });
  it('generates every count: the kicker and each group', () => {
    expect(html).toContain(`${sites.length} collections`);
    expect(html).toContain(`${sites.length} אוספים`);
    for (const m of html.matchAll(/<section class="ix-group[^"]*" id="g-([a-z]+)"[\s\S]*?<span class="ix-gcount">(\d+)<\/span>([\s\S]*?)<\/section>/g)) {
      expect((m[3]!.match(/class="ix-card[ "]/g) ?? []).length).toBe(Number(m[2]));
    }
    expect(JSON.stringify(cfg.groups) + JSON.stringify([cfg.kicker, cfg.headline, cfg.lede])).not.toMatch(/three|שלושה|Eighteen|שמונה עשר/);
  });
  it('draws teachers as compact cards and marks featured cards in words', () => {
    const t = sites.find((s) => s.group === 'voices') as RegistryEntry;
    expect(card(t, 0, false, true)).toContain('ix-card-s');
    const f = sites.find((s) => s.featured !== null) as RegistryEntry;
    expect(card(f, 0, false)).toContain('Start here');
  });
  it('gives the filter both languages, folded', () => {
    expect(fold('Ḥassidus ״זליגסון״  X')).toBe('hassidus זליגסון x');
    const t = filterText(fixture().sites[0]!);
    expect(t).toContain(fixture().sites[0]!.slug);
    expect(t).toContain(fold(fixture().sites[0]!.name.he));
  });
});

describe('calendar slot', () => {
  const runs = yomTovRuns(cfg.rotate, '2026-12-01', '2027-12-31');
  const days = rotateDays(runs, cfg.rotate.window_days);
  it('finds the yamim tovim from hebcal and the Chassidic dates', () => {
    const en = runs.map((r) => `${r.from} ${r.en}`);
    expect(en).toContain('2026-12-05 Chanukah');
    expect(en).toContain('2027-04-22 Pesach');
    expect(en).toContain('2027-10-02 Rosh Hashanah');
    expect(en).toContain('2027-01-18 Yud Shvat');
    expect(runs.find((r) => r.en === 'Chanukah')?.to).toBe('2026-12-12');
    expect(en.some((x) => /Hoshana|Shushan|Katan/.test(x))).toBe(false);
  });
  it('shows moadim 14 days before a yom tov through its last day, parsha otherwise', () => {
    expect(days.has('2026-12-10')).toBe(true); // Chanukah
    expect(days.has('2027-04-08')).toBe(true); // 14 days before Pesach
    expect(days.has('2027-04-07')).toBe(false);
    expect(days.has('2027-02-15')).toBe(false);
  });
});
