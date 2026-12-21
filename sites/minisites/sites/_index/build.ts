/**
 * The collection's root index (package MF2): `/` and `/404.html`, the index's CSS and script
 * under `/_index/`, the Today strip's month files under `/_index/today/`, and the final
 * `/sites.json` (the framework's registry, checked, plus the calendar slot's rule).
 *
 * Run from `sites/` after `npm run build:mini` (any subset of sites):
 *   npx tsx minisites/sites/_index/build.ts [--out dist/mini] [--data dist/data/v1]
 * or call `buildIndex()` from the collection build (minisites/REQUESTS.md, MF2).
 *
 * A card appears for every registry entry whose site has been built (`<out>/<slug>/index.html`),
 * so a site joins the index the first time its folder builds; nothing here names the sites
 * except the order inside a group.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { HDate, HebrewCalendar, flags } from '@hebcal/core';
import { build as esbuild } from 'esbuild';
import type { LuachEvent, Registry, RegistryEntry } from '@tlt/data/types';
import { STATS_SNIPPET, langSnippetFromConfig } from '@tlt/ui/node';
import { brandScale } from '../../build/brand-scale.mjs';
import { copyFonts, fontFaces, fontRegistry } from '../../build/fonts';
import { SCHEME_SCRIPT } from '../../build/layout';
import { CONFIG_DIR, DEFAULT_DATA, DEFAULT_OUT, SITES_DIR, SITES_ROOT } from '../../build/paths';
import { tokensOf } from '../../build/theme';
import { dayEvents } from '../_lib/events';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAX_TAGLINE = 90;
const MAX_SHORT = 22;

type Bi = { en: string; he: string };
/** A group of the index: `order` lists slugs to put first; `sort: "hours"` orders the whole group by `hours`, most first. */
interface GroupCfg { key: string; name: Bi; blurb: Bi; order?: string[]; sort?: 'hours' }
interface IndexConfig {
  /** `collections` has `{n}`, the number of built sites. */
  title: Bi; kicker: Bi; collections: Bi; headline: Bi; lede: Bi; directory: Bi;
  groups: GroupCfg[];
  today: { yomi: string; parsha: string; occasion: string; on_this_day: string };
  rotate: { window_days: number; hebcal: { name: string; en: string; he: string }[]; chassidic: { month: string; day: number; en: string; he: string }[] };
}
interface LuachDay { d: string; cal: string; hd: Bi; parsha: string[]; named: string[] }
interface SubjectRow { sid: string; label_he: string | null; label_en: string | null }
interface TodayFile { from: string; to: string; p: string[] }
interface SiteCfg { slug: string; brand_key: string; fonts: string[]; wa: { scheme: 'light' | 'dark' } }

/** One day of the Today strip (`/_index/today/<YYYY-MM>.json` `days[d - 1]`). */
export interface IndexDay {
  /** Hebrew date [he, en]. */
  h: [string, string];
  /** Day and month without the year [he, en] (the luach's `dm`). */
  dm: [string, string];
  /** the day's named days [he, en] (LuachDay.events, named as in ../_lib/events) */
  e: [string, string][];
  /** today's learning (yomi) */
  y: string | null;
  /** the week's parsha page and its name [he, en] */
  p: string | null; pl: [string, string] | null;
  /** the coming occasion's page, name [he, en] and days until it (0: today or under way) */
  o: string | null; ol: [string, string] | null; on: number;
  /** on this day (kol-rabbeinu) */
  k: string | null;
  /** 1: the calendar slot shows the before_yom_tov site */
  r: 0 | 1;
}

export interface RotateRule {
  window_days: number;
  source: string;
  /** Yom tov runs in the luach's range: first and last civil day, names. */
  yom_tov: { from: string; to: string; en: string; he: string }[];
}

export interface IndexResult { cards: number; groups: Record<string, string[]>; files: string[]; warnings: string[] }

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hash = (s: string | Buffer): string => createHash('sha256').update(s).digest('hex').slice(0, 10);
const readJson = <T>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
function put(f: string, data: string | Buffer, files: string[]): void {
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, data);
  files.push(f);
}
const addDays = (d: string, n: number): string => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const iso = (dt: Date): string => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Registry checks
// ---------------------------------------------------------------------------

