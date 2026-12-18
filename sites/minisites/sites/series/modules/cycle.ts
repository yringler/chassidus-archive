/**
 * series' cycle pages (`/cycle/:cycle/`, docs/minisites/series.md "Replan 2026-12", decision 4): one
 * teacher's yearly passes through one work, one rail with a station per year (the year, its
 * classes and hours, the chapters it reached, the visitor's heard count), each linking to the
 * pass's course page; the teacher's other cycles beside it.
 *
 * Fields: `pass.cycle` (which passes form the cycle), `pass.year`, `pass.work`, `section` (the
 * chapters a pass reached: the work's child sections a row of the pass is under), `speaker_id`,
 * `duration_s`. `pass.key` is never split; the URL segment is `pass.cycle` slugged (lib.ts cycleSlug).
 * params: own?: [{speaker, works, href, label, year_href?, year_label?}]: the teacher's own site's page for
 *   the cycle (`href`); course.ts links a pass to `year_href` with `:year` filled from `pass.year`.
 */
import type { Subject } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import {
  allCycles, avgMin, courseById, courseHref, courseLabel, cycleYears, hoursHtml, langHtml, link, scriptTag, seferHref, speakerLink, t2, T, teacherHref, yearHtml, type Course,
} from './lib';

interface Own { speaker: number; works: string[]; href: string; label: { en: string; he: string } }
const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** The work's chapters (its child sections) and how many of them the pass has a class under. */
function reach(ctx: SiteCtx, c: Course): { have: number; of: number } {
  const w = c.work ? ctx.subject(c.work) : undefined;
  const kids: Subject[] = w ? (ctx.model.children.get(w.i) ?? []).filter((k) => k.facet === 'section') : [];
  const on = new Set(c.rows.flatMap((r) => r.section));
  return { have: kids.filter((k) => on.has(k.sid)).length, of: kids.length };
}

function title(ctx: SiteCtx, y: Course): { en: string; he: string } {
  const l = courseLabel(ctx, y);
  const sp = y.speaker !== null ? ctx.model.speakers.get(y.speaker) : undefined;
  return { en: `${l.plain.en}${sp?.name_en ? ` · ${sp.name_en}` : ''}`, he: `${l.plain.he}${sp?.name_he ? ` · ${sp.name_he}` : ''}` };
}

