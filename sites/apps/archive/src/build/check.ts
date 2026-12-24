/**
 * A1's acceptance checks over a built `dist/archive/` (docs/build-plan.md, A1):
 *
 *   tsx src/build/check.ts [--data <v1 dir>] [--out <archive dir>]
 *
 * - one page per recording and per class (units.json);
 * - a recording page without JavaScript carries title, speaker, facets, parts and, for an R2
 *   recording, a native `<audio controls>` with the R2 URL;
 * - a recording with no speaker and no facets has no empty block;
 * - every non-canonical recording has `rel="canonical"` to its canonical page;
 * - the language scopes (`/languages/<code>/**`): internal links resolve, a count equals the count of
 *   the page it opens, every row listed is in the language, and nothing in the page's body leaves it
 *   (but for the scope line, the breadcrumbs and the shared recording, class, series and source pages);
 *   the language links of speaker and subject pages open pages with the count they show.
 * The sampled HTML validation is `build.ts --validate <n>`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listOnce } from '@tlt/data-client';
import type { Ordinal } from '@tlt/data/types';
import { catalog, UNLISTED } from '../pages/a2/list';
import { SCOPED_LANGS } from '../pages/a2/langs';
import { rowSubjects, scopePlan } from '../pages/a2/scope';
import { readBuilt } from './folders';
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

// Language scopes.
{
  const read = new Map<string, string | null>();
  /** A built page by path, or null when there is none. */
  const html = (p: string): string | null => {
    let h = read.get(p);
    if (h === undefined) {
      const f = join(out, p === '/' ? 'index.html' : `${p.slice(1)}.html`);
      read.set(p, (h = existsSync(f) ? readFileSync(f, 'utf8') : null));
    }
    return h;
  };
  const stub = (h: string) => h.includes('http-equiv="refresh"');
  const walk = (dir: string): string[] =>
    existsSync(join(out, dir))
      ? readdirSync(join(out, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`/${dir}/${e.name.replace(/\.html$/, '')}`]))
      : [];

  // The rows of every page in all languages that a scope may link: whether it is all in one language.
  const rowsAt = new Map<string, readonly Ordinal[]>();
  const bySubject = new Map<number, Ordinal[]>();
  for (let o = 0; o < model.index.n; o++)
    for (const i of rowSubjects(model, o)) {
      let l = bySubject.get(i);
      if (!l) bySubject.set(i, (l = []));
      l.push(o);
    }
  for (const s of model.subjects) rowsAt.set(s.path, listOnce(model.index, bySubject.get(s.i) ?? []));
  for (const s of model.speakers) if (s.recordings > 0) rowsAt.set(s.path, catalog(model, s.id).rows);
  rowsAt.set(UNLISTED, catalog(model, null).rows);
  for (const sc of scopePlan(model).scopes.values()) rowsAt.set(sc.path, sc.rows);

  const problems = new Map<string, string[]>();
  const fail = (kind: string, where: string) => {
    let l = problems.get(kind);
    if (!l) problems.set(kind, (l = []));
    l.push(where);
  };
  // Recording, class, series and source pages are shared by every language: a teacher folder's series
  // live under `/teachers/`, so series and classes are known by their paths.
  const items = new Set([...model.series.map((s) => s.path), ...model.units.map((u) => u.path)]);
  const shared = (href: string) => /^\/(r|c|series|sources)\//.test(href) || items.has(href);
  let counts = 0;
  /** `<a href="/x">…</a> <span class="count">n</span>`: the page at `/x` says it has n recordings. */
  const checkCounts = (from: string, h: string, only: (href: string) => boolean) => {
    for (const m of h.matchAll(/<a\s[^>]*href="(\/[^"#]*)"[^>]*>(?:(?!<\/a>)[\s\S])*?<\/a>\s*<span class="count">([\d,]+)<\/span>/g)) {
      const href = m[1]!;
      if (!only(href) || shared(href)) continue;
      counts++;
      const to = html(href);
      const n = to && !stub(to) ? readBuilt(to).n : null;
      if (n !== Number(m[2]!.replace(/,/g, ''))) fail('counts', `${from} -> ${href}: says ${m[2]}, the page ${to ? `says ${n}` : 'is missing'}`);
    }
  };

  let scoped = 0;
  for (const l of SCOPED_LANGS) {
    for (const path of [`/languages/${l}`, ...walk(`languages/${l}`)]) {
      const h = html(path);
      if (h === null) {
        fail('missing', path);
        continue;
      }
      if (stub(h)) continue;
      scoped++;
      for (const m of h.matchAll(/\shref="(\/(?!\/)[^"#?]*)[^"]*"/g)) {
        const href = m[1]!;
        if (/^\/(r|c|series|sources|assets)\//.test(href)) continue;
        if (html(href) === null) fail('dead links', `${path} -> ${href}`);
      }
      checkCounts(path, h, () => true);
      for (const m of h.matchAll(/<li class="rec"[^>]*>/g)) if (!m[0].includes(` data-l="${l}"`)) fail('rows of another language', `${path}: ${m[0]}`);
      const body = (/<main[^>]*>([\s\S]*)<\/main>/.exec(h)?.[1] ?? '').replace(/<p class="lang-scope">[\s\S]*?<\/p>/, '');
      for (const m of body.matchAll(/<a\s[^>]*href="(\/[^"#?]*)/g)) {
        const href = m[1]!;
        if (shared(href) || href === `/languages/${l}` || href.startsWith(`/languages/${l}/`)) continue;
        const rows = rowsAt.get(href);
        if (!rows?.length || rows.some((o) => model.index.l[o] !== l)) fail('links out of the language', `${path} -> ${href}`);
      }
    }
  }
  // The language links of the pages in all languages.
  let ways = 0;
  for (const path of rowsAt.keys()) {
    const h = html(path);
    if (h === null || stub(h)) continue;
    ways++;
    checkCounts(path, h, (href) => href.startsWith('/languages/'));
  }
  for (const [kind, l] of problems) fails.push(`language scopes, ${l.length} ${kind}:\n  ${l.slice(0, 8).join('\n  ')}`);
  console.log(`language scopes: ${scoped} pages and ${ways} pages in all languages checked, ${counts} counts`);
}

if (fails.length) {
  console.error('FAIL\n' + fails.join('\n'));
  process.exit(1);
}
console.log('archive check: all passed');
