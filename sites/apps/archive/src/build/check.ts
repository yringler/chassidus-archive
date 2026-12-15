/**
 * A1's acceptance checks over a built `dist/archive/` (docs/build-plan.md, A1):
 *
 *   tsx src/build/check.ts [--data <v1 dir>] [--out <archive dir>]
 *
 * - one page per recording and per class (units.json);
 * - a recording page without JavaScript carries title, speaker, facets, parts and, for an R2
 *   recording, a native `<audio controls>` with the R2 URL;
 * - a recording with no speaker and no facets has no empty block;
 * - every non-canonical recording has `rel="canonical"` to its canonical page.
 * The sampled HTML validation is `build.ts --validate <n>`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModel } from './model';

const SITES = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(k);
  return i > 0 && process.argv[i + 1] ? resolve(process.argv[i + 1]!) : d;
};
const data = arg('--data', join(SITES, 'dist/data/v1'));
const out = arg('--out', join(SITES, 'dist/archive'));
const registry = arg('--registry', join(SITES, 'dist/mini/sites.json'));
const model = loadModel(data, join(SITES, 'config'), registry);
const fails: string[] = [];
const ok = (cond: boolean, msg: string) => {
  if (!cond) fails.push(msg);
};
const page = (p: string) => readFileSync(join(out, `${p.slice(1)}.html`), 'utf8');

let missing = 0;
for (const r of model.rows) if (!existsSync(join(out, `r/${r.id}.html`))) missing++;
ok(missing === 0, `${missing} recording pages missing`);
let missingC = 0;
for (const u of model.units) if (!existsSync(join(out, `${u.path.slice(1)}.html`))) missingC++;
ok(missingC === 0, `${missingC} class pages missing`);
console.log(`recording pages ${model.rows.length - missing}/${model.manifest.counts.recordings}, class pages ${model.units.length - missingC}/${model.units.length}`);

// An R2 recording with speaker, facets and a class or series.
const r2 =
  model.rows.find((r) => r.play?.src === 'r2' && r.speaker_id !== null && r.f.length && (r.units.length || r.series_id)) ??
  model.rows.find((r) => r.play?.src === 'r2');
if (r2) {
  const h = page(`/r/${r2.id}`);
  ok(/<h1[^>]*>.+<\/h1>/.test(h), `/r/${r2.id}: no title`);
  ok(h.includes(`href="${model.speaker(r2.speaker_id)?.path}"`), `/r/${r2.id}: no speaker link`);
  ok(h.includes('class="facets"'), `/r/${r2.id}: no facets`);
  ok(!r2.units.length || h.includes('class="recs parts"'), `/r/${r2.id}: no parts`);
  ok(h.includes(`<audio controls preload="none" src="${r2.play!.url.replace(/&/g, '&amp;')}">`), `/r/${r2.id}: no native <audio> with the R2 URL`);
  console.log(`R2 recording /r/${r2.id}: checked`);
} else fails.push('no R2 recording in the data');

// No speaker, no facets.
const bare = model.rows.find((r) => r.speaker_id === null && r.f.length === 0);
if (bare) {
  const h = page(`/r/${bare.id}`);
  const empty = [
    /<section[^>]*>\s*<\/section>/,
    /<(ul|ol|dl)[^>]*>\s*<\/\1>/,
    /<p[^>]*>\s*<\/p>/,
    /<dd>\s*<\/dd>/,
    /<h2[^>]*>\s*<\/h2>/,
  ].filter((re) => re.test(h));
  ok(!empty.length, `/r/${bare.id}: empty blocks ${empty.join(' ')}`);
  ok(!h.includes('class="facets"'), `/r/${bare.id}: facets block without facets`);
  ok(h.includes('Speaker not listed'), `/r/${bare.id}: no "Speaker not listed"`);
  console.log(`no speaker, no facets /r/${bare.id}: checked`);
} else console.log('no recording with neither speaker nor facets in the data');

// Canonical links.
let bad = 0;
let n = 0;
for (const r of model.rows) {
  if (!r.cluster || r.canonical) continue;
  n++;
  const h = page(`/r/${r.id}`);
  const m = /<link rel="canonical" href="([^"]+)">/.exec(h);
  if (!m || m[1] !== `https://${model.site.sites.archive.host}/r/${r.cluster.canonical}`) bad++;
}
ok(bad === 0, `${bad} of ${n} non-canonical recordings lack rel=canonical to their canonical page`);
console.log(`non-canonical recordings with rel=canonical: ${n - bad}/${n}`);

// Every collection page dedicated to a speaker (registry `speaker_pages`) is linked from his archive page.
if (existsSync(registry)) {
  let links = 0;
  let lacking = 0;
  for (const sp of model.speakers) {
    const want = model.miniPages(sp.id);
    if (!want.length) continue;
    const file = join(out, `${sp.path.slice(1)}.html`);
    const h = existsSync(file) ? readFileSync(file, 'utf8') : '';
    for (const p of want) {
      links++;
      if (!h.includes(`href="https://${model.site.sites.mini.host}${p.path}"`)) {
        lacking++;
        if (lacking <= 5) fails.push(`${sp.path}: no link to the collection page ${p.path}`);
      }
    }
  }
  ok(lacking === 0, `${lacking} of ${links} collection speaker pages not linked from their archive speaker page`);
  console.log(`collection speaker pages linked from the archive: ${links - lacking}/${links}`);
} else console.log(`no collection registry at ${registry}: collection links not checked`);

if (fails.length) {
  console.error('FAIL\n' + fails.join('\n'));
  process.exit(1);
}
console.log('archive check: all passed');
