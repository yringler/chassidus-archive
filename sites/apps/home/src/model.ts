/**
 * Reads the landing page's inputs and derives everything the templates show. Inputs, and
 * nothing else (docs/concept-landing.md "What it must not become"):
 *
 * - `dist/data/v1/`: `manifest.json` counts, `calendar/luach.json`, and for labels and
 *   links `subjects.json`, `speakers.json`, `clusters.json`, `recordings/index.json`
 *   (the teachers' hours and languages);
 * - the mini-site registry `dist/mini/sites.json`;
 * - `config/site.json` (hosts, names, the interface-language policy).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type {
  Bilingual,
  Cluster,
  LangCode,
  Luach,
  LuachDay,
  Manifest,
  RecordingIndex,
  Registry,
  RegistryEntry,
  SiteConfig,
  Speaker,
  Subject,
} from '@tlt/data/types';
import { BARAS_SPEAKER_ID } from '@tlt/data/types';
import { isYomTov, namedDays } from './holidays';

/** gurari files are speaker 73 (`../gurari/sync.json`, types.ts). */
export const GURARI_SPEAKER_ID = 73;
/** Featured cards shown at most (docs/concept-landing.md#the-mini-site-slot). */
export const MAX_FEATURED = 4;
/** A tagline longer than this fails the build. */
export const MAX_TAGLINE = 90;
/** Days before a yom tov in which the calendar slot shows the `before_yom_tov` entry. */
export const YOM_TOV_WINDOW_DAYS = 14;


export interface InputPaths {
  /** `dist/data/v1/` (or the fixture). */
  data: string;
  /** The mini-site registry. */
  registry: string;
  /** `config/site.json`. */
  config: string;
}

export interface Teacher {
  key: 'gurari' | 'baras';
  name: Bilingual;
  recordings: number;
  hours: number;
  /** Languages of the teacher's files, most first. */
  langs: LangCode[];
  /** Archive path `/teachers/<key>`. */
  path: string;
}

export interface Links {
  calendar: string;
  parsha: string;
  tanya: string | null;
  rambam: string | null;
}

/**
 * The Today strip's deep links into the mini-site collection: the `/<slug>/today` path the
 * collection's Worker redirects to the visitor's day (minisites/src/worker.ts), for each strip
 * cell with a mini-site that is a perfect fit. A key is absent when its site is not in the registry.
 */
export interface TodayMini {
  /** The week's page in `parsha`. */
  parsha?: string;
  /** The day's page in `yomi` (Tanya yomi with the rest of the day's learning). */
  tanya?: string;
  /** The day's page in `rambam`. */
  rambam?: string;
  /** The coming occasion in `moadim` (the named days under the Hebrew date: Rosh Chodesh, Chanukah …). */
  occasion?: string;
}

/** Strip cell → mini-site slug. */
export const TODAY_MINI = { parsha: 'parsha', tanya: 'yomi', rambam: 'rambam', occasion: 'moadim' } as const satisfies Record<keyof TodayMini, string>;

/** One day of the Today strip, as the client reads it from `/data/today/<YYYY-MM>.json`. */
export interface TodayDay {
  /** Hebrew date: [en, he]. */
  hd: [string, string];
  /** Archive path of the day's calendar page, or null. */
  c: string | null;
  /** This week's parsha (diaspora): [en, he, path], or null on a yom tov week. */
  p: [string, string, string] | null;
  /** Today's Tanya Yomi portion: [en, he, path]. */
  t: [string, string, string] | null;
  /** Today's Rambam (one chapter): [en, he, path]; both labels are the Hebrew halachos name (הלכות שחיטה פרק יג). */
  r: [string, string, string] | null;
  /** The day's named days from `@hebcal/core` (Rosh Chodesh, Chanukah, a fast …): [en, he] pairs; omitted when none. */
  n?: [string, string][];
  /** 1 within YOM_TOV_WINDOW_DAYS before a yom tov (the calendar slot shows `before_yom_tov`). */
  y: 0 | 1;
}

/** `/data/today/<YYYY-MM>.json`: `days[d - 1]` is day `d` of the month, null outside the luach. */
export interface TodayMonth {
  m: string;
  days: (TodayDay | null)[];
}

