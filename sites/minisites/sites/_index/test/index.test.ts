// MF2 checks that need no build: the registry rules and the calendar slot's rule.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Registry } from '@tlt/data/types';
import { checkRegistry, rotateDays, yomTovRuns } from '../build';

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
  it('fails a duplicate featured rank and an unknown group', () => {
    const r = fixture();
    r.sites[1]!.featured = r.sites[0]!.featured;
    (r.sites[2] as { group: string }).group = 'nowhere';
    expect(() => checkRegistry(r, groups)).toThrow(/featured rank .*\n.*|group "nowhere"/s);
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
