/**
 * `sites/<slug>/site.json`: the type and its hand-written validator (no schema library).
 * The reference for site authors is sites/_template/README.md.
 */
import type { Bilingual, MiniGroup, SpeakerSite, UiLang, WaHue, WaPalette, WaTheme, ColorScheme } from '@tlt/data/types';
import { DEFAULT_SOURCES, validateExpr, type TopSelect } from './select';

export const MODULES = ['home', 'toc', 'section', 'shelf', 'people', 'course', 'today', 'calendar', 'timeline', 'piece', 'queue', 'prose', 'guide'] as const;
export type ModuleName = (typeof MODULES)[number];

export interface RouteConfig {
  /** Site-relative, starts and ends with `/`; `:var` segments are expanded by the module. */
  path: string;
  module: ModuleName | `site:${string}`;
  params?: Record<string, unknown>;
  /** Page title; modules supply one when absent. */
  title?: Bilingual;
  /** Shown in the header navigation when set. */
  nav?: Bilingual;
}

/** site.json `footer_links` entry. */
export interface FooterLink {
  /** Absolute `https://` (or `http://`) URL outside the collection. */
  href: string;
  /** At most 60 characters each. */
  label: Bilingual;
}

export interface SiteJson {
  slug: string;
  /**
   * The site's name (header, page titles, registry). Required unless `name_from` is set; then the build fills
   * it (`resolveName`) and a hand-set `name` is an error.
   */
  name: Bilingual;
  /**
   * `"speaker"`: the name is the speaker record's (`speakers.json` `name_he`, `name_en`) of the one speaker
   * `select` names (`{"speaker": id}`), so a site of one speaker never spells it differently from the data.
   */
  name_from?: 'speaker';
  /**
   * A short name, at most 22 characters each, for the landing page's directory of all collections
   * ("Gourarie", "Likkutei Torah"). Optional: the registry falls back to `name`.
   */
  short_name?: Bilingual;
  /** Other spellings of the name for the landing page's filter (not shown): ["זליגסון"]. */
  aka?: string[];
  /** At most 90 characters each. */
  tagline: Bilingual;
  group: MiniGroup;
  ui_langs: UiLang[];
  /** Direction of the content column (titles are mostly Hebrew); chrome follows the interface language. */
  dir_default?: 'rtl' | 'ltr';
  wa: { theme: WaTheme; palette: WaPalette; brand: WaHue; scheme: ColorScheme };
  /** Brand key colour `#rrggbb`, expanded by build/brand-scale.mjs. */
  brand_key: string;
  /** Font ids from shared/fonts/fonts.json, heading first. */
  fonts: string[];
  select: TopSelect;
  routes: RouteConfig[];
  /** Landing-page rank (registry); null or absent = not featured. */
  featured?: number | null;
  rotate?: { when: 'before_yom_tov' | 'otherwise' };
  /** Minimum canonical occasion recordings for a date to count as an occasion (default 5). */
  occasion_min?: number;
  /** A route path (with its `:var`) whose module is `today` and that the Worker's /<slug>/today redirects to. */
  today?: string;
  /** A thin progress line under the header: the share of `work`'s sections with a heard recording. */
  progress?: { work: string };
  /** `<html data-month data-cal>` from the visitor's local Hebrew date before first paint (build/layout.ts DATE_SCRIPT). */
  local_date?: boolean;
  /** Sources credited in the footer besides those of the selection: rows a site module shows from `ctx.model` (sippurim's Zichronos pages). */
  credit_sources?: Array<'hm' | 'otzer' | 'gurari' | 'baras' | 'zichronos' | 'mgourarie' | 'chasidut' | 'ytchassidus' | 'yoelchazara' | 'mayonei' | 'heichalmonsey' | 'alperowitz' | 'klyne' | 'greenwald' | 'kaplan' | 'dalfin' | 'emunas' | 'shaarhayichud'>;
  /**
   * Outbound links in the footer of every page, above the credits (build/layout.ts): the speaker's own
   * website and the like. `href` is an absolute http(s) URL; it opens in a new tab with `rel="noopener"`,
   * as row source links do, and its host is shown after the label.
   */
  footer_links?: FooterLink[];
  /**
   * The speaker whose site this is, when `select` is not simply `{"speaker": id}` (seligson): his own websites
   * (`speaker_sites`) are taken from his record. A site of one speaker needs no `speaker`.
   */
  speaker?: number;
  /**
   * The speaker's own websites (`speakers.json` `sites`), filled by the build (`resolveSites`), never by hand. They
   * lead `footer_links`, and the site's home shows them in its hero (layout.ts `speakerSitesHtml`).
   */
  speaker_sites?: SpeakerSite[];
  /** Why `select.sources` leaves out a default source (required when it does; select.ts DEFAULT_SOURCES). */
  sources_note?: string;
  /**
   * URL folders that are not pages, and where they lead: `{"/f/": "/calendar/"}`. The build writes
   * a redirect stub at each (meta refresh, visible link, rel=canonical). Folders not listed that
   * still lack a page get a stub to their nearest ancestor page.
   */
  parents?: Record<string, string>;
}

