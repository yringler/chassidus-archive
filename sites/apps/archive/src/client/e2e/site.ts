/**
 * A small stand-in for the archive generator (A1), used only by the A3 browser tests: it
 * writes pages with the structure concept-static.md describes and the attributes the client
 * scripts read, from `dist/data/v1/` (`npm run build:data -- --fixture`), plus the client
 * build, U1's `<tlt-player>` bundle and a local test tone. Run by serve.ts.
 *
 * Audio sources point at the local tone, not at the fixture's play URLs, so the tests need no
 * network.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Luach, RecordingDetail, RecordingIndex, Speaker, Subject, DetailChunk } from '@tlt/data/types';
import { bundlePlayerFiles, fontFiles, langSnippetFromConfig, siteCss } from '@tlt/ui/node';
import { buildClient } from '../build';

export const SITES = resolve(import.meta.dirname, '../../../../..');
/** The data the site reads: `A3_DATA`, else `dist/data/v1/` (the real build or the fixture copy). */
export const DATA = process.env['A3_DATA'] ?? join(SITES, 'dist/data/v1');
/** Rows per list page, as the archive's lists (concept-static.md: 200 a page). */
const PAGE = 200;

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const read = <T>(p: string): T => JSON.parse(readFileSync(join(DATA, p), 'utf8')) as T;

