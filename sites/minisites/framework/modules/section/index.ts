/**
 * section: one section of a work — its recordings grouped by speaker, then series, in part order.
 * route path has `:n`, the section key (numeric tail, ASCII tail, or subject slug).
 * params: { work: sid (the parent), group?: "speaker" | "series" | "none" }
 */
import type { Subject } from '@tlt/data/types';
import { pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { bigNumber, bySeries, bySpeaker, group, langChips, need, numericTail, rowsUnder, seriesTitle, sortInClass, str } from '../util';

function sections(ctx: SiteCtx, work: string): Subject[] {
  return ctx.cache(`sections:${work}`, () => {
    const s = ctx.subject(work);
    if (!s) throw new Error(`module section: subject ${work} is not in subjects.json`);
    const kids = [...(ctx.model.children.get(s.i) ?? [])];
    kids.sort((a, b) => {
      const na = numericTail(a.sid);
      const nb = numericTail(b.sid);
      if ((na === null) !== (nb === null)) return na === null ? -1 : 1;
      return (na ?? a.ord) - (nb ?? b.ord);
    });
    return kids.filter((k) => rowsUnder(ctx, ctx.rows, k.sid).length > 0);
  });
}

const section: ModuleDef = {
  name: 'section',
  pages(route, ctx) {
    const work = need(route.params ?? {}, 'work', 'section');
    if (!route.path.includes(':n')) throw new Error(`module section: path ${route.path} needs :n`);
    return sections(ctx, work).map((s) => ({
      path: route.path.replace(':n', ctx.sectionKey(s.sid)),
      vars: { n: ctx.sectionKey(s.sid) },
      title: { he: s.label_he ?? s.sid, en: s.label_en ?? s.label_he ?? s.sid },
      data: s.sid,
    }));
  },
  render(page, route, ctx) {
    const p = route.params ?? {};
    const work = need(p, 'work', 'section');
    const sid = page.data as string;
    const rows = rowsUnder(ctx, ctx.rows, sid);
    const mode = str(p, 'group') ?? 'speaker';
    const sibs = sections(ctx, work);
    const i = sibs.findIndex((s) => s.sid === sid);
    const link = (s: Subject | undefined) =>
      s ? { href: ctx.base + route.path.replace(':n', ctx.sectionKey(s.sid)), label: ctx.subjectHtml(s.sid) } : null;
    const n = numericTail(sid);
    const head = pageHead(ctx, `${n !== null ? `<span class="ms-bignum">${bigNumber(n, sid)}</span> ` : ''}${ctx.subjectHtml(sid)}`, ctx.statsHtml(rows, true));
    let body = '';
    if (mode === 'none') body = ctx.list(sortInClass(rows));
    else if (mode === 'series') body = bySeries(rows).map(([id, rs]) => group(id && ctx.model.series.get(id) ? seriesTitle(ctx, ctx.model.series.get(id)!) : ctx.t('other'), ctx.list(sortInClass(rs)), { count: rs.length })).join('');
    else
      body = bySpeaker(rows)
        .map(([sp, rs]) => {
          const ser = bySeries(rs);
          const inner = ser.length > 1
            ? ser.map(([id, xs]) => `<div class="ms-sub"><h3 class="ms-subhead">${id && ctx.model.series.get(id) ? seriesTitle(ctx, ctx.model.series.get(id)!) : ctx.t('other')}</h3>${ctx.list(sortInClass(xs), { toolbar: false })}</div>`).join('')
            : ctx.list(sortInClass(rs), { toolbar: false });
          return group(ctx.speakerHtml(sp), inner, { count: rs.length, cls: 'ms-group-sp' });
        })
        .join('');
    return `${head}${langChips(ctx, rows)}<div class="ms-groups" data-ms-queue data-ms-filterable>${rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${body}</div>${prevNext(ctx, link(sibs[i - 1]), link(sibs[i + 1]))}`;
  },
};

export default section;
