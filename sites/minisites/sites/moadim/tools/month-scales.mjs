// @ts-check
/**
 * Writes moadim's thirteen month brand scales into theme.css, between the
 * `month-scales:start` / `month-scales:end` markers.
 *
 * The keys are the `--ms-month-MM` tokens at the top of theme.css (moadim.md). Each is expanded
 * with the framework's build/brand-scale.mjs (which rejects a key that cannot carry text at
 * 4.5:1) and scoped to the pages whose outer wrapper carries `data-ms-month="MM"`, or to the home
 * page (`data-ms-local`) when the visitor's month (`<html data-month>`, site.json local_date) is MM:
 *   :root:has(main [data-ms-month="MM"])       the tints and the scheme-independent tokens
 *   .wa-light:has(…) / .wa-dark:has(…)         the light and dark quiet/normal text tokens
 * Tokens that only point at a tint (fill-quiet → var(--wa-color-brand-95) …) are the same for
 * every key, so the site-wide scale from site.json `brand_key` already has them.
 *
 * Run from sites/minisites/: `node sites/moadim/tools/month-scales.mjs`
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brandScale } from '../../../build/brand-scale.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'theme.css');
const css = readFileSync(file, 'utf8');
const keys = [...css.matchAll(/--ms-month-(\d\d):\s*(#[0-9a-fA-F]{6})/g)].map((m) => /** @type {[string, string]} */ ([m[1], m[2]]));
if (keys.length !== 13) throw new Error(`theme.css: expected 13 --ms-month-MM keys, found ${keys.length}`);

// A page about month MM carries data-ms-month="MM"; the home page (data-ms-local) takes the
// visitor's own month from <html data-month> (site.json local_date).
const sel = (/** @type {string} */ pre, /** @type {string} */ mm) => `${pre}:has(main [data-ms-month="${mm}"]),${pre}[data-month="${mm}"]:has(main [data-ms-local])`;
const out = [];
for (const [mm, key] of keys) {
  const s = brandScale(key);
  const both = Object.entries(s.tints).map(([n, v]) => `--wa-color-brand-${n}:${v}`);
  for (const [k, v] of Object.entries(s.tokens.both)) both.push(`${k}:${v}`);
  both.push(`--ms-month-current:var(--ms-month-${mm})`, `--ms-month-on:${s.tokens.both['--wa-color-brand-on-loud']}`);
  const light = ['--wa-color-brand-on-quiet', '--wa-color-brand-on-normal'].map((k) => `${k}:${/** @type {Record<string,string>} */ (s.tokens.light)[k]}`);
  const dark = ['--wa-color-brand-on-quiet', '--wa-color-brand-on-normal'].map((k) => `${k}:${/** @type {Record<string,string>} */ (s.tokens.dark)[k]}`);
  out.push(`${sel(':root', mm)}{${both.join(';')}}`);
  out.push(`${sel('.wa-light', mm)}{${light.join(';')}}`);
  out.push(`${sel('.wa-dark', mm)}{${dark.join(';')}}`);
  console.log(`${mm} ${key}: ${s.pairs.map((p) => `${p.name} ${p.ratio}`).join('; ')}`);
}
// The wheel's month labels sit on the month colour: the on-loud colour of each key.
const on = keys.map(([mm, key]) => `--ms-month-on-${mm}:${brandScale(key).tokens.both['--wa-color-brand-on-loud'].replace(/^var\(--wa-color-brand-(\d\d)\)$/, (_m, t) => brandScale(key).tints[t] ?? '#000')}`);
out.push(`:where(:root){${on.join(';')}}`);
// The home page's month list marks the visitor's month.
out.push(`${keys.map(([mm]) => `[data-month="${mm}"] .mo-months a[data-m="${mm}"]`).join(',')}{border-color:var(--mc);box-shadow:inset 0 0 0 1px var(--mc);font-weight:600}`);
const block = `/* month-scales:start */\n${out.join('\n')}\n/* month-scales:end */`;
const next = css.replace(/\/\* month-scales:start \*\/[\s\S]*?\/\* month-scales:end \*\//, block);
if (next === css && !css.includes('month-scales:start')) throw new Error('theme.css: markers not found');
writeFileSync(file, next);
console.log(`theme.css: ${out.length} rules written`);
