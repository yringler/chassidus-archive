/**
 * The landing page at the collection's planned size: the real registry plus `--extra` (default 16)
 * made-up teacher sites in the `voices` group, built into a scratch folder that links back to the
 * real dist/mini (the built sites, luach, today files and fonts). Nothing in dist/mini changes.
 *
 *   npx tsx minisites/sites/_index/test/synthetic.ts [--extra 16] [--out <dir>]
 *   node minisites/sites/_index/test/check.mjs --dist <dir> --shots
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import type { Registry, RegistryEntry } from '@tlt/data/types';
import { buildIndex } from '../build';

const arg = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const real = resolve(arg('--dist') ?? 'dist/mini');
const out = resolve(arg('--out') ?? join(tmpdir(), 'ix-synthetic'));
const extra = Number(arg('--extra') ?? 16);

// Realistic name lengths for the speaker sites under way, then made-up ones.
const NAMES: [string, string][] = [
  ['Reb Chaim Shalom Deutch', "ר' חיים שלום דייטש"], ['Reb Zalman Gopin', "ר' זלמן גופין"], ['Reb Leibel Altein', "ר' לייבל אלטיין"], ['Reb Shlomo Kaplan', "ר' שלמה קפלן"],
  ['Reb Example Abramson', "ר' דוגמה אברמסון"], ['Rabbi Sample Berkowitz', 'הרב דוגמה ברקוביץ'], ['Reb Test Chaikin', "ר' ניסוי חייקין"], ['Rabbi Placeholder Dov', 'הרב ממלא מקום דב'],
  ['Reb Mock Eisenberg', "ר' דמה אייזנברג"], ['Rabbi Filler Friedman', 'הרב מילוי פרידמן'], ['Reb Dummy Goldberg', "ר' דמה גולדברג"], ['Reb Fake Hecht', "ר' מזויף העכט"],
  ['Rabbi Stub Israel', 'הרב בדל ישראל'], ['Reb Proto Jacobs', "ר' אב טיפוס יעקבס"], ['Reb Draft Klein', "ר' טיוטה קליין"], ['Rabbi Trial Lipsker', 'הרב ניסיון ליפסקר'],
];
const COLOURS = ['#7a2e2e', '#2e5d7a', '#4f7a2e', '#7a5a2e', '#5a2e7a', '#2e7a6b', '#8a3f12', '#3a3f8a'];

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, '_shared'), { recursive: true });
for (const f of readdirSync(join(real, '_shared'))) symlinkSync(join(real, '_shared', f), join(out, '_shared', f));
const reg = JSON.parse(readFileSync(join(real, 'sites.json'), 'utf8')) as Registry;
for (const s of reg.sites) if (existsSync(join(real, s.slug))) symlinkSync(join(real, s.slug), join(out, s.slug));
const model = reg.sites.find((s) => s.group === 'voices') as RegistryEntry;
for (let i = 0; i < extra; i++) {
  const [en, he] = NAMES[i % NAMES.length] as [string, string];
  const slug = `synthetic-${i + 1}`;
  const e: RegistryEntry = {
    ...model, slug, name: { en, he }, short_name: { en: en.length <= 22 ? en : en.replace(/^Reb |^Rabbi /, ''), he },
    tagline: { en: `${en}'s classes as he gave them: Tanya, maamarim and sichos`, he: `השיעורים של ${he}: תניא, מאמרים ושיחות` },
    recordings: 2000 - i * 90, hours: 1200 - i * 55, featured: null,
    card: { ...model.card, vars: { ...model.card.vars, '--wa-color-brand-fill-loud': COLOURS[i % COLOURS.length] as string } },
  };
  delete (e as { rotate?: unknown }).rotate;
  reg.sites.push(e);
  mkdirSync(join(out, slug), { recursive: true });
  writeFileSync(join(out, slug, 'index.html'), `<!doctype html><title>${slug}</title><h1>${slug}</h1>`);
}
writeFileSync(join(out, 'sites.json'), JSON.stringify(reg, null, 1));
cpSync(join(real, '_index'), join(out, '_index'), { recursive: true });
buildIndex({ out }).then((r) => {
  for (const w of r.warnings) if (!/synthetic/.test(w)) console.log(`  warning: ${w}`);
  console.log(`synthetic index: ${r.cards} cards in ${out}`);
});
