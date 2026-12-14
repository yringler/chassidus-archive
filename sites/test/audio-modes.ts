/**
 * A full build under each audio-policy mode (I1, MF3): `play` (the committed policy), then
 * `link` and `hide` for the hotlinked sources (hm, otzer, and from pipeline d1-11 zichronos; r2 stays `play`), each through
 * data → verify → archive → explore → mini → home, then the cross-site link check. After each
 * build it scans what ships:
 *
 * - `link`: no HM, otzer or zichronos audio URL anywhere in `dist/` (HTML, JS, JSON), every source page
 *   link still there, the 868 R2 recordings still playable;
 * - `hide`: no HM, otzer or zichronos audio URL and no source link of theirs either;
 * - `play`: both present.
 *
 *   npx tsx test/audio-modes.ts            (takes about 3 minutes; ends with a `play` build)
 *
 * `config/audio-policy.json` is never edited: the modes go through `build:data -- --audio`.
 */
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
// Audio files only: otzer's wp-content also holds the source-text PDFs, which every mode keeps.
// zichronos (anchor.fm feed URLs end in an encoded cloudfront URL, so they are matched by path, not extension).
const AUDIO = /https:\/\/(media\.heichalapp\.com|us-east-1\.linodeobjects\.com|otzerhachassidus\.com\/wp-content)\/[^"'\s<>]*\.(mp3|m4a|wav|ogg|aac)\b|https:\/\/(anchor\.fm\/s\/|audio\.zichronos\.app\/|traffic\.megaphone\.fm\/)/i;
const LINKS = /https:\/\/(chassidus-content\.com\/(yi|en)\/player|otzerhachassidus\.com\/play|zichronos\.app\/\d)/;
const R2 = /https:\/\/chassidus\.torahlearningtools\.com\//;
const failures: string[] = [];

function scan(dir: string, hits: Record<string, number>): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) scan(p, hits);
    else if (/\.(html|js|json|xml)$/.test(e.name) && statSync(p).size < 50e6) {
      const t = readFileSync(p, 'utf8');
      if (AUDIO.test(t)) hits['audio'] = (hits['audio'] ?? 0) + 1;
      if (LINKS.test(t)) hits['links'] = (hits['links'] ?? 0) + 1;
      if (R2.test(t)) hits['r2'] = (hits['r2'] ?? 0) + 1;
    }
  }
}

const run = (cmd: string) => execSync(cmd, { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] }).toString();
const results: Record<string, unknown> = {};
for (const mode of ['link', 'hide', 'play'] as const) {
  const t0 = Date.now();
  run(`npm run build:data -- ${mode === 'play' ? '' : `--audio hm=${mode},otzer=${mode},zichronos=${mode}`}`);
  const v = run('npm run verify');
  const playable = /playable (\d+)/.exec(v)?.[1];
  for (const s of ['archive', 'explore', 'mini', 'home']) run(`npm run build:${s}`);
  const links = run('npm run check:links').trim().split('\n').pop();
  const per: Record<string, Record<string, number>> = {};
  for (const s of ['archive', 'explore', 'mini', 'home']) scan(join(DIST, s), (per[s] = {}));
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  results[mode] = { playable: Number(playable), files_with: per, links, secs };
  console.log(`${mode}: playable ${playable}; files with HM/otzer audio URLs ${JSON.stringify(Object.fromEntries(Object.entries(per).map(([k, x]) => [k, x['audio'] ?? 0])))}, with source links ${JSON.stringify(Object.fromEntries(Object.entries(per).map(([k, x]) => [k, x['links'] ?? 0])))}; ${links}; ${secs} s`);
  const total = (k: string) => Object.values(per).reduce((a, x) => a + (x[k] ?? 0), 0);
  if (!/0 broken/.test(links ?? '')) failures.push(`${mode}: cross-site links broken`);
  if (mode !== 'play' && total('audio') > 0) failures.push(`${mode}: ${total('audio')} files carry an HM or otzer audio URL`);
  if (mode === 'link' && total('links') === 0) failures.push('link: no source links left');
  if (mode === 'hide' && total('links') > 0) failures.push(`hide: ${total('links')} files still carry an HM or otzer source link`);
  if (mode === 'play' && total('audio') === 0) failures.push('play: no audio URLs');
  // In link/hide mode only R2 files play: the 868 teacher files and the HM rows of a tier-A
  // cluster that borrow a teacher file's R2 copy (gurari crosswalk).
  const audio = JSON.parse(readFileSync(join(DIST, 'data/v1/recordings/audio.json'), 'utf8')) as { play_bases: string[]; pb: (number | null)[] };
  const offR2 = audio.pb.filter((b) => b !== null && !R2.test(audio.play_bases[b] ?? '')).length;
  (results[mode] as Record<string, unknown>)['play_not_r2'] = offR2;
  if (mode !== 'play' && offR2 > 0) failures.push(`${mode}: ${offR2} rows play from a host other than R2`);
  if (Number(playable) < 868) failures.push(`${mode}: playable ${playable}, fewer than the 868 R2 recordings`);
  if (total('r2') === 0) failures.push(`${mode}: no R2 audio URL left`);
}
writeFileSync(join(ROOT, 'test/audio-modes.report.json'), JSON.stringify({ results, failures }, null, 1) + '\n');
console.log(failures.length ? `FAIL\n${failures.join('\n')}` : 'audio modes: all pass');
process.exit(failures.length ? 1 : 0);