/** The build-time checks of the registry (MF2 acceptance; the landing page repeats them). Throws on errors, returns warnings. */
export function checkRegistry(reg: Registry, groups: string[]): string[] {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  const ranks = new Map<number, string>();
  for (const s of reg.sites) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s.slug)) errors.push(`bad slug ${JSON.stringify(s.slug)}`);
    if (seen.has(s.slug)) errors.push(`duplicate slug ${s.slug}`);
    seen.add(s.slug);
    for (const k of ['name', 'short_name', 'tagline'] as const) {
      for (const l of ['en', 'he'] as const) {
        const v = s[k]?.[l];
        if (typeof v !== 'string' || !v.trim()) errors.push(`${s.slug}: ${k}.${l} is missing`);
      }
    }
    for (const l of ['en', 'he'] as const) {
      const n = [...(s.tagline?.[l] ?? '')].length;
      if (n > MAX_TAGLINE) errors.push(`${s.slug}: tagline.${l} is ${n} characters (at most ${MAX_TAGLINE})`);
      // The framework fills short_name from name when site.json sets none, so a long one only warns.
      const k = [...(s.short_name?.[l] ?? '')].length;
      if (k > MAX_SHORT) warnings.push(`${s.slug}: short_name.${l} is ${k} characters; set a short_name of at most ${MAX_SHORT} in its site.json for the directory`);
    }
    if (!groups.includes(s.group)) errors.push(`${s.slug}: group ${JSON.stringify(s.group)} is not one of the index's groups (${groups.join(', ')})`);
    if (!Number.isInteger(s.recordings) || s.recordings < 0 || !Number.isFinite(s.hours)) errors.push(`${s.slug}: recordings/hours are not counts`);
    if (s.featured !== null) {
      if (!(Number.isInteger(s.featured) && s.featured >= 1)) errors.push(`${s.slug}: featured must be a rank from 1 or null`);
      else if (ranks.has(s.featured)) errors.push(`${s.slug}: featured rank ${s.featured} is also ${ranks.get(s.featured)}'s`);
      else ranks.set(s.featured, s.slug);
    }
  }
  for (const when of ['before_yom_tov', 'otherwise'] as const) {
    if (reg.sites.filter((s) => s.rotate?.when === when).length > 1) errors.push(`more than one rotate entry for ${when}`);
  }
  if (errors.length) throw new Error(`_index: the registry fails its checks:\n  ${errors.join('\n  ')}`);
  return warnings;
}

/** Sites in a group, in the group's order (`sort: "hours"`, or `order` then name). */
export function sortGroup(g: GroupCfg, ss: RegistryEntry[]): RegistryEntry[] {
  const out = [...ss];
  if (g.sort === 'hours') return out.sort((a, b) => b.hours - a.hours || a.name.en.localeCompare(b.name.en));
  const order = g.order ?? [];
  const rank = (s: RegistryEntry) => { const i = order.indexOf(s.slug); return i < 0 ? 1e6 : i; };
  return out.sort((a, b) => rank(a) - rank(b) || a.name.en.localeCompare(b.name.en));
}

/**
 * The text the page's filter matches (`data-f` on each card): slug, name, short name, other
 * spellings (`aka`) and tagline in both languages, folded by `fold` (client/index.ts folds the query the same way).
 */