export interface PageModel {
  config: SiteConfig;
  manifest: Manifest;
  build: string;
  counts: {
    recordings: number;
    hours: number;
    speakers: number;
    sources: number;
    /** Recordings on both HM and otzer (tier-A `cross_site` clusters). */
    bothSites: number;
  };
  /** At most four, by rank. */
  featured: RegistryEntry[];
  /** The calendar slot: the `otherwise` entry (shown without JavaScript) and the `before_yom_tov` one. */
  rotate: { otherwise: RegistryEntry | null; beforeYomTov: RegistryEntry | null };
  /** Every site in the registry (the "All collections (N)" link). */
  miniCount: number;
  teachers: Teacher[];
  links: Links;
  mini: TodayMini;
  months: TodayMonth[];
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadModel(p: InputPaths): PageModel {
  const config = readJson<SiteConfig>(p.config);
  const manifest = readJson<Manifest>(join(p.data, 'manifest.json'));
  const registry = readJson<Registry>(p.registry);
  const subjects = readJson<Subject[]>(join(p.data, 'subjects.json'));
  const speakers = readJson<Speaker[]>(join(p.data, 'speakers.json'));
  const clusters = readJson<Cluster[]>(join(p.data, 'clusters.json'));
  const index = readJson<RecordingIndex>(join(p.data, 'recordings/index.json'));
  const luach = readJson<Luach>(join(p.data, 'calendar/luach.json'));
  return deriveModel({ config, manifest, registry, subjects, speakers, clusters, index, luach });
}

export interface RawInputs {
  config: SiteConfig;
  manifest: Manifest;
  registry: Registry;
  subjects: Subject[];
  speakers: Speaker[];
  clusters: Cluster[];
  index: RecordingIndex;
  luach: Luach;
}

export function deriveModel(r: RawInputs): PageModel {
  checkRegistry(r.registry);
  const bySid = new Map(r.subjects.map((s) => [s.sid, s]));
  const c = r.manifest.counts;
  const sources = Object.values(c.by_src).filter((n) => n > 0).length;

  const sites = r.registry.sites;
  const featured = sites
    .filter((s): s is RegistryEntry & { featured: number } => s.featured !== null)
    .sort((a, b) => a.featured - b.featured || a.slug.localeCompare(b.slug))
    .slice(0, MAX_FEATURED);
  const rot = (when: 'before_yom_tov' | 'otherwise') => sites.find((s) => s.rotate?.when === when) ?? null;

  const links: Links = {
    calendar: '/calendar',
    parsha: '/parsha',
    tanya: bySid.get('work:tanya')?.path ?? null,
    rambam: bySid.get('work:rambam')?.path ?? null,
  };

  const slugs = new Set(sites.map((s) => s.slug));
  const mini: TodayMini = {};
  for (const [k, slug] of Object.entries(TODAY_MINI) as [keyof TodayMini, string][]) {
    if (slugs.has(slug)) mini[k] = `/${slug}/today`;
  }

  return {
    config: r.config,
    manifest: r.manifest,
    build: r.manifest.build,
    counts: {
      // The headline rule (data-layer.md#totals: canonical, no teacher duplicates) when the build has it.
      recordings: c.headline?.recordings ?? c.recordings,
      hours: Math.round(c.headline?.hours ?? c.hours),
      speakers: c.speakers,
      sources,
      bothSites: r.clusters.filter((k) => k.kind === 'cross_site').length,
    },
    featured,
    rotate: { otherwise: rot('otherwise'), beforeYomTov: rot('before_yom_tov') },
    miniCount: sites.length,
    teachers: teachers(r),
    links,
    mini,
    months: todayMonths(r.luach, bySid, links),
  };
}

/** The build-time checks of docs/concept-landing.md#the-mini-site-slot. */
export function checkRegistry(reg: Registry): void {
  const errors: string[] = [];
  const slugs = new Set<string>();
  for (const s of reg.sites) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(s.slug)) errors.push(`bad slug ${JSON.stringify(s.slug)}`);
    if (slugs.has(s.slug)) errors.push(`duplicate slug ${s.slug}`);
    slugs.add(s.slug);
    for (const k of ['name', 'tagline'] as const) {
      for (const l of ['en', 'he'] as const) {
        const v = s[k]?.[l];
        if (typeof v !== 'string' || !v.trim()) errors.push(`${s.slug}: ${k}.${l} is missing`);
      }
    }
    for (const l of ['en', 'he'] as const) {
      const v = s.tagline?.[l] ?? '';
      if ([...v].length > MAX_TAGLINE) errors.push(`${s.slug}: tagline.${l} is ${[...v].length} characters (at most ${MAX_TAGLINE})`);
    }
    if (s.featured !== null && !(Number.isInteger(s.featured) && s.featured >= 1)) errors.push(`${s.slug}: featured must be a rank from 1 or null`);
  }
  for (const when of ['before_yom_tov', 'otherwise'] as const) {
    if (reg.sites.filter((s) => s.rotate?.when === when).length > 1) errors.push(`more than one rotate entry for ${when}`);
  }
  if (errors.length) throw new Error(`@tlt/home: the mini-site registry fails its checks:\n  ${errors.join('\n  ')}`);
}

