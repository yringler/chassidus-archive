/**
 * Module stories under /_dev/: the story site (build/dev/story-site.json) is built twice on
 * the fixture (packages/data/fixtures/v1, whatever --data is), once as is (/_dev/site/) and once "bare" (/_dev/bare/: no speaker, no
 * play, no English labels, no durations or languages). /_dev/<module>/ shows the module's page
 * in four frames (en/he × light/dark) plus the bare variant.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecordingDetail } from '@tlt/data/types';
import { MODULES, validateSite } from './config';
import type { Model } from './data';
import { fontRegistry } from './fonts';
import { generateSite, write, type GenOpts } from './generate';

const DEV = join(import.meta.dirname, 'dev');

export function bareModel(m: Model): Model {
  const rows: RecordingDetail[] = m.rows.map((r) => ({ ...r, speaker_id: null, play: null, alts: [], duration_s: null, l: null, lang: null, download: false }));
  return {
    ...m,
    rows,
    byId: new Map(rows.map((r) => [r.id, r])),
    subjects: m.subjects.map((s) => ({ ...s, label_en: null })),
    bySid: new Map(m.subjects.map((s) => [s.sid, { ...s, label_en: null }])),
    speakers: new Map([...m.speakers].map(([k, s]) => [k, { ...s, name_en: null }])),
  };
}

/** Elements left empty in the HTML (excluding the client-filled slots). */
export function emptyBlocks(html: string): string[] {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? '';
  const cleaned = main.replace(/<section class="ms-continue"[\s\S]*?<\/section>/g, '');
  const out: string[] = [];
  for (const m of cleaned.matchAll(/<(ul|ol|section|div|p|h[1-6]|li|span|details|dd|td|nav|article)(\s[^>]*)?>\s*<\/\1>/g)) if (!/aria-hidden="true"|data-ms-next|data-ms-io-msg/.test(m[2] ?? '')) out.push(m[0].slice(0, 120));
  return out;
}

export function buildStories(base: Omit<GenOpts, 'base' | 'siteOut'>): { pages: number; empty: string[]; fonts: Map<string, string> } {
  const ids = new Set(Object.keys(fontRegistry()));
  const site = validateSite(JSON.parse(readFileSync(join(DEV, 'story-site.json'), 'utf8')), ids, 'build/dev/story-site.json');
  const full = generateSite(site, DEV, { ...base, base: '/_dev/site', siteOut: join(base.out, '_dev/site') });
  const bare = generateSite(site, DEV, { ...base, model: bareModel(base.model), base: '/_dev/bare', siteOut: join(base.out, '_dev/bare') });
  const empty: string[] = [];
  for (const f of bare.files) for (const e of emptyBlocks(readFileSync(f, 'utf8'))) empty.push(`${f.slice(base.out.length)}: ${e}`);
  const rel = (f: string, prefix: string) => f.slice(join(base.out, prefix).length).replace(/index\.html$/, '');
  const firstOf = (files: string[], prefix: string, module: string): string | null => {
    for (const f of files) {
      const h = readFileSync(f, 'utf8');
      if (h.includes(`data-module="${module}"`)) return rel(f, prefix);
    }
    return null;
  };
  const prefer: Record<string, string> = { section: '/likkutei-amarim/27/', course: '/teachers/8/', today: '/d/03-19/', timeline: '/years/', queue: '/albums/', piece: '/maamarim/' };
  const cards: string[] = [];
  for (const m of MODULES) {
    const p = prefer[m] ?? firstOf(full.files, '_dev/site', m);
    if (!p) continue;
    const pb = (prefer[m] && existsSync(join(base.out, '_dev/bare', prefer[m] as string, 'index.html')) ? prefer[m] : null) ?? firstOf(bare.files, '_dev/bare', m) ?? p;
    const frames = [['en', 'light'], ['he', 'light'], ['en', 'dark'], ['he', 'dark']]
      .map(([l, s]) => `<figure><figcaption>${l} · ${s}</figcaption><iframe loading="lazy" title="${m} ${l} ${s}" src="/_dev/site${p}?lang=${l}&amp;scheme=${s}"></iframe></figure>`)
      .join('');
    const bareFrame = `<figure><figcaption>bare (every optional field missing) · he</figcaption><iframe loading="lazy" title="${m} bare" src="/_dev/bare${pb}?lang=he&amp;scheme=light"></iframe></figure>`;
    write(join(base.out, '_dev', m, 'index.html'), storyPage(`${m}`, `<p><a href="/_dev/">← all modules</a> · page <code>${p}</code></p><div class="ms-story">${frames}${bareFrame}</div>`));
    cards.push(`<li><a href="/_dev/${m}/">${m}</a> <code>${p}</code></li>`);
  }
  write(join(base.out, '_dev', 'index.html'), storyPage('Module stories', `<ul>${cards.join('')}</ul><p><a href="/_dev/site/">The story site</a> · <a href="/_dev/bare/">bare</a></p>`));
  return { pages: full.pages + bare.pages + MODULES.length + 1, empty, fonts: full.fontFiles };
}

function storyPage(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title} · module stories</title><style>body{font-family:system-ui,sans-serif;margin:1rem}.ms-story{display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(34rem,1fr))}figure{margin:0}iframe{width:100%;height:44rem;border:1px solid #ccc}</style></head><body><h1>${title}</h1>${body}</body></html>`;
}