export function fold(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05c7]/g, '').replace(/['"`׳״’‘“”]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
export const filterText = (s: RegistryEntry): string =>
  fold([s.slug, s.name.en, s.name.he, s.short_name.en, s.short_name.he, ...(s.aka ?? []), s.tagline.en, s.tagline.he].join(' | '));

// ---------------------------------------------------------------------------
// The calendar slot's rule, from @hebcal/core
// ---------------------------------------------------------------------------

export function yomTovRuns(cfg: IndexConfig['rotate'], from: string, to: string): RotateRule['yom_tov'] {
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  const names = new Map(cfg.hebcal.map((h) => [h.name, h]));
  const NOT_CHAG = new Set(['Chanukah', 'Purim', 'Lag BaOmer']);
  const byDay = new Map<string, { en: string; he: string }>();
  for (const e of HebrewCalendar.calendar({ start, end, il: false })) {
    const h = names.get(e.basename());
    if (!h) continue;
    const f = e.getFlags();
    // Eves are not the day: Erev Pesach, and Chanukah's first candle (hebcal flags it EREV; it has no `chanukahDay`).
    if (f & flags.EREV) continue;
    if (NOT_CHAG.has(h.name)) {
      // Purim itself (hebcal's event id), not Shushan or Katan.
      if (h.name === 'Purim' && e.getDesc() !== 'Purim') continue;
    } else if (!(f & flags.CHAG)) continue;
    const d = iso(e.getDate().greg());
    if (!byDay.has(d)) byDay.set(d, { en: h.en, he: h.he });
  }
  for (let y = new HDate(start).getFullYear(); y <= new HDate(end).getFullYear(); y++) {
    for (const c of cfg.chassidic) {
      const d = iso(new HDate(c.day, c.month, y).greg());
      if (d >= from && d <= to) byDay.set(d, { en: c.en, he: c.he });
    }
  }
  const runs: RotateRule['yom_tov'] = [];
  for (const d of [...byDay.keys()].sort()) {
    const v = byDay.get(d) as { en: string; he: string };
    const last = runs[runs.length - 1];
    if (last && last.en === v.en && addDays(last.to, 1) === d) last.to = d;
    else runs.push({ from: d, to: d, en: v.en, he: v.he });
  }
  return runs;
}

/** Days on which the calendar slot shows the `before_yom_tov` site: `window_days` before a run, through its last day. */
export function rotateDays(runs: RotateRule['yom_tov'], window: number): Set<string> {
  const s = new Set<string>();
  for (const r of runs) for (let d = addDays(r.from, -window); d <= r.to; d = addDays(d, 1)) s.add(d);
  return s;
}

// ---------------------------------------------------------------------------
// Cards: light tokens from the registry, dark tokens from the site's theme.css
// ---------------------------------------------------------------------------

const CARD_KEYS = ['--wa-color-brand-fill-loud', '--wa-color-brand-on-loud', '--wa-color-surface-default', '--wa-color-surface-raised', '--wa-color-surface-border', '--wa-color-text-normal', '--wa-color-text-quiet', '--wa-color-text-link', '--ms-accent'];

function darkVars(slug: string): { vars: Record<string, string>; fonts: string[]; scheme: 'light' | 'dark' } | null {
  const dir = join(SITES_DIR, slug);
  if (!existsSync(join(dir, 'site.json')) || !existsSync(join(dir, 'theme.css'))) return null;
  const site = readJson<SiteCfg>(join(dir, 'site.json'));
  const scale = brandScale(site.brand_key) as { tints: Record<string, string> };
  const t = tokensOf(readFileSync(join(dir, 'theme.css'), 'utf8'));
  const all: Record<string, string> = { ...t.light, ...t.dark };
  const resolveV = (v: string | undefined, depth = 0): string | undefined => {
    if (!v || depth > 4) return v;
    const m = /^var\((--[\w-]+)(?:\s*,\s*([^)]+))?\)$/.exec(v.trim());
    if (!m) return v;
    const name = m[1] as string;
    const tint = /^--wa-color-brand-(\d\d)$/.exec(name);
    if (tint) return scale.tints[tint[1] as string];
    return resolveV(all[name] ?? m[2], depth + 1);
  };
  const vars: Record<string, string> = {};
  for (const k of CARD_KEYS) {
    const v = resolveV(t.dark[k]);
    if (v && !/var\(/.test(v)) vars[k] = v;
  }
  return { vars, fonts: site.fonts, scheme: site.wa.scheme };
}

/** Light: the registry's card tokens, plus the site's light link colour. */
function lightLink(slug: string): string | null {
  const f = join(SITES_DIR, slug, 'theme.css');
  if (!existsSync(f)) return null;
  const v = tokensOf(readFileSync(f, 'utf8')).light['--wa-color-text-link'];
  return v && /^#[0-9a-f]{3,8}$/i.test(v) ? v : null;
}

function cardCss(sites: RegistryEntry[]): { css: string; fontFiles: Map<string, string>; dark: Set<string> } {
  const reg = fontRegistry();
  const byFamily = new Map(Object.entries(reg).map(([id, f]) => [f.family, id]));
  const ids = new Set<string>();
  const dark = new Set<string>();
  let css = '';
  for (const s of sites) {
    const light: Record<string, string> = { ...s.card.vars };
    const link = lightLink(s.slug);
    if (link) light['--wa-color-text-link'] = link;
    const d = darkVars(s.slug);
    for (const fam of (s.card.vars['--wa-font-family-heading'] ?? '').matchAll(/"([^"]+)"/g)) {
      const id = byFamily.get(fam[1] as string);
      if (id) ids.add(id);
    }
    const decl = (v: Record<string, string>) => Object.entries(v).map(([k, x]) => `${k}:${x}`).join(';');
    const sel = `.ix-c-${s.slug}`;
    css += `${sel}{${decl(light)}}\n`;
    if (d && Object.keys(d.vars).length) {
      const dv = decl(d.vars);
      if (s.card.wa.scheme === 'dark') {
        // A dark place stays dark on the index, in both of the index's schemes.
        dark.add(s.slug);
        css += `${sel}.ix-dark{${dv}}\n`;
      }
      css += `.wa-dark ${sel}{${dv}}\n@media (prefers-color-scheme: dark){html:not(.wa-light) ${sel}{${dv}}}\n`;
    }
  }
  const faces = fontFaces([...ids]);
  return { css: faces.css + css, fontFiles: faces.files, dark };
}

// ---------------------------------------------------------------------------
// /favicon.ico: the favicon's stripes drawn at 32 × 32 (point-sampled), as a PNG inside an ICO
// ---------------------------------------------------------------------------

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const x of b) c = (CRC[(c ^ x) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** The favicon SVG's shapes (a rounded #f4f0e6 square, one bar per group) as a 32 × 32 ICO. */
export function faviconIco(bars: string[]): Buffer {
  const S = 32;
  const px = Buffer.alloc(S * (S * 4 + 1));
  const rgb = (h: string): [number, number, number] => {
    const m = /^#([0-9a-f]{6})$/i.exec(h);
    const v = m ? parseInt(m[1] as string, 16) : 0x888888;
    return [v >> 16, (v >> 8) & 255, v & 255];
  };
  const bg = rgb('#f4f0e6');
  const cols = bars.map(rgb);
  const w = S / Math.max(1, bars.length);
  const r = 7;
  for (let y = 0; y < S; y++) {
    px[y * (S * 4 + 1)] = 0;
    for (let x = 0; x < S; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      const dx = Math.max(r - cx, 0, cx - (S - r));
      const dy = Math.max(r - cy, 0, cy - (S - r));
      let c: [number, number, number] | null = dx * dx + dy * dy <= r * r ? bg : null;
      const i = Math.min(cols.length - 1, Math.floor(cx / w));
      const top = i % 2 ? 9 : 6;
      const h = i % 2 ? 17 : 20;
      if (cols[i] && cy >= top && cy < top + h) c = cols[i] as [number, number, number];
      const o = y * (S * 4 + 1) + 1 + x * 4;
      if (c) {
        px[o] = c[0];
        px[o + 1] = c[1];
        px[o + 2] = c[2];
        px[o + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0);
  ihdr.writeUInt32BE(S, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
  const head = Buffer.alloc(22);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(1, 4); // one image
  head[6] = S;
  head[7] = S;
  head.writeUInt16LE(1, 10); // planes
  head.writeUInt16LE(32, 12); // bits per pixel
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}

// ---------------------------------------------------------------------------
// The Today strip's month files
// ---------------------------------------------------------------------------

function todayDays(out: string, data: string, cfg: IndexConfig, rot: Set<string>): Map<string, (IndexDay | null)[]> {
  const luach = readJson<{ days: LuachDay[] }>(join(out, '_shared/luach.json')).days;
  const subjects = new Map(readJson<SubjectRow[]>(join(data, 'subjects.json')).map((r) => [r.sid, r]));
  const label = (sid: string): [string, string] => {
    const r = subjects.get(sid);
    return [r?.label_he ?? r?.label_en ?? sid, r?.label_en ?? r?.label_he ?? sid];
  };
  const today = (slug: string, file = 'today.json'): TodayFile | null => {
    const f = join(out, slug, '_/data', file);
    return existsSync(f) ? readJson<TodayFile>(f) : null;
  };
  const at = (t: TodayFile | null, d: string): string | null => {
    if (!t) return null;
    const i = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${t.from}T00:00:00Z`)) / 86400000);
    return t.p[i] ?? null;
  };
  const yomi = today(cfg.today.yomi);
  const parsha = today(cfg.today.parsha);
  const occ = today(cfg.today.occasion, 'next.json') ?? today(cfg.today.occasion);
  const kr = today(cfg.today.on_this_day);
  const idx = new Map(luach.map((d, i) => [d.d, i]));
  const events = new Map(readJson<{ days: { d: string; events?: LuachEvent[] }[] }>(join(data, 'calendar/luach.json')).days.map((d) => [d.d, dayEvents(d).map((x): [string, string] => [x.he, x.en])]));
  const months = new Map<string, (IndexDay | null)[]>();
  for (const day of luach) {
    const i = idx.get(day.d) as number;
    const o = at(occ, day.d);
    let ol: [string, string] | null = null;
    let on = 0;
    if (o) {
      const m = /\/(\d\d-\d\d|[a-z_]+)\/(?:#.*)?$/.exec(o);
      const sid = m ? `cal:${m[1]}` : null;
      if (sid) {
        ol = label(sid);
        const hits = (x: LuachDay | undefined) => !!x && (x.cal === sid || x.named.includes(sid));
        let under = false;
        for (let b = 0; b <= 10 && !under; b++) under = hits(luach[i - b]);
        if (!under) {
          let j = i;
          while (j < luach.length && !hits(luach[j])) j++;
          on = j < luach.length ? j - i : 0;
        }
      }
    }
    const pl = day.parsha.length ? (day.parsha.map(label).reduce((a, b) => [`${a[0]}–${b[0]}`, `${a[1]}–${b[1]}`]) as [string, string]) : null;
    const entry: IndexDay = { h: [day.hd.he, day.hd.en], dm: [(day.dm ?? day.hd).he, (day.dm ?? day.hd).en], e: events.get(day.d) ?? [], y: at(yomi, day.d), p: at(parsha, day.d), pl, o, ol, on, k: at(kr, day.d), r: rot.has(day.d) ? 1 : 0 };
    const key = day.d.slice(0, 7);
    const list = months.get(key) ?? new Array<IndexDay | null>(31).fill(null);
    list[Number(day.d.slice(8)) - 1] = entry;
    months.set(key, list);
  }
  return months;
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

const num = (n: number): string => n.toLocaleString('en-US');

/** Chrome text in both languages: the shared CSS shows the one matching html[data-ui]. */
const bi = (b: Bi, tag = 'span', attrs = ''): string =>
  `<${tag} class="ui-en"${attrs}>${esc(b.en)}</${tag}><${tag} class="ui-he" lang="he" dir="rtl"${attrs}>${esc(b.he)}</${tag}>`;
/** A site's name: English or Hebrew as the interface, each in its own language. */
const nameBi = (b: Bi): string => `<span class="ui-en" lang="en">${esc(b.en)}</span><span class="ui-he" lang="he" dir="rtl">${esc(b.he)}</span>`;
/** The other language's name, under the name. */
const altBi = (b: Bi): string => `<span class="ui-en" lang="he" dir="rtl">${esc(b.he)}</span><span class="ui-he" lang="en" dir="ltr">${esc(b.en)}</span>`;
const fill = (b: Bi, n: number): Bi => ({ en: b.en.replace('{n}', num(n)), he: b.he.replace('{n}', num(n)) });

/** The interface languages, short: "EN · עב". */
function langs(s: RegistryEntry): string {
  const ab = s.ui_langs.map((l) => (l === 'he' ? '<span lang="he">עב</span>' : '<span lang="en">EN</span>')).join(' · ');
  const full = s.ui_langs.map((l) => (l === 'he' ? 'עברית' : 'English')).join(', ');
  return `<span class="ix-langs" title="${esc(full)}"><span class="ix-vh">${bi({ en: 'Interface languages:', he: 'שפות הממשק:' })} </span>${ab}</span>`;
}

/** A card: `full` (name, other name, tagline, counts) or `compact` (one teacher: name, other name, hours). */
export function card(s: RegistryEntry, i: number, dark: boolean, compact = false): string {
  const counts = compact
    ? { en: `${num(s.hours)} hours`, he: `${num(s.hours)} שעות` }
    : { en: `${num(s.recordings)} recordings · ${num(s.hours)} h`, he: `${num(s.recordings)} הקלטות · ${num(s.hours)} שע׳` };
  const start = s.featured !== null ? `<span class="ix-start">${bi({ en: 'Start here', he: 'להתחיל כאן' })}</span>` : '';
  const rank = s.featured !== null ? ` data-featured="${s.featured}"` : '';
  return (
    `<li data-slug="${esc(s.slug)}"><a class="ix-card${compact ? ' ix-card-s' : ''} ix-c-${esc(s.slug)}${dark ? ' ix-dark' : ''}" href="/${esc(s.slug)}/"${compact ? ` title="${esc(s.name.en)} · ${esc(s.name.he)}"` : ''} style="--ix-i:${i}"${rank} data-slug="${esc(s.slug)}" data-f="${esc(filterText(s))}">` +
    (compact ? '' : `<span class="ix-mark" aria-hidden="true" lang="he" dir="rtl">${esc(s.name.he)}</span>`) +
    start +
    (compact
      ? // The name; under it the other name and the hours; then two lines of tagline. The interface
        // languages are in the card's title and its accessible text: a third item on the meta line
        // wrapped it under a long English name on the Hebrew page.
        `<span class="ix-name">${nameBi(s.name)}</span>` +
        `<span class="ix-meta"><span class="ix-alt">${altBi(s.name)}</span><span class="ix-num" title="In this collection · באוסף זה">${bi(counts)}</span><span class="ix-vh">${langs(s)}</span></span>` +
        `<span class="ix-tag" title="${esc(s.tagline.en)}">${bi(s.tagline)}</span>`
      : `<span class="ix-name">${nameBi(s.name)}</span>` +
        `<span class="ix-alt">${altBi(s.name)}</span>` +
        `<span class="ix-tag">${bi(s.tagline)}</span>` +
        // The collection's own selection (headline totals elsewhere are per work and speaker).
        `<span class="ix-foot"><span class="ix-num" title="In this collection · באוסף זה">${bi(counts)}</span>${langs(s)}</span>`) +
    `</a></li>`
  );
}

interface Hosts { home: string; archive: string; explore: string; mini: Bi }

function tile(slug: string, key: string, kicker: Bi, fallback: Bi, site: RegistryEntry | undefined, dark: boolean, extra = ''): string {
  if (!site) return '';
  return (
    `<li><a class="ix-tile ix-c-${esc(slug)}${dark ? ' ix-dark' : ''}" href="/${esc(slug)}/today" data-ix="${key}"${extra}>` +
    `<span class="ix-tile-site">${nameBi(site.short_name)}</span>` +
    `<span class="ix-tile-k">${bi(kicker)}<span class="ix-season">${bi({ en: 'In season', he: 'בעונתו' })}</span></span>` +
    `<strong class="ix-tile-v" data-ix-v>${bi(fallback)}</strong>` +
    `<span class="ix-tile-when" data-ix-w></span>` +
    `</a></li>`
  );
}

/** A group with this many sites gets the directory's second column on a wide screen (teachers, as they grow). */
const MANY = 10;
/** On a phone such a group shows its first FOLD pills (the card order: for teachers, the most hours) and a
 * "Show all N" button the client adds; without the script every pill shows. */
const FOLD = 4;

/** "All collections": one row per group, its label and count, then a pill per site (swatch + short name). */
function directory(label: Bi, groups: [GroupCfg, RegistryEntry[]][]): string {
  const rows = groups.filter(([, ss]) => ss.length).map(([g, ss]) =>
    `<li class="ix-dir-row${ss.length >= MANY ? ' ix-dir-many' : ''}" data-g="${esc(g.key)}"><a class="ix-dir-g" href="#g-${esc(g.key)}">${bi(g.name)}<span class="ix-dir-n">${ss.length}</span></a>` +
    `<ul class="ix-pills" role="list">${ss.map((s, i) =>
      `<li data-slug="${esc(s.slug)}"${ss.length >= MANY && i >= FOLD ? ' class="ix-later"' : ''}><a class="ix-pill ix-c-${esc(s.slug)}" href="/${esc(s.slug)}/" title="${esc(s.name.en)} · ${esc(s.name.he)}"><span class="ix-sw" aria-hidden="true"></span>${nameBi(s.short_name)}</a></li>`).join('')}</ul></li>`).join('');
  const split = groups.some(([, ss]) => ss.length >= MANY) ? ' ix-dir-split' : '';
  const others = groups.filter(([, ss]) => ss.length && ss.length < MANY).length;
  return `<nav class="ix-dir" id="all" aria-labelledby="all-h"><h2 id="all-h">${bi(label)}</h2><ul class="ix-dir-rows${split}" role="list" style="--ix-rows:${Math.max(1, others)}">${rows}</ul></nav>`;
}

/** The sources named in the footer, in this order, from the data's `manifest.json` `counts.by_src` (a
 * source with no rows is left out). The archives the teachers' students keep share one name. */
const SOURCE_NAMES: [string, Bi][] = [
  ['hm', { en: 'Heichal Menachem', he: 'היכל מנחם' }],
  ['otzer', { en: 'Otzer HaChassidus', he: 'אוצר החסידות' }],
  ['zichronos', { en: 'zichronos.app', he: 'zichronos.app' }],
  ['chasidut', { en: 'chasidut.net', he: 'חסידות.נט' }],
  ['ytchassidus', { en: 'the @chassidus YouTube channel', he: 'ערוץ היוטיוב @chassidus' }],
  ['gurari|baras|mgourarie', { en: "archives kept by the teachers' students", he: 'ארכיונים של תלמידי המלמדים' }],
];

export function sourceList(bySrc: Record<string, number>, warnings: string[] = []): Bi {
  const known = new Set(SOURCE_NAMES.flatMap(([k]) => k.split('|')));
  for (const k of Object.keys(bySrc)) if (!known.has(k) && bySrc[k]! > 0) warnings.push(`source ${k} has no name in SOURCE_NAMES; the footer leaves it out`);
  const names = SOURCE_NAMES.filter(([k]) => k.split('|').some((x) => (bySrc[x] ?? 0) > 0)).map(([, n]) => n);
  const join = (l: 'en' | 'he', and: string) => (names.length < 2 ? names.map((n) => n[l]).join('') : `${names.slice(0, -1).map((n) => n[l]).join(', ')}${and}${names.at(-1)![l]}`);
  return { en: join('en', ' and '), he: join('he', ' ו') };
}

/** The groups whose cards are compact (one teacher each): many sites, scanned rather than read. */
const COMPACT = new Set(['voices']);

export function page(o: {
  cfg: IndexConfig; sites: RegistryEntry[]; groups: [GroupCfg, RegistryEntry[]][]; dark: Set<string>;
  css: string; js: string; icon: string; lang: string; meta: string; hosts: Hosts; sources?: Bi; rotate: { before: string | null; otherwise: string | null };
}): string {
  const { cfg, sites, hosts } = o;
  const bySlug = new Map(sites.map((s) => [s.slug, s]));
  const t = cfg.today;
  const rotAttr = (slug: string) => (slug === o.rotate.before ? ' data-ix-rot="before_yom_tov"' : slug === o.rotate.otherwise ? ' data-ix-rot="otherwise"' : '');
  const tiles = [
    tile(t.yomi, 'y', { en: "Today's learning", he: 'הלימוד של היום' }, { en: 'Tanya, Hayom Yom, Rambam', he: 'תניא, היום יום, רמב״ם' }, bySlug.get(t.yomi), o.dark.has(t.yomi)),
    tile(t.parsha, 'p', { en: 'This week', he: 'השבוע' }, { en: 'The parsha of the week', he: 'פרשת השבוע' }, bySlug.get(t.parsha), o.dark.has(t.parsha), rotAttr(t.parsha)),
    tile(t.occasion, 'o', { en: 'Coming up', he: 'בקרוב' }, { en: 'The next yom tov', he: 'המועד הקרוב' }, bySlug.get(t.occasion), o.dark.has(t.occasion), rotAttr(t.occasion)),
    tile(t.on_this_day, 'k', { en: 'On this day', he: 'ביום הזה' }, { en: 'The Rebbe on this date', he: 'הרבי בתאריך הזה' }, bySlug.get(t.on_this_day), o.dark.has(t.on_this_day)),
  ].join('');
  let ci = 0;
  const groups = o.groups.filter(([, ss]) => ss.length).map(([g, ss]) =>
    // A group of 1–3 full cards takes only that many of the four columns, so two small groups share a row.
    // A closed group (the directory above already links every site): its heading, count and blurb
    // in a grid of closed groups; opened (by a click, the directory's group label or the filter) it
    // spans the row and shows its cards. Keeps the page within two screens (check:heights).
    `<section class="ix-group${ss.length < 4 && !COMPACT.has(g.key) ? ' ix-group-narrow' : ''}" id="g-${esc(g.key)}" data-g="${esc(g.key)}" style="--ix-n:${ss.length}" aria-labelledby="gh-${esc(g.key)}">` +
    `<details class="ix-gd"><summary class="ix-ghead">` +
    `<h2 id="gh-${esc(g.key)}">${bi(g.name)} <span class="ix-gcount">${ss.length}</span></h2>` +
    `<p class="ix-gblurb"><span class="ix-galt">${altBi(g.name)}</span> ${bi(g.blurb)}</p>` +
    `</summary>` +
    `<ul class="ix-cards${COMPACT.has(g.key) ? ' ix-cards-s' : ''}" role="list">${ss.map((s) => card(s, ci++, o.dark.has(s.slug), COMPACT.has(g.key))).join('')}</ul></details></section>`).join('\n');
  const title: Bi = { en: `${cfg.title.en} · ${hosts.mini.en === cfg.title.en ? 'Chassidus shiurim' : hosts.mini.en}`, he: `${cfg.title.he} · שיעורי חסידות` };
  const explore = `https://${esc(hosts.explore)}`;
  return `<!doctype html>
<html lang="en" dir="ltr" data-ui="en" data-site="_index" class="ix">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title.en)}</title>
<meta name="description" content="${esc(cfg.lede.en)}">
<meta name="color-scheme" content="light dark">
<meta name="tlt-ui" content="${esc(o.meta)}">
<script>${o.lang}</script>
<script>${STATS_SNIPPET}</script>
<script>${SCHEME_SCRIPT}</script>
<link rel="stylesheet" href="/_index/${o.css}">
<script type="module" src="/_index/${o.js}"></script>
<link rel="icon" href="/_index/${o.icon}" type="image/svg+xml">
<link rel="alternate" type="application/json" href="/sites.json">
</head>
<body>
<a class="ix-skip" href="#all">${bi({ en: 'Skip to the collections', he: 'דלג לאוספים' })}</a>
<header class="ix-top">
<a class="ix-home" href="https://${esc(hosts.home)}/">${bi({ en: 'Chassidus Shiurim', he: 'שיעורי חסידות' })}</a>
<nav class="ix-tools" aria-label="Site">
<a class="ix-wide" href="https://${esc(hosts.archive)}/">${bi({ en: 'Archive', he: 'הארכיון' })}</a>
<a href="${explore}/">${bi({ en: 'Search', he: 'חיפוש' })}</a>
<a class="ix-btn" href="?lang=he" data-ix-lang hreflang="he"><span class="ui-en" lang="he" dir="rtl">עברית</span><span class="ui-he" lang="en" dir="ltr">English</span></a>
<button type="button" class="ix-btn" data-ix-scheme aria-label="Dark / light" data-he-label="כהה / בהיר"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18V3z"/><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>
</nav>
</header>
<main id="main" data-title-en="${esc(title.en)}" data-title-he="${esc(title.he)}">
<section class="ix-hero">
<p class="ix-kicker">${bi(cfg.kicker)} · ${bi(fill(cfg.collections, sites.length))}</p>
<h1>${bi(cfg.headline)}</h1>
<div class="ix-hero-row">
<p class="ix-lede">${bi(cfg.lede)}</p>
<div class="ix-find" data-ix-find data-explore="${explore}"><a class="ix-find-all" href="${explore}/browse">${bi({ en: 'Search every recording', he: 'חיפוש בכל ההקלטות' })} <span aria-hidden="true" class="ix-arrow">→</span></a></div>
</div>
</section>
${directory(cfg.directory, o.groups)}
<section class="ix-today" aria-labelledby="today-h" data-ix-today>
<div class="ix-today-head"><h2 id="today-h">${bi({ en: 'Today', he: 'היום' })}</h2><p class="ix-hdate" data-ix-hd></p><ul class="ix-events" data-ix-ev role="list" hidden></ul></div>
<ul class="ix-tiles" role="list">${tiles}</ul>
</section>
<div class="ix-groups">
${groups}
</div>
<aside class="ix-search">
<p>${bi({ en: 'Looking for one recording, a speaker or a date? The whole archive is searchable on Explore.', he: 'מחפשים הקלטה אחת, מגיד שיעור או תאריך? בסייר אפשר לחפש בכל הארכיון.' })}</p>
<a class="ix-btn ix-btn-loud" href="${explore}/">${bi({ en: 'Search the archive', he: 'חיפוש בארכיון' })} <span aria-hidden="true" class="ix-arrow">→</span></a>
</aside>
</main>
<footer class="ix-foot-page">
<p>${o.sources?.en ? bi({ en: `The recordings come from ${o.sources.en}; every recording links to its source.`, he: `ההקלטות מגיעות מ${o.sources.he}; כל הקלטה מקשרת למקורה.` }) : bi({ en: 'Every recording links to its source.', he: 'כל הקלטה מקשרת למקורה.' })} <a href="https://${esc(hosts.archive)}/sources">${bi({ en: 'Where the recordings come from', he: 'מאין ההקלטות' })}</a></p>
<p><a href="https://${esc(hosts.home)}/">${esc(hosts.home)}</a> · <a href="https://${esc(hosts.archive)}/">${bi({ en: 'Archive', he: 'הארכיון' })}</a> · <a href="${explore}/">${bi({ en: 'Explore', he: 'סייר' })}</a></p>
</footer>
</body>
</html>
`;
}

function notFoundPage(o: { css: string; js: string; icon: string; lang: string; meta: string }): string {
  return `<!doctype html>
<html lang="en" dir="ltr" data-ui="en" data-site="_index" class="ix">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Not found · Collections</title>
<meta name="robots" content="noindex">
<link rel="icon" href="/_index/${o.icon}" type="image/svg+xml">
<meta name="color-scheme" content="light dark">
<meta name="tlt-ui" content="${esc(o.meta)}">
<script>${o.lang}</script>
<script>${STATS_SNIPPET}</script>
<script>${SCHEME_SCRIPT}</script>
<link rel="stylesheet" href="/_index/${o.css}">
<script type="module" src="/_index/${o.js}"></script>
</head>
<body>
<main id="main" class="ix-404" data-title-en="Not found · Collections" data-title-he="לא נמצא · אוספים">
<p class="ix-kicker">404</p>
<h1>${bi({ en: 'There is no collection here', he: 'אין כאן אוסף' })}</h1>
<p class="ix-lede">${bi({ en: 'The address may be mistyped, or the page has moved.', he: 'ייתכן שהכתובת שגויה, או שהדף עבר.' })}</p>
<p><a class="ix-btn ix-btn-loud" href="/">${bi({ en: 'All collections', he: 'כל האוספים' })}</a></p>
</main>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Driver
// ---------------------------------------------------------------------------

export async function buildIndex(opts: { out?: string; data?: string } = {}): Promise<IndexResult> {
  const out = resolve(opts.out ?? DEFAULT_OUT);
  const data = resolve(opts.data ?? DEFAULT_DATA);
  const cfg = readJson<IndexConfig>(join(HERE, 'config.json'));
  const regFile = join(out, 'sites.json');
  if (!existsSync(regFile)) throw new Error(`_index: ${regFile} not found: run npm run build:mini first`);
  const registry = readJson<Registry & { rotate_rule?: RotateRule }>(regFile);
  const warnings: string[] = [];
  const files: string[] = [];

  warnings.push(...checkRegistry(registry, cfg.groups.map((g) => g.key)));
  // Only sites that are built get a card (and a site appears as soon as its folder builds).
  const sites = registry.sites.filter((s) => {
    const ok = existsSync(join(out, s.slug, 'index.html'));
    if (!ok) warnings.push(`${s.slug} is in sites.json but not built under ${out}; no card`);
    return ok;
  });
  const groups: [GroupCfg, RegistryEntry[]][] = cfg.groups.map((g) => [g, sortGroup(g, sites.filter((s) => s.group === g.key))]);
  for (const [g, ss] of groups) if (!ss.length) warnings.push(`group ${g.key} has no built site`);

  // The calendar slot's rule, written into the registry for the landing page.
  const luach = readJson<{ days: { d: string }[] }>(join(out, '_shared/luach.json')).days;
  const from = luach[0]?.d ?? '2026-12-01';
  const to = luach[luach.length - 1]?.d ?? from;
  const runs = yomTovRuns(cfg.rotate, from, to);
  const rot = rotateDays(runs, cfg.rotate.window_days);
  const pkg = readJson<{ version: string }>(join(SITES_ROOT, 'node_modules/@hebcal/core/package.json'));
  const rule: RotateRule = { window_days: cfg.rotate.window_days, source: `@hebcal/core ${pkg.version} (diaspora) + Chassidic dates`, yom_tov: runs };
  const finalReg = { ...registry, rotate_rule: rule };
  // Hashed files of earlier index builds.
  const ixDir = join(out, '_index');
  if (existsSync(ixDir)) for (const f of readdirSync(ixDir)) if (/^(index|favicon)\.[0-9a-f]{10}\.(css|js|svg)$/.test(f)) rmSync(join(ixDir, f));
  writeFileSync(regFile, JSON.stringify(finalReg, null, 1));
  files.push(regFile);

  // CSS: the index's own layer, then every card's tokens and heading font.
  const cards = cardCss(sites);
  copyFonts(cards.fontFiles, join(out, '_shared'));
  const css = `${readFileSync(join(HERE, 'index.css'), 'utf8')}\n/* cards: each site's tokens (light from sites.json, dark from its theme.css) */\n${cards.css}`;
  const cssName = `index.${hash(css)}.css`;
  put(join(out, '_index', cssName), css, files);

  // Script: toggles and the Today strip.
  const js = await esbuild({ entryPoints: [join(HERE, 'client/index.ts')], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none' });
  const code = js.outputFiles[0]?.text ?? '';
  const jsName = `index.${hash(code)}.js`;
  put(join(out, '_index', jsName), code, files);

  // Today month files.
  const months = todayDays(out, data, cfg, rot);
  for (const [m, days] of months) put(join(out, '_index/today', `${m}.json`), JSON.stringify({ m, days }), files);

  // Favicon: one stripe per group, in the colour of the group's first site (one per site stopped reading past 20).
  const bars = groups.filter(([, ss]) => ss.length).map(([, ss]) => (ss[0] as RegistryEntry).card.vars['--wa-color-brand-fill-loud'] ?? '#888');
  const w = 32 / Math.max(1, bars.length);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#f4f0e6"/>${bars.map((c, i) => `<rect x="${(i * w).toFixed(2)}" y="${i % 2 ? 9 : 6}" width="${(w + 0.05).toFixed(2)}" height="${i % 2 ? 17 : 20}" fill="${esc(c)}"/>`).join('')}</svg>`;
  const icon = `favicon.${hash(svg)}.svg`;
  put(join(out, '_index', icon), svg, files);
  // The same stripes as /favicon.ico: browsers ask for it on every page that names no icon (the
  // mini-site pages do not), and a missing one is a console 404 on every site.
  put(join(out, 'favicon.ico'), faviconIco(bars), files);

  const siteCfg = readJson<{ sites: Record<string, { host: string; name: Bi }>; ui: unknown }>(join(CONFIG_DIR, 'site.json'));
  const hosts: Hosts = {
    home: siteCfg.sites['home']?.host ?? 'shiurim.torahlearningtools.com',
    archive: siteCfg.sites['archive']?.host ?? 'archive.shiurim.torahlearningtools.com',
    explore: siteCfg.sites['explore']?.host ?? 'explore.shiurim.torahlearningtools.com',
    mini: siteCfg.sites['mini']?.name ?? cfg.title,
  };
  const lang = langSnippetFromConfig();
  const meta = JSON.stringify(siteCfg.ui);
  const manifest = join(data, 'manifest.json');
  const sources = existsSync(manifest) ? sourceList(readJson<{ counts?: { by_src?: Record<string, number> } }>(manifest).counts?.by_src ?? {}, warnings) : undefined;
  const rotate = { before: sites.find((s) => s.rotate?.when === 'before_yom_tov')?.slug ?? null, otherwise: sites.find((s) => s.rotate?.when === 'otherwise')?.slug ?? null };
  put(join(out, 'index.html'), page({ cfg, sites, groups, dark: cards.dark, css: cssName, js: jsName, icon, lang: lang.snippet, meta, hosts, rotate, sources }), files);
  put(join(out, '404.html'), notFoundPage({ css: cssName, js: jsName, icon, lang: lang.snippet, meta }), files);

  return { cards: sites.length, groups: Object.fromEntries(groups.map(([g, ss]) => [g.key, ss.map((s) => s.slug)])), files, warnings };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
  const o: { out?: string; data?: string } = {};
  const a = arg('--out'); if (a) o.out = a;
  const d = arg('--data'); if (d) o.data = d;
  buildIndex(o).then((r) => {
    for (const w of r.warnings) console.log(`  warning: ${w}`);
    console.log(`_index: ${r.cards} cards in ${Object.keys(r.groups).length} groups`);
    for (const [g, ss] of Object.entries(r.groups)) console.log(`  ${g}: ${ss.join(', ')}`);
  }).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
