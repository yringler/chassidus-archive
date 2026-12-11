/**
 * Tanya Yomi in the explorer, on the real data build (pipeline d1-10; the fixture has none):
 * a day whose portion spans two chapters shows today's portion classes (`portion.r`, with the
 * portion's own cycle) and both chapters' whole-chapter classes, labelled as the superset; a
 * chapter's Voices panel lists the daily portions inside it by cycle, and `#ty-<tyid>` opens one.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import type { Luach, Subject, TanyaYomi } from '@tlt/data/types';

const DATA = join(dirname(fileURLToPath(import.meta.url)), '../../../../dist/explore/data/v1');
const read = <T>(p: string): T => JSON.parse(readFileSync(join(DATA, p), 'utf8')) as T;
let luach: Luach | null = null;
let ty: TanyaYomi | null = null;
let subjects: Subject[] = [];
try {
  luach = read<Luach>('calendar/luach.json');
  ty = read<TanyaYomi>('calendar/tanya-yomi.json');
  subjects = read<Subject[]>('subjects.json');
} catch {
  /* an older data build: skipped below */
}
const bySid = new Map(subjects.map((s) => [s.sid, s]));
const today = new Date().toISOString().slice(0, 10);
// The first day from today on whose portion spans two chapters with subjects.
const span = luach?.days.find((d) => d.d >= today && (d.learning.tanya?.portion?.chapters.filter((c) => c.sid).length ?? 0) > 1);

test.describe('Tanya Yomi', () => {
  test.skip(!span || !ty, 'needs a data build with calendar/tanya-yomi.json');

  test('a spanning day shows the portion and both whole chapters', async ({ page }) => {
    const p = span!.learning.tanya!.portion!;
    await page.goto(`/day/${bySid.get(span!.cal)!.slug}?lang=en`);
    await page.locator('#s-learn > summary').click();
    const col = page.getByTestId('tanya-col');
    await expect(col).toBeVisible({ timeout: 30_000 });
    await expect(col.getByTestId('tanya-cycle')).toHaveAttribute('data-cycle', p.cycle);
    await expect(page.getByTestId('stack-tanya').locator('.xp-row')).toHaveCount(p.r.length, { timeout: 30_000 });
    await expect(col.getByTestId('learn-tanya-chapter')).toBeVisible();
    await expect(page.getByTestId('stack-tanya-chapter').getByText('The whole chapters')).toBeVisible();
    for (const c of p.chapters) {
      if (!c.sid) continue;
      await expect(col.locator(`[data-part="${c.part}"]`).first()).toBeVisible();
      await expect(page.getByTestId('stack-tanya-chapter').locator(`a[href="/voices/${bySid.get(c.sid)!.slug}"]`)).toHaveCount(1);
    }
    const n = await page.getByTestId('chapter-n').textContent();
    await expect(page.getByTestId('chapter-browse')).toContainText(n!.trim());
  });

  test('a chapter lists its daily portions by cycle; #ty-<tyid> opens one', async ({ page }) => {
    const p = span!.learning.tanya!.portion!;
    const sid = p.chapters.find((c) => c.sid)!.sid!;
    const tyids = ty!.by_sid[sid]!;
    await page.goto(`/voices/${bySid.get(sid)!.slug}?lang=en#ty-${p.tyid}`);
    const box = page.getByTestId('tanya-portions');
    await expect(box).toBeVisible({ timeout: 30_000 });
    await expect(box.locator('li[data-tyid]')).toHaveCount(tyids.length);
    await expect(box.locator('details[data-cycle]')).toHaveCount(new Set(ty!.portions.filter((x) => tyids.includes(x.tyid)).map((x) => x.cycle)).size);
    await expect(box.locator(`details[data-cycle="${p.cycle}"]`)).toHaveAttribute('open', '');
    await expect(page.locator(`#ty-${p.tyid} .xp-row`)).toHaveCount(p.r.length);
  });
});
