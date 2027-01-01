/**
 * `npm run build:data [-- --fixture | --out <dir> --luach-from YYYY-MM-DD --audio hm=link,otzer=link]`
 * and `npm run verify [-- --dir <dir>]`.
 *
 * The class notes are read from `../annotations/data/public/`, which `annotations/scripts/public.py` writes from the private
 * repository; it is not in git, and without it the sites are built with no notes. `--annotations DIR` reads another folder
 * (a preview made with `--preview`: never deploy or commit what is built from it), and `none` leaves them out.
 * They are written to `--notes-out`, by default `dist/notes/v1/`.
 *
 * `--audio` overrides policy modes for one run (the link-mode acceptance check) without
 * editing config/audio-policy.json. The luach starts on the first day of the month it was a day
 * ago in UTC unless `--luach-from` is given, so builds within such a month are byte-identical.
 */
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from './build';
import type { AudioMode, AudioSource } from './types';
import { verify } from './verify';

const here = dirname(fileURLToPath(import.meta.url));
const sitesRoot = resolve(here, '../../..');
const fixture = resolve(here, '../fixtures/v1');
const defaultOut = resolve(sitesRoot, 'dist/data/v1');

const [command, ...args] = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

if (command === 'build' && args.includes('--fixture')) {
  if (existsSync(defaultOut)) rmSync(defaultOut, { recursive: true });
  cpSync(fixture, defaultOut, { recursive: true });
  console.log(`fixture copied to ${defaultOut}`);
} else if (command === 'build') {
  // In America it is still the last month's last day for hours after the month begins in UTC.
  const now = new Date(Date.now() - 86_400_000);
  const luachFrom = opt('--luach-from') ?? `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  if (!/^\d{4}-\d\d-\d\d$/.test(luachFrom)) throw new Error('--luach-from must be YYYY-MM-DD');
  const modeOverride: Partial<Record<AudioSource, AudioMode>> = {};
  for (const kv of (opt('--audio') ?? '').split(',').filter(Boolean)) {
    const [s, m] = kv.split('=');
    if (!['r2', 'hm', 'otzer', 'zichronos'].includes(s ?? '') || !['play', 'link', 'hide'].includes(m ?? '')) throw new Error(`bad --audio ${kv}`);
    modeOverride[s as AudioSource] = m as AudioMode;
  }
  const out = resolve(opt('--out') ?? defaultOut);
  const t0 = Date.now();
  const annotations = opt('--annotations');
  const notesOut = resolve(opt('--notes-out') ?? (opt('--out') ? join(out, '../../notes/v1') : resolve(sitesRoot, 'dist/notes/v1')));
  const { manifest, warnings } = build({ sitesRoot, out, luachFrom, modeOverride, notesOut, ...(annotations ? { annotations: resolve(annotations) } : {}) });
  for (const w of warnings.slice(0, 20)) console.warn(`warning: ${w}`);
  if (warnings.length > 20) console.warn(`… ${warnings.length - 20} more warnings`);
  console.log(`built ${manifest.files.length + 1} files into ${out} in ${((Date.now() - t0) / 1000).toFixed(1)} s, build ${manifest.build}`);
} else if (command === 'verify') {
  const dir = resolve(opt('--dir') ?? defaultOut);
  const { problems, overBudget, report } = verify(sitesRoot, dir, args.includes('--strict'));
  for (const l of report) console.log(l);
  for (const b of overBudget) console.warn(`OVER BUDGET ${b} (fails with --strict)`);
  if (problems.length) {
    for (const p of problems) console.error(`FAIL ${p}`);
    process.exit(1);
  }
  console.log(`verify: ${dir} passes`);
} else {
  console.error('usage: cli.ts build [--fixture | --out DIR --luach-from YYYY-MM-DD --audio src=mode,…] | verify [--dir DIR] [--strict]');
  process.exit(2);
}
