/**
 * The `Ctx` implementation (contract.ts): escaping, bilingual strings, entity links, chips,
 * recording rows and the page layout. Pure functions of the model and the built asset names.
 */
import type { Facet, RecordingDetail, Series, Sid, Subject, SubjectIndex } from '@tlt/data/types';
import { notesSettingHtml } from '@tlt/ui/notes-setting';
import { otzerTermHasPage, type ChipOptions, type Crumb, type Ctx, type Entity, type Model, type PageSpec, type RecordingRowOptions, type SeriesTitleWithin } from './contract';
import { esc, isHebrew, jsonScript, plain } from './html';
import { FACET_NAMES, LANG_NAMES, S, type StringKey } from './strings';

export interface CtxAssets {
  /** Asset name → URL (`archive.css` → `/assets/archive.3f9c1a2b4d.css`). */
  urls: ReadonlyMap<string, string>;
  /** The inline language script. */
  snippet: string;
  /** Classes of `<html>` (the Web Awesome theme and the archive identity). */
  htmlClass: string;
  /** Inline SVG of a local icon, or `''`. */
  icon(name: string): string;
  /** The language switch markup (@tlt/ui `langSwitchHtml`). */
  langSwitch: string;
}

const NAV: { key: StringKey; href: string }[] = [
  { key: 'speakers', href: '/speakers' },
  { key: 'seforim', href: '/seforim' },
  { key: 'calendar', href: '/calendar' },
  { key: 'topics', href: '/topics' },
  { key: 'series', href: '/series' },
  { key: 'sources', href: '/sources' },
  { key: 'search', href: '/search' },
];

/** Index page of each facet, for breadcrumbs. */
const FACET_ROOT: Record<Facet, { key: StringKey; href: string }> = {
  rebbe: { key: 'seforim', href: '/seforim' },
  work: { key: 'seforim', href: '/seforim' },
  section: { key: 'seforim', href: '/seforim' },
  piece: { key: 'seforim', href: '/seforim' },
  chumash: { key: 'parsha', href: '/parsha' },
  parsha: { key: 'parsha', href: '/parsha' },
  calendar: { key: 'calendar', href: '/calendar' },
  year: { key: 'years', href: '/years' },
  genre: { key: 'topics', href: '/topics' },
  topic: { key: 'topics', href: '/topics' },
  tag: { key: 'topics', href: '/topics' },
  person: { key: 'people', href: '/people' },
};

/** Chip groups of a recording, in the order concept-static.md lists them. */
const CHIP_GROUPS: { facet: Facet; get: (r: RecordingDetail) => readonly Sid[] }[] = [
  { facet: 'rebbe', get: (r) => r.rebbe },
  { facet: 'work', get: (r) => r.work },
  { facet: 'section', get: (r) => r.section },
  { facet: 'piece', get: (r) => (r.piece_sid ? [r.piece_sid] : []) },
  { facet: 'parsha', get: (r) => r.parsha },
  { facet: 'calendar', get: (r) => r.cal },
  { facet: 'year', get: (r) => r.year },
  { facet: 'genre', get: (r) => r.genre },
  { facet: 'topic', get: (r) => r.topics },
  { facet: 'person', get: (r) => r.persons },
];

const isRecording = (e: Entity): e is RecordingDetail => 'o' in e && 'title' in e;