/** 16-bit mono 8 kHz WAV of a quiet tone, `seconds` long. */
function tone(seconds: number): Buffer {
  const rate = 8000;
  const n = rate * seconds;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(800 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  return b;
}

export interface Site {
  root: string;
  /** CSP header value, with the language snippet's hash. */
  csp: string;
}

export async function makeSite(root: string): Promise<Site> {
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, 'assets'), { recursive: true });
  const client = await buildClient({ outdir: join(root, 'assets') });
  mkdirSync(join(root, 'assets/ui/css'), { recursive: true });
  const player = await bundlePlayerFiles();
  writeFileSync(join(root, 'assets/ui/player.js'), player.main);
  for (const c of player.chunks) writeFileSync(join(root, 'assets/ui', c.name), c.text);
  writeFileSync(join(root, 'assets/ui/css/archive.css'), await siteCss('archive', { fontBase: '../fonts' }));
  mkdirSync(join(root, 'assets/ui/fonts'));
  for (const f of fontFiles()) cpSync(f.from, join(root, 'assets/ui/fonts', f.file));
  cpSync(join(SITES, 'packages/ui/icons'), join(root, 'assets/ui/icons'), { recursive: true });
  mkdirSync(join(root, 'test'));
  writeFileSync(join(root, 'test/tone.wav'), tone(180));

  const { snippet, hash } = langSnippetFromConfig();
  const csp = `default-src 'self'; media-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' ${hash}`;

  const ix = read<RecordingIndex>('recordings/index.json');
  const rows = (read<DetailChunk>('recordings/detail/000.json').rows as RecordingDetail[]);
  const speakers = read<Speaker[]>('speakers.json');
  const subjects = read<Subject[]>('subjects.json');
  const luach = read<Luach>('calendar/luach.json');
  const sp = new Map(speakers.map((s) => [s.id, s]));
  const name = (id: number | null) => (id == null ? null : (sp.get(id)?.name_en ?? sp.get(id)?.name_he ?? null));

  const page = (path: string, title: string, main: string, crumbs: string, scripts: string[] = []) => {
    const html =
      `<!doctype html><html lang="en" dir="ltr"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · The Archive</title>` +
      `<script>${snippet}</script><link rel="stylesheet" href="/assets/ui/css/archive.css"><link rel="canonical" href="https://archive.example${path}">` +
      `<script type="module" src="${client.files['boot.js']}"></script>` +
      scripts.map((s) => `<script type="module" src="${s}"></script>`).join('') +
      `</head><body class="page-${esc(path.split('/')[1] || 'home')}">` +
      `<header><a href="/">The Archive</a> <nav aria-label="Sections"><a href="/list">All recordings</a> <a href="/speakers">Speakers</a> <a href="/search">Search</a></nav>` +
      `<form role="search" action="/search" data-search-box><input type="search" name="q" aria-label="Search"><button>Search</button></form>` +
      `<nav class="tlt-lang"><a class="ui-en" href="?lang=he">עברית</a> <a class="ui-he" href="?lang=en">English</a></nav></header>` +
      `<nav aria-label="Breadcrumb" id="crumbs" data-swap>${crumbs}</nav>` +
      `<main id="main">${main}</main>` +
      `<footer><a id="explore-link" data-swap href="https://explore.example${path}">Explore this</a></footer>` +
      `</body></html>`;
    const file = path === '/' ? 'index.html' : path.slice(1) + '.html';
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), html);
  };
  const row = (o: number) =>
    `<li class="rec" data-r="${esc(ix.id[o])}" data-sp="${ix.sp[o] ?? ''}" data-l="${ix.l[o] ?? ''}" data-d="${ix.d[o] ?? ''}">` +
    `<a href="/r/${esc(ix.id[o])}" dir="auto">${esc(ix.t[o])}</a>` +
    (ix.sp[o] != null ? ` · <a href="${esc(sp.get(ix.sp[o]!)?.path)}">${esc(name(ix.sp[o]!))}</a>` : '') +
    ` · <span>${ix.d[o] ?? ''}</span></li>`;

  // Recording pages: a player over the local tone, next/previous links.
  rows.forEach((r, o) => {
    const next = rows[o + 1];
    const prev = rows[o - 1];
    const track = {
      id: r.id,
      title: r.title,
      sources: [{ url: '/test/tone.wav', mime: 'audio/wav', src: 'r2' }],
      link: r.link,
      duration: 180,
      next: next ? { id: next.id, title: next.title, href: `/r/${next.id}` } : null,
      prev: prev ? { id: prev.id, title: prev.title, href: `/r/${prev.id}` } : null,
    };
    const s = sp.get(r.speaker_id ?? -1);
    page(
      `/r/${r.id}`,
      r.title,
      `<h1 dir="auto">${esc(r.title)}</h1>` +
        (s ? `<p><a href="${esc(s.path)}">${esc(name(s.id))}</a></p>` : '<p>Speaker not listed</p>') +
        `<tlt-player data-track="${esc(JSON.stringify(track))}"><audio controls preload="none" src="/test/tone.wav"></audio></tlt-player>` +
        `<p>${prev ? `<a id="prev" href="/r/${esc(prev.id)}">Previous</a> ` : ''}${next ? `<a id="next" href="/r/${esc(next.id)}">Next</a>` : ''}</p>` +
        `<p><a id="to-list" href="/list">All recordings</a> <a id="to-section" href="/list#rows">jump to rows</a></p>`,
      `<a href="/">Home</a> › <a href="/list">Recordings</a>`,
      ['/assets/ui/player.js'],
    );
  });

  // A list page over 50 rows, grouped by speaker, plus a sortable table of speakers.
  const bySp = new Map<number | null, number[]>();
  for (let o = 0; o < Math.min(rows.length, PAGE); o++) {
    const k = ix.sp[o] ?? null;
    const l = bySp.get(k) ?? [];
    if (l.length < PAGE) bySp.set(k, [...l, o]);
  }
  page(
    '/list',
    'All recordings',
    `<h1>All recordings</h1><div id="rows" data-filter>` +
      [...bySp]
        .map(([k, os]) => `<section data-group><h2>${esc(name(k) ?? 'Speaker not listed')}</h2><ol class="recs">${os.map(row).join('')}</ol></section>`)
        .join('') +
      `</div>`,
    `<a href="/">Home</a>`,
  );
  page(
    '/speakers',
    'Speakers',
    `<h1>Speakers</h1><table data-sort><thead><tr><th>Name</th><th>Recordings</th></tr></thead><tbody>` +
      speakers.map((s) => `<tr><td><a href="${esc(s.path)}">${esc(s.name_en ?? s.name_he)}</a></td><td data-v="${s.recordings}">${s.recordings}</td></tr>`).join('') +
      `</tbody></table>`,
    `<a href="/">Home</a>`,
  );
  for (const s of speakers)
    page(s.path, name(s.id) ?? String(s.id), `<h1>${esc(name(s.id))}</h1><ol class="recs">${(bySp.get(s.id) ?? []).map(row).join('')}</ol>`, `<a href="/">Home</a> › <a href="/speakers">Speakers</a>`);

  // Search page: the fallback is the browse links.
  page(
    '/search',
    'Search',
    `<h1>Search</h1><div data-search-page><form action="/search"><input type="search" name="q" aria-label="Search"><button>Search</button></form></div>` +
      `<nav data-search-fallback><a href="/list">All recordings</a> <a href="/speakers">Speakers</a></nav>`,
    `<a href="/">Home</a>`,
  );

  // Home: today block with the sid → [path, he, en] map for parsha and calendar subjects.
  const map: Record<string, [string, string | null, string | null]> = {};
  const want = new Set(luach.days.flatMap((d) => Object.values(d.learning).flatMap((r) => r?.sids ?? [])));
  for (const s of subjects)
    if (s.facet === 'parsha' || s.facet === 'calendar' || want.has(s.sid)) map[s.sid] = [s.path, s.label_he, s.label_en];
  page(
    '/',
    'Home',
    `<h1>The Archive</h1><section id="today" data-today><h2>Today</h2><div data-today-body><a href="/calendar">Calendar</a> <a href="/parsha">Parsha</a></div></section>` +
      `<script type="application/json" id="today-sids">${JSON.stringify(map).replace(/</g, '\\u003c')}</script>` +
      `<ul><li><a id="first" href="/r/${esc(rows[0]!.id)}">${esc(rows[0]!.title)}</a></li><li><a href="/list">All recordings</a></li></ul>`,
    '',
  );
  page('/404', 'Not found', '<h1>Not found</h1>', '');
  return { root, csp };
}
