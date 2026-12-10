/**
 * today: resolves a Hebrew date, a week's parsha or an occasion to content cards.
 * params:
 *   by?: "day" (default; path var :cal = MM-DD) | "parsha" (:parsha) | "occasion" (:occ)
 *   cards: [{ key, title: {he,en}, where?: expr,
 *             match?: "day" | "parsha" | "occasion" | "learning:tanya" | "learning:rambam1" | "learning:rambam3",
 *             group?: "l" | "year" | "none", langs?: ["yi","en"], color?: "#rrggbb" }]
 *   (match defaults to the page kind: day → rows carrying the day's cal sid)
 * A route of this module without a path var is the "today" page: it shows the day the
 * visitor is on, looked up in /<slug>/_/data/today.json (no Hebrew date is computed in the browser).
 */
import type { Bilingual, RecordingDetail, Sid } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { esc, pageHead, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { occasionSids, type DayCopy } from '../../../build/derive';
import { STRINGS } from '../../shared/i18n';
import { calOrder, dayHtml, langChips, sortInClass, str, yearNum, type Params } from '../util';
import { hebYear } from '../course/index';

interface Card { key: string; title: Bilingual; where?: unknown; match?: string; group?: string; langs?: ('he' | 'yi' | 'en')[]; color?: string }
type Kind = 'day' | 'parsha' | 'occasion';
const VAR: Record<Kind, string> = { day: ':cal', parsha: ':parsha', occasion: ':occ' };

function kindOf(p: Params): Kind {
  const by = str(p, 'by') ?? 'day';
  if (by !== 'day' && by !== 'parsha' && by !== 'occasion') throw new Error('module today: params.by must be day, parsha or occasion');
  return by;
}

/** Every value the page var takes, in calendar order: sids. */
export function todayKeys(ctx: SiteCtx, kind: Kind): Sid[] {
  return ctx.cache(`todaykeys:${kind}`, () => {
    if (kind === 'day') {
      const s = new Set<string>();
      for (const d of ctx.days) s.add(d.cal);
      for (const x of ctx.model.subjects) if (/^cal:\d\d-\d\d$/.test(x.sid)) s.add(x.sid);
      return [...s].sort((a, b) => calOrder(a) - calOrder(b));
    }
    if (kind === 'parsha') {
      return ctx.model.subjects.filter((x) => x.facet === 'parsha').sort((a, b) => {
        const ca = a.parent !== null ? (ctx.model.subjects[a.parent]?.ord ?? 0) : 0;
        const cb = b.parent !== null ? (ctx.model.subjects[b.parent]?.ord ?? 0) : 0;
        return ca - cb || a.ord - b.ord;
      }).map((x) => x.sid);
    }
    return [...occasionSids(ctx.model, ctx.site.occasion_min ?? 5)].sort((a, b) => calOrder(a) - calOrder(b));
  });
}

export function keyOf(ctx: SiteCtx, kind: Kind, sid: Sid): string {
  return kind === 'day' ? sid.slice(4) : ctx.sectionKey(sid);
}

/** The day a page stands for (first luach day with that sid), for learning portions and the leap flag. */
function occurrence(ctx: SiteCtx, kind: Kind, sid: Sid): DayCopy | undefined {
  if (kind === 'day') return ctx.days.find((d) => d.cal === sid);
  if (kind === 'parsha') return ctx.days.find((d) => d.parsha.includes(sid));
  return ctx.days.find((d) => d.cal === sid || d.named.includes(sid));
}

function cardRows(ctx: SiteCtx, c: Card, kind: Kind, sid: Sid, occ: DayCopy | undefined): { rows: RecordingDetail[]; label: Bilingual | null } {
  const base = ctx.filter(ctx.rows, c.where);
  const m = c.match ?? kind;
  if (m.startsWith('learning:')) {
    const cyc = m.slice(9) as 'tanya' | 'rambam1' | 'rambam3';
    const day = occ ? ctx.model.luach.days.find((d) => d.d === occ.d) : undefined;
    const reading = day?.learning[cyc] ?? null;
    if (!reading) return { rows: [], label: null };
    const set = new Set(reading.sids);
    return { rows: base.filter((r) => r.section.some((s) => set.has(s))), label: reading.label };
  }
  if (m === 'parsha') return { rows: base.filter((r) => r.parsha.includes(sid)), label: null };
  return { rows: base.filter((r) => r.cal.includes(sid)), label: null };
}

function renderCard(ctx: SiteCtx, c: Card, rows: RecordingDetail[], label: Bilingual | null, occ: DayCopy | undefined): string {
  const cyc = ctx.env.cycle;
  const leap = occ?.leap ?? false;
  const x = (r: RecordingDetail): [string, string] | null => {
    const parts: [string, string][] = [];
    const cy = cyc?.get(r.id);
    if (cy) parts.push(cy === 'leap' ? [...STRINGS.leapYear] : [...STRINGS.regularYear]);
    const y = yearNum(r.year[0] ?? '');
    if (c.group === 'year' && y) parts.push([String(y), hebYear(y)]);
    return parts.length ? [parts.map((p) => p[0]).join(' · '), parts.map((p) => p[1]).join(' · ')] : null;
  };
  const sorted = sortInClass(rows).sort((a, b) => {
    const ca = cyc?.get(a.id);
    const cb = cyc?.get(b.id);
    const wa = ca ? ((ca === 'leap') === leap ? 0 : 1) : 0;
    const wb = cb ? ((cb === 'leap') === leap ? 0 : 1) : 0;
    if (wa !== wb) return wa - wb;
    if (c.group === 'year') return (yearNum(a.year[0] ?? '') ?? 0) - (yearNum(b.year[0] ?? '') ?? 0);
    return 0;
  });
  let body = '';
  const missing: string[] = [];
  if (c.group === 'l' || c.langs) {
    const langs = c.langs ?? (['he', 'yi', 'en'] as const).filter((l) => sorted.some((r) => r.l === l));
    for (const l of langs) {
      const rs = sorted.filter((r) => r.l === l);
      if (rs.length) body += `<div class="ms-sub" data-l-group="${l}"><h3 class="ms-subhead">${ctx.t(l)}</h3>${ctx.list(rs, { x, toolbar: false })}</div>`;
      else missing.push(`${ctx.t(l)}: ${ctx.t('missing')}`);
    }
    const rest = sorted.filter((r) => !langs.includes(r.l as 'he'));
    if (rest.length) body += ctx.list(rest, { x, toolbar: false });
  } else body = ctx.list(sorted, { x, toolbar: false });
  if (!body && !missing.length) return '';
  const color = c.color && /^#[0-9a-f]{6}$/i.test(c.color) ? ` style="--cycle-color:${c.color}"` : '';
  const lab = label ? `<p class="ms-card-sub">${ctx.b(label)}</p>` : '';
  const miss = missing.length ? `<p class="ms-missing">${missing.join(' · ')}</p>` : '';
  return `<section class="ms-card cycle" data-card="${esc(c.key)}"${color}><h2>${ctx.b(c.title)}</h2>${lab}${body}${miss}</section>`;
}

const today: ModuleDef = {
  name: 'today',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const kind = kindOf(p);
    if (!Array.isArray(p['cards']) || !p['cards'].length) throw new Error('module today: params.cards must list at least one card');
    const v = VAR[kind];
    if (!route.path.includes(':')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'היום', en: 'Today' }, data: null }];
    if (!route.path.includes(v)) throw new Error(`module today: by=${kind} needs ${v} in the path`);
    const out: PageSpec[] = [];
    for (const sid of todayKeys(ctx, kind)) {
      const occ = occurrence(ctx, kind, sid);
      const any = (p['cards'] as Card[]).some((c) => cardRows(ctx, c, kind, sid, occ).rows.length > 0);
      if (!any && kind !== 'day') continue;
      if (!any && !occ) continue;
      const k = keyOf(ctx, kind, sid);
      const s = ctx.subject(sid);
      const title = s ? { he: s.label_he ?? sid, en: s.label_en ?? s.label_he ?? sid } : { he: occ?.hd.he.replace(/\s+\S+$/, '') ?? sid, en: occ?.hd.en.replace(/\s+\d+$/, '') ?? sid };
      out.push({ path: route.path.replace(v, k), vars: { [v.slice(1)]: k }, title, data: sid });
    }
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const kind = kindOf(p);
    const cards = p['cards'] as Card[];
    if (page.data === null) {
      return `${pageHead(ctx, ctx.t('today'))}<div class="ms-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"><p class="ms-today-wait">${ctx.t('loadingToday')}</p><p><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${ctx.t('openToday')}</a></p></div>`;
    }
    const sid = page.data as Sid;
    const occ = occurrence(ctx, kind, sid);
    const all: RecordingDetail[] = [];
    const body = cards.map((c) => {
      const { rows, label } = cardRows(ctx, c, kind, sid, occ);
      all.push(...rows);
      return renderCard(ctx, c, rows, label, occ);
    }).join('');
    const title = kind === 'day' ? dayHtml(ctx, sid) : ctx.subjectHtml(sid);
    const sub = occ ? `<span dir="auto">${ctx.b(occ.hd)}</span>` : '';
    const keys = todayKeys(ctx, kind);
    const i = keys.indexOf(sid);
    const nb = (j: number) => {
      const s = keys[j];
      if (!s) return null;
      const href = ctx.href('today', (q) => (str(q, 'by') ?? 'day') === kind, { [VAR[kind].slice(1)]: keyOf(ctx, kind, s) });
      return href ? { href, label: kind === 'day' ? dayHtml(ctx, s) : ctx.subjectHtml(s) } : null;
    };
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-btn-big ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const content = body
      ? `${playAll}${langChips(ctx, all)}<div class="ms-cards" data-ms-filterable>${body}</div>`
      : `<p class="ms-missing">${ctx.t('nothingToday')}</p>`;
    return `<div data-ms-today-content data-ms-queue>${pageHead(ctx, title, sub)}${content}</div>${prevNext(ctx, nb(i - 1), nb(i + 1))}`;
  },
};
export default today;

/** For the Worker: the site path for each luach day, following the route the site's `today` names. */
export function todayTargets(ctx: SiteCtx, route: RouteConfig, exists: Set<string>): string[] {
  const kindVar = route.path.includes(':cal') ? 'day' : route.path.includes(':parsha') ? 'parsha' : route.path.includes(':occ') ? 'occasion' : null;
  return ctx.days.map((d, i) => {
    for (let j = i; j < Math.min(ctx.days.length, i + 60); j++) {
      const day = ctx.days[j] as DayCopy;
      let path: string | null = null;
      if (kindVar === 'day') path = route.path.replace(':cal', day.cal.slice(4));
      else if (kindVar === 'parsha' && day.parsha[0]) path = route.path.replace(':parsha', ctx.sectionKey(day.parsha[0]));
      else if (kindVar === 'occasion' && day.next_occ) path = route.path.replace(':occ', keyOf(ctx, 'occasion', day.next_occ.sid));
      else if (kindVar === null) path = route.path;
      if (path && exists.has(path)) return ctx.base + path;
    }
    return `${ctx.base}/`;
  });
}