const GROUPS: MiniGroup[] = ['daily', 'calendar', 'sefarim', 'rebbe', 'voices', 'table', 'start'];
const THEMES: WaTheme[] = ['default', 'awesome', 'shoelace'];
const PALETTES: WaPalette[] = ['default', 'bright', 'shoelace'];
const HUES: WaHue[] = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'indigo', 'purple', 'pink', 'gray'];

function bilingual(v: unknown, path: string, max?: number): void {
  if (typeof v !== 'object' || v === null) throw new Error(`${path}: expected {"he": …, "en": …}`);
  for (const k of ['he', 'en'] as const) {
    const s = (v as Record<string, unknown>)[k];
    if (typeof s !== 'string' || !s.trim()) throw new Error(`${path}.${k}: expected a non-empty string`);
    if (max !== undefined && [...s].length > max) throw new Error(`${path}.${k}: ${[...s].length} characters, the limit is ${max}`);
  }
}

/** The one speaker a top-level `select` names (`{"speaker": id}`), else null. */
export function speakerOf(sel: unknown): number | null {
  const v = sel && typeof sel === 'object' ? (sel as Record<string, unknown>)['speaker'] : undefined;
  return typeof v === 'number' && Number.isInteger(v) ? v : null;
}

/**
 * Fills `name` for a site with `name_from` (`"speaker"`: the speaker record of its `select`'s speaker,
 * looked up by `speaker`). Throws when the record or either name is missing. A site with `name` is returned as it is.
 */
export function resolveName(site: SiteJson, speaker: (id: number) => { name_he: string | null; name_en: string | null } | undefined): SiteJson {
  if (site.name_from !== 'speaker') return site;
  const id = speakerOf(site.select) as number;
  const sp = speaker(id);
  if (!sp?.name_he || !sp.name_en) throw new Error(`sites/${site.slug}/site.json: name_from "speaker": speaker ${id} has no record with both names`);
  return { ...site, name: { he: sp.name_he, en: sp.name_en } };
}

/**
 * Fills `speaker_sites` from the record of the site's one speaker (`speaker`, else `select`'s) and puts them at the
 * head of `footer_links`; an address also set by hand is shown once, with the data's name. No sites: unchanged.
 */
export function resolveSites(site: SiteJson, speaker: (id: number) => { sites?: SpeakerSite[] } | undefined): SiteJson {
  const id = site.speaker ?? speakerOf(site.select);
  if (id === null) return site;
  const sp = speaker(id);
  if (site.speaker !== undefined && !sp) throw new Error(`sites/${site.slug}/site.json: speaker ${id} is not in the data`);
  if (!sp?.sites?.length) return site;
  const own = new Set(sp.sites.map((s) => s.url));
  const links = sp.sites.map((s) => ({ href: s.url, label: s.name }));
  return { ...site, speaker_sites: sp.sites, footer_links: [...links, ...(site.footer_links ?? []).filter((l) => !own.has(l.href))] };
}

