/**
 * His concept classes: the rows with no `work`, no `cal` and not farbrengens (those are under the
 * sefarim, the year and `/farbrengens/`), by topic (`topics`: topic and tag subjects).
 *   `/inyanim/`          the topics with their counts; a topic of `min` rows or more links to its page,
 *                        smaller topics and rows with no topic are listed in place, by class
 *   `/inyanim/:topic/`   one topic: its classes
 * A row with several topics is filed under the one that holds the most rows of the set (ties: the
 * sid), so every class is in one place and the counts add up.
 * params: min?: 5
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classesOrRuns, closedGroups, classSecs, isFarbrengen, hoursOf, params, SEP, langsLine } from './lib';

interface Topic { sid: string; key: string; rows: RecordingDetail[] }

export function inyanRows(ctx: SiteCtx): RecordingDetail[] {
  return ctx.rows.filter((r) => !r.work.length && !r.cal.length && !isFarbrengen(r));
}

export function topics(ctx: SiteCtx): { list: Topic[]; none: RecordingDetail[] } {
  return ctx.cache('gp:topics', () => {
    const rows = inyanRows(ctx);
    const n = new Map<string, number>();
    for (const r of rows) for (const t of r.topics) n.set(t, (n.get(t) ?? 0) + 1);
    const by = new Map<string, RecordingDetail[]>();
    const none: RecordingDetail[] = [];
    for (const r of rows) {
      const t = [...r.topics].sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0) || a.localeCompare(b))[0];
      if (!t) none.push(r);
      else by.set(t, [...(by.get(t) ?? []), r]);
    }
    const list = [...by.entries()].map(([sid, rs]) => ({ sid, key: ctx.subject(sid)?.slug ?? sid, rows: rs })).sort((a, b) => b.rows.length - a.rows.length || a.sid.localeCompare(b.sid));
    return { list, none };
  });
}


const mod: ModuleDef = {
  name: 'site:inyanim',
  pages(route, ctx) {
    const min = typeof params(route)['min'] === 'number' ? (params(route)['min'] as number) : 5;
    if (!route.path.includes(':topic')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'עניינים', en: 'Topics' }, data: null }];
    return topics(ctx).list.filter((t) => t.rows.length >= min).map((t) => {
      const s = ctx.subject(t.sid);
      return { path: route.path.replace(':topic', t.key), vars: { topic: t.key }, title: { he: s?.label_he ?? t.key, en: s?.label_en ?? s?.label_he ?? t.key }, data: t.sid };
    });
  },
  render(page, route, ctx) {
    const min = typeof params(route)['min'] === 'number' ? (params(route)['min'] as number) : 5;
    const base = route.path.includes(':topic') ? route.path.slice(0, route.path.indexOf(':topic')) : route.path;
    const { list, none } = topics(ctx);
    const big = list.filter((t) => t.rows.length >= min);
    const href = (t: Topic) => `${ctx.base}${base}${t.key}/`;
    if (page.data === null) {
      const all = inyanRows(ctx);
      const doors = big.map((t) => `<li><a href="${esc(href(t))}"><span class="gp-door-t">${ctx.subjectHtml(t.sid)}</span><span class="ms-n">${num(t.rows.length)}${SEP}${num(hoursOf(t.rows))} ${ctx.t('hours')}</span><span class="gp-langs">${langsLine(ctx, t.rows)}</span></a></li>`).join('');
      const small: Sec[] = list.filter((t) => t.rows.length < min).map((t) => ({ id: `t-${ctx.subject(t.sid)?.i ?? 'x'}`, label: `${ctx.subjectHtml(t.sid)} <span class="gp-langs">${langsLine(ctx, t.rows)}</span>`, count: t.rows.length, hours: hoursOf(t.rows), body: classesOrRuns(ctx, t.rows) }));
      if (none.length) small.push({ id: 't-none', label: bi('No topic given', 'בלי נושא'), count: none.length, hours: hoursOf(none), body: classesOrRuns(ctx, none) });
      const smallH = small.length ? `<h2>${bi('Smaller topics', 'נושאים נוספים')}</h2>${closedGroups(small)}` : '';
      return `${pageHead(ctx, ctx.b(page.title), `${langsLine(ctx, all)}${SEP}${ctx.statsHtml(all)}`)}<p class="gp-intro">${bi('Classes on a concept in Chassidus rather than on a sefer or a day, mostly short Hebrew classes of two to four parts. Each class is under its main topic. Holiday classes are under ', 'שיעורים בעניין בחסידות ולא על ספר או יום, רובם שיעורים קצרים בלשון הקודש בשניים עד ארבעה חלקים. כל שיעור מופיע תחת הנושא העיקרי שלו. שיעורים למועדים נמצאים ב')}<a href="${esc(`${ctx.base}/moadim/`)}">${bi('Through the year', 'מועדי השנה')}</a>.</p><ul class="gp-doors gp-doors-s">${doors}</ul>${smallH}`;
    }
    const i = big.findIndex((t) => t.sid === page.data);
    const t = big[i] as Topic;
    const nav = (x: Topic | undefined) => (x ? { href: href(x), label: ctx.subjectHtml(x.sid) } : null);
    return `${pageHead(ctx, ctx.subjectHtml(t.sid), `${langsLine(ctx, t.rows)}${SEP}${ctx.statsHtml(t.rows)}`)}<p class="gp-links"><a href="${esc(`${ctx.base}${base}`)}">${bi('All topics', 'כל הנושאים')}</a></p>${sections(ctx, classSecs(ctx, t.rows), { index: 'auto' })}${prevNext(ctx, nav(big[i - 1]), nav(big[i + 1]))}`;
  },
};
export default mod;