function teachers(r: RawInputs): Teacher[] {
  const sp = new Map(r.speakers.map((s) => [s.id, s]));
  const out: Teacher[] = [];
  for (const [key, id] of [
    ['gurari', GURARI_SPEAKER_ID],
    ['baras', BARAS_SPEAKER_ID],
  ] as const) {
    let secs = 0;
    let n = 0;
    const langs = new Map<LangCode, number>();
    for (let o = 0; o < r.index.n; o++) {
      if (r.index.src[o] !== key) continue;
      n++;
      secs += r.index.d[o] ?? 0;
      const l = r.index.l[o];
      if (l) langs.set(l, (langs.get(l) ?? 0) + 1);
    }
    if (!n) continue;
    const s = sp.get(id);
    out.push({
      key,
      name: { en: s?.name_en ?? (key === 'gurari' ? 'Rabbi Gurari' : 'Rabbi Baras'), he: s?.name_he ?? (key === 'gurari' ? 'הרב גורארי׳' : 'הרב בראס') },
      recordings: r.manifest.counts.by_src[key],
      hours: Math.round(secs / 3600),
      langs: [...langs].sort((a, b) => b[1] - a[1]).map(([l]) => l),
      path: `/teachers/${key}`,
    });
  }
  return out;
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function label(s: Subject | undefined): Bilingual | null {
  if (!s) return null;
  const en = s.label_en ?? s.label_he;
  const he = s.label_he ?? s.label_en;
  return en && he ? { en, he } : null;
}

/** The luach cut into calendar months, keeping only what the Today strip shows. */
export function todayMonths(luach: Luach, bySid: Map<string, Subject>, links: Links): TodayMonth[] {
  const days = luach.days;
  // y: a yom tov day (holidays.ts: hebcal plus the Chassidic yomim tovim) within the next
  // YOM_TOV_WINDOW_DAYS days (today included).
  const ytDates = days.filter((d) => isYomTov(d.d, d.cal, d.events)).map((d) => d.d);
  const beforeYt = (d: string): boolean => {
    const end = addDays(d, YOM_TOV_WINDOW_DAYS);
    return ytDates.some((y) => y >= d && y <= end);
  };
  const reading = (x: LuachDay['learning']['tanya'], fallback: string | null, heOnly = false): [string, string, string] | null => {
    if (!x) return null;
    const path = (x.sids.length ? bySid.get(x.sids[0]!)?.path : undefined) ?? fallback;
    // "Tanya: Likkutei Amarim, 4" → "Likkutei Amarim, 4": the strip's own label already says Tanya.
    // Rambam: the data's Hebrew halachos labels (`halachos[].label_he`) when the build has them.
    const he = x.halachos?.length ? x.halachos.map((h) => h.label_he).join(', ') : x.label.he.replace(/^תניא:\s*/, '');
    // The Rambam is named by its Hebrew halachos in both interface languages (hebcal's English
    // names, "Ritual Slaughter", are not what anyone learning it calls it).
    const en = heOnly ? he : x.label.en.replace(/^Tanya:\s*/, '');
    return path ? [en, he, path] : null;
  };
  const months = new Map<string, TodayMonth>();
  for (const d of days) {
    const m = d.d.slice(0, 7);
    let month = months.get(m);
    if (!month) {
      const len = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
      month = { m, days: Array.from({ length: len }, () => null) };
      months.set(m, month);
    }
    const ps = d.parsha.map((s) => ({ l: label(bySid.get(s)), path: bySid.get(s)?.path ?? null }));
    const parsha: [string, string, string] | null =
      ps.length && ps.every((x) => x.l) && ps[0]!.path
        ? [ps.map((x) => x.l!.en).join('–'), ps.map((x) => x.l!.he).join('־'), ps[0]!.path]
        : null;
    month.days[Number(d.d.slice(8, 10)) - 1] = {
      hd: [d.hd.en, d.hd.he],
      c: bySid.get(d.cal)?.path ?? null,
      p: parsha,
      t: reading(d.learning.tanya, links.tanya),
      r: reading(d.learning.rambam1, links.rambam, true),
      y: beforeYt(d.d) ? 1 : 0,
    };
    const named = namedDays(d.d, d.events);
    if (named.length) month.days[Number(d.d.slice(8, 10)) - 1]!.n = named;
  }
  return [...months.values()];
}