export function createCtx(model: Model, assets: CtxAssets): Ctx {
  const site = model.site;
  const archiveHost = site.sites.archive.host;
  // Both chrome sets in short custom elements (page.css shows one by html[data-ui]); the shown
  // set always matches html[lang], so neither needs its own lang attribute.
  const ui = (en: string, he: string): string => `<t-e>${en}</t-e><t-h>${he}</t-h>`;
  const u = (k: StringKey): string => ui(...S[k]);
  const langOf = (s: string, lang?: string | null): string | null => (lang ? lang : isHebrew(s) ? 'he' : /[A-Za-z]/.test(s) ? 'en' : null);
  const text = (s: string | null | undefined, lang?: string | null): string => {
    if (s === null || s === undefined || s === '') return '';
    const l = langOf(s, lang && (lang === 'en') !== isHebrew(s) ? lang : null);
    return `<bdi${l === 'he' || l === 'yi' ? ` lang="${l}"` : ''}>${esc(s)}</bdi>`;
  };
  const name = (he: string | null | undefined, en: string | null | undefined): string => {
    if (he && en && he !== en)
      return `<span class="nm"><bdi>${esc(en)}</bdi><bdi lang="he">${esc(he)}</bdi></span>`;
    return text(en || he);
  };
  const pick = (he: string | null | undefined, en: string | null | undefined): string => {
    if (he && en && he !== en) return `<t-e>${esc(en)}</t-e><t-h>${esc(he)}</t-h>`;
    return text(en || he);
  };
  const count = (n: number): string => n.toLocaleString('en-US');
  const duration = (s: number | null | undefined): string => {
    if (s === null || s === undefined) return '';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    const pad = (x: number) => String(x).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
  };

  const href = (e: Entity): string | null => {
    if (isRecording(e)) return `/r/${e.id}`;
    if ('is_person' in e) return e.path;
    if ('facet' in e && 'slug' in e) return e.path;
    if ('label_parts' in e) return e.path;
    if ('uid' in e) return e.path;
    if ('owner' in e) return model.subject(e.sid)?.path ?? null;
    if ('taxonomy' in e) return otzerTermHasPage(e) ? `/sources/otzer/${e.id}` : null;
    // HM category: a node with children has a source-tree page; a leaf that is a class has /c/<id>.
    if (model.hmChildren(e.id).length) return `/sources/hm/${e.id}`;
    return model.unit(e.id)?.path ?? null;
  };

  // A series' title reads its fields (`name`, `lang`, typed `segments`), never its label text.
  const seriesTitle = (s: Series, within: SeriesTitleWithin = {}): string => {
    const sp = model.speaker(s.speaker_id);
    const dropWork = within.work !== undefined && within.work === s.work;
    const dropSpeaker = within.speaker !== undefined && within.speaker === s.speaker_id;
    if (s.src === 'otzer' && s.kind === 'series') {
      const work = model.subject(s.work);
      const ln = s.lang ? LANG_NAMES[s.lang] : undefined;
      const lang = ln ? ui(ln[0], ln[1]) : '';
      const parts: string[] = [];
      if (!dropWork) parts.push(work ? pick(work.label_he, work.label_en) : text(s.name ?? s.label));
      if (sp && !dropSpeaker) parts.push(pick(sp.name_he, sp.name_en));
      const lead = parts.join(' — ');
      return lead ? lead + (lang ? ` (${lang})` : '') : lang;
    }
    // A teacher folder keeps its `name` (own and parent folder) in every context: its parent folder is
    // often the collection (language, venue), which tells two copies of a course apart.
    // HM: within a work or a speaker, the typed path below the work's category, without the speaker's.
    const segs = s.segments;
    if (segs && (dropWork || dropSpeaker)) {
      let p = segs;
      if (dropWork) {
        const k = p.findLastIndex((x) => x.seg === 'work');
        if (k >= 0) p = p.slice(k + 1);
      }
      if (dropSpeaker) p = p.filter((x) => x.seg !== 'speaker');
      return p
        .slice(-2)
        .map((x) => text(x.label))
        .join(' / ');
    }
    return text(s.name || s.label);
  };

  const label = (e: Entity): string => {
    if (isRecording(e)) return e.title ? text(e.title, e.l) : ui('Untitled', 'ללא כותרת');
    if ('is_person' in e) return name(e.name_he, e.name_en) || esc(`#${e.id}`);
    if ('facet' in e && 'slug' in e) return pick(e.label_he, e.label_en) || esc(e.sid);
    if ('label_parts' in e) return seriesTitle(e);
    if ('uid' in e) return text(e.title);
    if ('owner' in e) return text(e.label_he) || esc(e.sid);
    return text(e.title);
  };

  const link = (e: Entity, html?: string): string => {
    const h = href(e);
    const l = html ?? label(e);
    return h ? `<a href="${esc(h)}">${l}</a>` : l;
  };

  const crumbs = (s: Subject): Crumb[] => {
    const root = FACET_ROOT[s.facet];
    const chain = model.ancestors(s.i);
    return [
      { label: u(root.key), href: root.href, name: S[root.key][0] },
      ...chain.map((a, k) => ({
        label: pick(a.label_he, a.label_en) || esc(a.sid),
        name: a.label_en ?? a.label_he ?? a.sid,
        ...(k < chain.length - 1 ? { href: a.path } : {}),
      })),
    ];
  };

  const chip = (sid: Sid | SubjectIndex, opts?: ChipOptions): string => {
    const s = model.subject(sid);
    if (!s) return '';
    let pre = '';
    if (s.facet === 'calendar' && opts?.roles) {
      const role = opts.roles[s.sid];
      if (role === 'occasion') pre = ui('for ', 'ל');
      else if (role === 'delivered') pre = ui('said on ', 'נאמר ב');
      else if (role === 'both') pre = ui('for and said on ', 'ל ונאמר ב');
    } else if (s.facet === 'year') pre = ui('text of ', 'טקסט משנת ');
    return `<li><a class="chip" href="${esc(s.path)}">${pre}${pick(s.label_he, s.label_en) || esc(s.sid)}</a></li>`;
  };

  const chips = (of: RecordingDetail | readonly (Sid | SubjectIndex)[], opts?: ChipOptions): string => {
    if (Array.isArray(of)) {
      const li = (of as readonly (Sid | SubjectIndex)[]).map((x) => chip(x, opts)).join('');
      return li ? `<ul class="chips">${li}</ul>` : '';
    }
    const r = of as RecordingDetail;
    const o = { roles: r.cal_role, ...opts };
    if (opts?.grouped === false) return chips(CHIP_GROUPS.flatMap((g) => g.get(r)), o);
    const groups = CHIP_GROUPS.map((g) => {
      const li = g.get(r).map((x) => chip(x, o)).join('');
      return li ? `<div><dt>${ui(...FACET_NAMES[g.facet])}</dt><dd><ul class="chips">${li}</ul></dd></div>` : '';
    }).join('');
    return groups ? `<dl class="facets">${groups}</dl>` : '';
  };

  const recordingRow = (x: number | RecordingDetail, opts: RecordingRowOptions = {}): string => {
    const r = typeof x === 'number' ? model.rows[x] : x;
    if (!r) return '';
    const meta: string[] = [];
    const lead = opts.lead ?? (r.part_no !== null ? `${u('part')} ${r.part_no}` : '');
    if (opts.speaker !== false) {
      const sp = model.speaker(r.speaker_id);
      if (sp) meta.push(pick(sp.name_he, sp.name_en));
    }
    if (r.duration_s !== null) meta.push(duration(r.duration_s));
    if (opts.copies !== false && r.cluster && r.canonical && r.cluster.members.length > 1)
      meta.push(`<span class="rec-copies">${r.cluster.members.length} ${u('copies')}</span>`);
    return (
      `<li class="rec"${opts.current ? ' aria-current="true"' : ''} ${r.speaker_id !== null ? ` data-sp="${r.speaker_id}"${r.rebbe_speaks ? ' data-rebbe' : ''}` : ''}${r.l ? ` data-l="${r.l}"` : ''}${r.duration_s !== null ? ` data-d="${r.duration_s}"` : ''}>` +
      (lead ? `<span class="rec-lead">${lead}</span> ` : '') +
      `<a href="/r/${esc(r.id)}">${label(r)}</a>` +
      (meta.length ? ` <span class="rec-meta">${meta.join(' · ')}</span>` : '') +
      `</li>`
    );
  };

  const asset = (n: string): string => {
    const url = assets.urls.get(n);
    if (!url) throw new Error(`archive: unknown asset ${n}`);
    return url;
  };
  const abs = (path: string): string => `https://${archiveHost}${path}`;
  const explore = (path = '/'): string => `https://${site.sites.explore.host}${path}`;

  const layout = (p: PageSpec): string => {
    const home = site.sites.home;
    const crumbs: Crumb[] = p.path === '/' || !p.crumbs?.length ? [] : [{ label: u('home'), href: '/', name: S.home[0] }, ...p.crumbs];
    const ld: object[] = [...(p.jsonLd ?? [])];
    if (crumbs.length)
      ld.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: c.name ?? plain(c.label),
          ...(c.href ? { item: abs(c.href) } : {}),
        })),
      });
    const scripts = [...(assets.urls.has('boot.js') ? ['boot.js'] : []), ...(p.scripts ?? [])]
      .map((s) => (s.endsWith('?') ? assets.urls.get(s.slice(0, -1)) : asset(s)))
      .filter((s): s is string => !!s)
      .map((s) => `<script type="module" src="${esc(s)}"></script>`)
      .join('');
    const navItems = NAV.map(
      (n) => `<li><a href="${n.href}"${p.path === n.href || p.path.startsWith(n.href + '/') ? ' aria-current="page"' : ''}>${u(n.key)}</a></li>`,
    ).join('');
    const crumbHtml = crumbs.length
      ? `<nav class="crumbs" id="crumbs" data-swap aria-label="Breadcrumb" data-he-label="נתיב"><ol>` +
        crumbs.map((c) => `<li>${c.href ? `<a href="${esc(c.href)}">${c.label}</a>` : `<span aria-current="page">${c.label}</span>`}</li>`).join('') +
        `</ol></nav>`
      : `<nav class="crumbs" id="crumbs" data-swap hidden aria-label="Breadcrumb"></nav>`;
    // Nothing here may change from data alone (no build id, no date): a deploy uploads every file whose bytes changed.
    return (
      `<!DOCTYPE html>\n<html lang="en" dir="ltr" data-ui="en" class="${esc(assets.htmlClass)}">` +
      `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<script src="${esc(asset('lang.js'))}"></script>` +
      `<title>${esc(p.title)}${p.path === '/' ? '' : ` · ${esc(home.name.en)}`}</title>` +
      `<link rel="stylesheet" href="${esc(asset('archive.css'))}">` +
      `<link rel="canonical" href="${esc(abs(p.canonical ?? p.path))}">` +
      (p.description ? `<meta name="description" content="${esc(p.description)}">` : '') +
      (p.noindex ? `<meta name="robots" content="noindex">` : '') +
      `<link rel="icon" href="${esc(asset('favicon.svg'))}" type="image/svg+xml">` +
      scripts +
      ld.map((x) => `<script type="application/ld+json">${jsonScript(x)}</script>`).join('') +
      `</head><body class="${esc(['shiurim-archive-page', p.bodyClass].filter(Boolean).join(' '))}">` +
      `<a class="skip vh" href="#main">${u('skip')}</a>` +
      `<header class="site-head"><div class="site-bar">` +
      `<a class="site-name" href="/">${ui(esc(home.name.en), esc(home.name.he))}</a>` +
      `<form class="site-search" action="/search" method="get" role="search" data-search-box>` +
      `<label class="vh" for="site-q">${u('searchPlaceholder')}</label>` +
      `<input id="site-q" type="search" name="q" dir="auto" autocomplete="off" placeholder="${S.searchPlaceholder[0]}…" data-ph-he="${S.searchPlaceholder[1]}…">` +
      `<button type="submit">${u('search')}</button></form>` +
      assets.langSwitch +
      `</div><nav class="site-nav" aria-labelledby="nav-h"><span id="nav-h" class="vh">${u('menu')}</span><ul>${navItems}</ul></nav></header>` +
      crumbHtml +
      `<main id="main">${p.main}</main>` +
      `<footer class="site-foot"><ul>` +
      `<li><a href="/about">${u('about')}</a></li><li><a href="/about/data">${u('data')}</a></li><li><a href="/about/credits">${u('credits')}</a></li><li><a href="/about/privacy">${u('privacy')}</a></li>` +
      `<li><a href="https://${esc(site.sites.mini.host)}/study-aids/">${u('studyAids')}</a></li>` +
      `<li><a id="explore-link" data-swap href="${esc(explore(p.explore))}">${u('exploreThis')}</a></li>` +
      `<li><a href="https://${esc(home.host)}/">${ui(esc(home.name.en), esc(home.name.he))}</a></li>` +
      `</ul><p class="foot-ai">${notesSettingHtml()}</p></footer>` +
      `</body></html>\n`
    );
  };

  return {
    esc,
    ui,
    text,
    name,
    pick,
    href,
    label,
    link,
    crumbs,
    chips,
    recordingRow,
    seriesTitle,
    duration,
    count,
    hours: (h: number) => `${h.toLocaleString('en-US')} ${u('hoursUnit')}`,
    asset,
    abs,
    explore,
    layout,
  };
}

export { LANG_NAMES };
