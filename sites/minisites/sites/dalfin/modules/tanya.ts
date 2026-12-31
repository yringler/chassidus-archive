/**
 * `/tanya/`: his Tanya classes by part, each part with its chapters as cells (`section`), then the few the data gives no
 * part, by month. `/tanya/:part/`: one part, a group per chapter with the chapter's page on the Tanya site.
 * params (index): intro: {he,en}; parts: [{key, work}] in display order; `key` is also the part's path on the Tanya site
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { byPosted, daily, dateLabel, groupBy, intro, list, params, posted } from './lib';

interface Part { key: string; work: string }
const GENERAL = 'general';

function parts(ctx: SiteCtx): Part[] {
  const r = ctx.routes.find((x) => x.module === 'site:tanya' && !x.path.includes(':'));
  return (r ? params(r)['parts'] : []) as Part[];
}
const tanyaRows = (ctx: SiteCtx) => ctx.cache('df:tanya', () => daily(ctx).filter((r) => r.work.includes('work:tanya')).sort(byPosted));
function partRows(ctx: SiteCtx, key: string): RecordingDetail[] {
  const ps = parts(ctx);
  const w = ps.find((p) => p.key === key)?.work;
  return tanyaRows(ctx).filter((r) => (w ? r.work.includes(w) : !ps.some((p) => r.work.includes(p.work))));
}

/** The chapter numbers of a part his classes are on, in the order of the sefer; '' for none given. */
function chapters(ctx: SiteCtx, p: Part): [string, RecordingDetail[]][] {
  const pre = `${p.work.replace('work:', 'sec:')}:`;
  const m = groupBy(partRows(ctx, p.key), (r) => r.section.find((s) => s.startsWith(pre)) ?? '');
  const rank = (s: string) => (s === '' ? 1e9 : (ctx.subject(s)?.ord ?? 1e8));
  return [...m].sort((a, b) => rank(a[0]) - rank(b[0])).map(([s, rs]) => [s, rs]);
}

const GENERAL_LABEL = { en: 'Classes on no one part', he: 'שיעורים שאינם על חלק מסוים' };
/** A section with no number (the title page, the introductions): its cell is a wide one, with its name. */
const named = (ctx: SiteCtx, s: string): boolean => !/^\d+$/.test(ctx.sectionKey(s));

const mod: ModuleDef = {
  name: 'site:tanya',
  pages(route, ctx) {
    if (!route.path.includes(':part')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'תניא', en: 'Tanya' } }];
    const trail = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, { href: `${ctx.base}/tanya/`, label: ctx.b({ en: 'Tanya', he: 'תניא' }) }];
    const one = (key: string, title: { en: string; he: string }) => ({ path: route.path.replace(':part', key), vars: { part: key }, title, data: key, trail });
    return [one(GENERAL, GENERAL_LABEL), ...parts(ctx).map((p) => {
      const s = ctx.subject(p.work);
      if (!s) throw new Error(`dalfin tanya: no subject ${p.work}`);
      return one(p.key, { en: s.label_en ?? s.label_he ?? p.key, he: s.label_he ?? s.label_en ?? p.key });
    })];
  },
  render(page, route, ctx) {
    if (typeof page.data !== 'string') {
      const all = tanyaRows(ctx);
      const gen = partRows(ctx, GENERAL);
      const href = (k: string) => `${ctx.base}/tanya/${k}/`;
      const box = parts(ctx).map((p) => {
        const rows = partRows(ctx, p.key);
        const cells = chapters(ctx, p).filter(([s]) => s).map(([s, rs]) => `<li${named(ctx, s) ? ' class="df-wide"' : ''}><a href="${href(p.key)}#c-${ctx.sectionKey(s)}"><span class="df-ch">${named(ctx, s) ? ctx.subjectHtml(s) : ctx.sectionKey(s)}</span><span class="df-cn" data-n="${rs.length}">${num(rs.length)}</span></a></li>`).join('');
        return `<section class="df-part"><h2><a href="${href(p.key)}">${ctx.subjectHtml(p.work)}</a></h2><p class="df-note">${ctx.statsHtml(rows)}</p><ol class="df-chips">${cells}</ol></section>`;
      }).join('');
      const n = new Set([...gen, ...parts(ctx).flatMap((p) => partRows(ctx, p.key))]).size; // a class on two parts is in both
      if (n !== all.length) throw new Error(`dalfin /tanya/: parts hold ${n} of ${all.length} classes`);
      const g = `<section class="df-part"><h2><a href="${href(GENERAL)}">${ctx.b(GENERAL_LABEL)}</a></h2><p class="df-note">${ctx.statsHtml(gen)}</p><p>${ctx.b({ en: 'Classes on Tanya as a whole, by the month they were posted.', he: 'שיעורים על ספר התניא בכללותו, לפי חודש הפרסום.' })}</p></section>`;
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro(ctx, params(route))}<div class="df-parts">${box}${gen.length ? g : ''}</div>`;
    }
    const p = parts(ctx).find((x) => x.key === page.data);
    const rows = partRows(ctx, page.data);
    const secs: Sec[] = p
      ? chapters(ctx, p).map(([s, rs]) => ({
        id: s ? `c-${ctx.sectionKey(s)}` : 'c-none',
        label: s ? ctx.subjectHtml(s) : ctx.b({ en: 'Chapter not given', he: 'הפרק לא מצוין' }),
        count: rs.length, hours: ctx.stats(rs).h, body: list(ctx, rs),
        ...(s ? { links: `<a href="${esc(`/tanya/${p.key}/${ctx.sectionKey(s)}/`)}">${ctx.b({ en: 'With every teacher, on the Tanya site', he: 'עם כל מגידי השיעור, באתר התניא' })} <span aria-hidden="true">→</span></a>` } : {}),
      }))
      : [...groupBy(rows, (r) => posted(r).slice(0, 7))].map(([m, rs]) => ({ id: `m-${m}`, label: ctx.b(dateLabel(m, 'month')), count: rs.length, hours: ctx.stats(rs).h, body: list(ctx, rs) }));
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}<div data-ms-queue data-ms-marks>${sections(ctx, secs, { closed: true })}</div>`;
  },
};
export default mod;