const cycle: ModuleDef = {
  name: 'site:cycle',
  pages(route, ctx): PageSpec[] {
    if (!route.path.includes(':cycle')) throw new Error('site:cycle needs :cycle in the path');
    return allCycles(ctx).map((y) => {
      const slug = y.id.slice(2);
      const th = teacherHref(ctx, y.speaker);
      return {
        path: route.path.replace(':cycle', slug), vars: { cycle: slug }, title: title(ctx, y), data: y.id,
        trail: [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, ...(th ? [{ href: th, label: ctx.speakerHtml(y.speaker) }] : [])],
        crumb: `${y.work ? `${ctx.subjectHtml(y.work)}${sep}` : ''}${ctx.b({ en: 'Yearly cycle', he: 'מחזור שנתי' })}`,
      };
    });
  },
  render(page, route, ctx) {
    const y = courseById(ctx, page.data as string) as Course;
    const [a, z] = cycleYears(y);
    const sefer = y.work ? link(seferHref(ctx, y.work), ctx.subjectHtml(y.work)) : '';
    const h1 = `${y.work ? ctx.subjectHtml(y.work) : ''}${sep}${ctx.b({ en: 'Yearly cycle', he: 'מחזור שנתי' })}`;
    const meta = [`<span class="sr-kind">${ctx.b({ en: 'Yearly cycle', he: 'מחזור שנתי' })}</span>`, speakerLink(ctx, y.speaker), sefer, langHtml(ctx, y.l)].filter(Boolean).join(sep);
    const head = pageHead(ctx, h1, meta).replace('<header class="ms-pagehead">', '<header class="ms-pagehead sr-head">');
    const stats = `<span class="num">${num(y.passes.length)}</span> ${ctx.b({ en: 'passes', he: 'מחזורים' })}, ${yearHtml(a)}–${yearHtml(z)}${sep}<span class="num">${num(y.rows.length)}</span> ${t2(T.classes)}${sep}${hoursHtml(y.seconds)} ${ctx.t('hours')}${sep}<span class="num">${num(avgMin(y))}</span> ${ctx.t('minutes')} ${t2(T.avg)}`;
    const allIds = ctx.shard(`ids-${y.id}`, y.rows.map((r) => r.id));
    const progress = `<div class="sr-progress" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(allIds)}"><progress max="${y.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(y.rows.length)} ${ctx.t('heard')}</span></div></div>`;
    const intro = `<p class="sr-intro">${ctx.b({
      en: 'He taught this sefer through once a year. Each year is a course of its own, in the order he taught it that year: pick a year and follow it from its first class. The chapters count how much of the sefer the year reached in the recordings here.',
      he: 'הוא לימד את הספר הזה פעם בשנה. כל שנה היא קורס בפני עצמו, לפי סדר הלימוד באותה שנה: בחרו שנה ולכו בה מהשיעור הראשון. הפרקים סופרים כמה מהספר הגיעה אותה שנה בהקלטות שכאן.',
    })}</p>`;
    // One station per year.
    const items = y.passes.map((p) => {
      const href = courseHref(ctx, p.id);
      const r = reach(ctx, p);
      const ids = ctx.shard(`ids-${p.id}`, p.rows.map((x) => x.id));
      const cov = r.of ? `${sep}<span class="num">${num(r.have)}</span> / <span class="num">${num(r.of)}</span> ${ctx.b({ en: 'chapters', he: 'פרקים' })}${r.have === r.of ? ` <span class="sr-tag">${ctx.b({ en: 'whole sefer', he: 'הספר כולו' })}</span>` : ''}` : '';
      return `<li class="sr-st sr-yr" data-ms-course><a class="sr-yr-a" href="${esc(href ?? '#')}"><span class="sr-yr-y">${yearHtml(p.pass?.year ?? 0)}</span></a> `
        + `<span class="sr-yr-m"><span class="num">${num(p.rows.length)}</span> ${t2(T.classes)}${sep}<span class="num">${num(hours(p.seconds))}</span> ${ctx.t('hours')}${cov}</span>`
        + `<span class="ms-progress sr-yr-p" data-ms-progress data-ms-ids="${esc(ids)}"><progress max="${p.rows.length}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(p.rows.length)} ${ctx.t('heard')}</span></span></li>`;
    }).join('');
    const rail = `<section aria-labelledby="sr-yrs-h"><h2 id="sr-yrs-h">${ctx.b({ en: 'The years', he: 'השנים' })} <span class="ms-n num">${num(y.passes.length)}</span></h2><ol class="sr-rail sr-years">${items}</ol></section>`;
    // The teacher's other cycles, and his own site where site.json names one.
    const others = allCycles(ctx).filter((o) => o !== y && o.speaker === y.speaker);
    const oth = others.length
      ? `<section class="sr-others" aria-labelledby="sr-oth-h"><h2 id="sr-oth-h">${ctx.b({ en: 'His other yearly cycles', he: 'המחזורים השנתיים האחרים שלו' })}</h2><ul class="sr-idx">${others.map((o) => {
        const [oa, oz] = cycleYears(o);
        return `<li><a href="${esc(courseHref(ctx, o.id) ?? '#')}">${o.work ? ctx.subjectHtml(o.work) : ''}</a> <span class="sr-idx-m"><span class="num">${num(o.passes.length)}</span> ${ctx.b({ en: 'passes', he: 'מחזורים' })}, ${yearHtml(oa)}–${yearHtml(oz)}${sep}<span class="num">${num(hours(o.seconds))}</span> ${ctx.t('hours')}</span></li>`;
      }).join('')}</ul></section>`
      : '';
    const own = (((route.params ?? {})['own'] as Own[] | undefined) ?? []).find((x) => x.speaker === y.speaker && y.work !== null && x.works.includes(y.work));
    const th = teacherHref(ctx, y.speaker);
    const sh = y.work ? seferHref(ctx, y.work) : null;
    const up = [
      th ? `<a href="${esc(th)}">${ctx.b({ en: 'All his courses', he: 'כל הקורסים שלו' })}</a>` : '',
      sh ? `<a href="${esc(sh)}">${ctx.b({ en: 'Every course on this sefer', he: 'כל הקורסים על ספר זה' })}</a>` : '',
      own ? `<a href="${esc(own.href)}">${ctx.b(own.label)}</a>` : '',
    ].filter(Boolean).join(sep);
    return `<div class="sr-top" style="--line: var(--ms-line-${y.line})">${head}<p class="sr-stats">${stats}</p>${progress}</div>${intro}<div class="sr-course" style="--line: var(--ms-line-${y.line})">${rail}</div>${oth}${up ? `<p class="sr-up">${up}</p>` : ''}${scriptTag(ctx)}`;
  },
};
export default cycle;