/** Throws on the first problem, naming the field. */
export function validateSite(j: unknown, fontIds: Set<string>, file = 'site.json'): SiteJson {
  const e = (m: string) => new Error(`${file}: ${m}`);
  if (typeof j !== 'object' || j === null) throw e('not an object');
  const s = j as Record<string, unknown>;
  if (typeof s['slug'] !== 'string' || !/^[a-z0-9][a-z0-9-]*$|^_[a-z]+$/.test(s['slug'])) throw e('slug must match ^[a-z0-9][a-z0-9-]*$');
  if (s['name_from'] !== undefined) {
    if (s['name_from'] !== 'speaker') throw e('name_from must be "speaker"');
    if (s['name'] !== undefined) throw e('name and name_from: set one (name_from "speaker" takes the name from the speaker record)');
    if (speakerOf(s['select']) === null) throw e('name_from "speaker" needs a select of one speaker: {"speaker": id}');
  }
  try {
    if (s['name_from'] === undefined) bilingual(s['name'], 'name');
    bilingual(s['tagline'], 'tagline', 90);
    if (s['short_name'] !== undefined) bilingual(s['short_name'], 'short_name', 22);
    if (s['aka'] !== undefined && !(Array.isArray(s['aka']) && s['aka'].every((x) => typeof x === 'string' && x.trim()))) throw new Error('aka: expected a list of strings');
  } catch (x) {
    throw e((x as Error).message);
  }
  if (!GROUPS.includes(s['group'] as MiniGroup)) throw e(`group must be one of ${GROUPS.join(', ')}`);
  const ui = s['ui_langs'];
  if (!Array.isArray(ui) || !ui.length || !ui.every((x) => x === 'he' || x === 'en')) throw e('ui_langs must list "he" and/or "en"');
  if (s['dir_default'] !== undefined && s['dir_default'] !== 'rtl' && s['dir_default'] !== 'ltr') throw e('dir_default must be rtl or ltr');
  const wa = s['wa'] as Record<string, unknown> | undefined;
  if (!wa || !THEMES.includes(wa['theme'] as WaTheme)) throw e(`wa.theme must be a free theme: ${THEMES.join(', ')} (no Pro licence, owner decision 1)`);
  if (!PALETTES.includes(wa['palette'] as WaPalette)) throw e(`wa.palette must be one of ${PALETTES.join(', ')}`);
  if (!HUES.includes(wa['brand'] as WaHue)) throw e(`wa.brand must be one of ${HUES.join(', ')}`);
  if (wa['scheme'] !== 'light' && wa['scheme'] !== 'dark') throw e('wa.scheme must be light or dark');
  if (typeof s['brand_key'] !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(s['brand_key'])) throw e('brand_key must be #rrggbb');
  const fonts = s['fonts'];
  if (!Array.isArray(fonts) || !fonts.length) throw e('fonts must list at least one font id');
  for (const f of fonts) if (!fontIds.has(String(f))) throw e(`font "${String(f)}" is not in shared/fonts/fonts.json (known: ${[...fontIds].join(', ')})`);
  try {
    validateExpr(s['select'], 'select');
  } catch (x) {
    // A select with only sources / extra_sources is allowed (everything from those sources).
    const sel = s['select'] as Record<string, unknown> | undefined;
    const onlyTop = sel && typeof sel === 'object' && Object.keys(sel).every((k) => ['sources', 'extra_sources', 'include_copies'].includes(k));
    if (!onlyTop) throw e((x as Error).message);
  }
  const routes = s['routes'];
  if (!Array.isArray(routes) || !routes.length) throw e('routes must be a non-empty list');
  const seen = new Set<string>();
  routes.forEach((r, i) => {
    const p = `routes[${i}]`;
    if (typeof r !== 'object' || r === null) throw e(`${p}: not an object`);
    const rr = r as Record<string, unknown>;
    if (typeof rr['path'] !== 'string' || !/^\/([a-z0-9-]+\/|:[a-z]+\/)*$/.test(rr['path'])) throw e(`${p}.path must look like /a/:n/ (lower-case, trailing slash)`);
    if (seen.has(rr['path'])) throw e(`${p}.path ${rr['path']} is listed twice`);
    seen.add(rr['path']);
    const mod = String(rr['module']);
    if (!(MODULES as readonly string[]).includes(mod) && !/^site:[a-z0-9-]+$/.test(mod)) throw e(`${p}.module "${mod}" is not one of ${MODULES.join(', ')} or site:<name>`);
    if (rr['params'] !== undefined && (typeof rr['params'] !== 'object' || rr['params'] === null)) throw e(`${p}.params must be an object`);
    if (rr['title'] !== undefined) bilingual(rr['title'], `${p}.title`);
    if (rr['nav'] !== undefined) bilingual(rr['nav'], `${p}.nav`);
  });
  if (!seen.has('/')) throw e('routes must include "/"');
  if (s['today'] !== undefined && !seen.has(String(s['today']))) throw e(`today "${String(s['today'])}" is not a route path`);
  if (s['progress'] !== undefined) {
    const pr = s['progress'] as Record<string, unknown> | null;
    if (!pr || typeof pr !== 'object' || typeof pr['work'] !== 'string' || !/^work:/.test(pr['work'])) throw e('progress must be {"work": "work:…"}');
  }
  if (s['local_date'] !== undefined && typeof s['local_date'] !== 'boolean') throw e('local_date must be true or false');
  if (s['credit_sources'] !== undefined && !(Array.isArray(s['credit_sources']) && s['credit_sources'].every((x) => ['hm', 'otzer', 'gurari', 'baras', 'zichronos', 'mgourarie', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud'].includes(String(x))))) throw e('credit_sources must list sources (hm, otzer, gurari, baras, zichronos, mgourarie, chasidut, ytchassidus, yoelchazara, mayonei, heichalmonsey, alperowitz, klyne, greenwald, kaplan, dalfin)');
  {
    // A site that names `sources` without every default source says why (docs/minisites/chasidut-default.md).
    const srcs = (s['select'] as Record<string, unknown> | undefined)?.['sources'];
    const drops = Array.isArray(srcs) && srcs.length > 0 && DEFAULT_SOURCES.some((d) => (srcs as unknown[]).includes(d)) && DEFAULT_SOURCES.some((d) => !(srcs as unknown[]).includes(d));
    if (s['sources_note'] !== undefined && (typeof s['sources_note'] !== 'string' || !s['sources_note'].trim())) throw e('sources_note must be a non-empty string');
    if (drops && s['sources_note'] === undefined) throw e(`select.sources leaves out a default source (${DEFAULT_SOURCES.join(', ')}): add sources_note saying why`);
  }
  if (s['speaker'] !== undefined && !Number.isInteger(s['speaker'])) throw e('speaker must be a speaker id');
  if (s['speaker_sites'] !== undefined) throw e('speaker_sites comes from the speaker data (unified/data/overrides/speakers.json sites:<id>), not from site.json');
  if (s['footer_links'] !== undefined) {
    const fl = s['footer_links'];
    if (!Array.isArray(fl) || !fl.length || fl.length > 3) throw e('footer_links must list 1 to 3 links: [{"href": "https://…", "label": {"he": …, "en": …}}]');
    fl.forEach((l, i) => {
      const p = `footer_links[${i}]`;
      if (typeof l !== 'object' || l === null) throw e(`${p}: not an object`);
      const ll = l as Record<string, unknown>;
      const extra = Object.keys(ll).filter((k) => k !== 'href' && k !== 'label');
      if (extra.length) throw e(`${p}: unknown key ${extra.join(', ')} (only href, label)`);
      let u: URL | null = null;
      try {
        u = typeof ll['href'] === 'string' ? new URL(ll['href']) : null;
      } catch {
        u = null;
      }
      if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:') || u.href !== ll['href']) throw e(`${p}.href must be an absolute http(s) URL in normal form (as new URL(href).href writes it: https://host/…, a / after a bare host)`);
      try {
        bilingual(ll['label'], `${p}.label`, 60);
      } catch (x) {
        throw e((x as Error).message);
      }
    });
  }
  if (s['parents'] !== undefined) {
    const pa = s['parents'];
    if (typeof pa !== 'object' || pa === null || Array.isArray(pa)) throw e('parents must be {"/folder/": "/target/"}');
    for (const [k, v] of Object.entries(pa as Record<string, unknown>)) {
      if (!/^\/([a-z0-9-]+\/)+$/.test(k)) throw e(`parents key "${k}" must look like /a/b/ (site-relative folder, trailing slash)`);
      if (typeof v !== 'string' || !/^\/([a-z0-9-]+\/)*(#[a-z0-9-]+)?$/.test(v)) throw e(`parents["${k}"] must be a site-relative path like /calendar/`);
    }
  }
  return j as SiteJson;
}
