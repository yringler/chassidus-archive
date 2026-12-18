/**
 * series' `/how/`: the prose page (content/how.*.md, with the progress file box), then "What counts
 * as a course" (`#course`), counted from the data: the chasidut.net series by `Series.shape`, the
 * passes and cycles, and links to the sites that show what is not a course here.
 * params: as `prose` (file, progress_file), plus elsewhere?: [{href, label: {en, he}, what: {en, he}}].
 */
import type { SeriesShape } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import prose from '../../../framework/modules/prose/index';
import { hours, num } from '../../../framework/shared/format';
import { allCourses, allCycles, courseKeyOf, entries, SHORT_S } from './lib';

interface Where { href: string; label: { en: string; he: string }; what: { en: string; he: string } }

const SHAPES: [SeriesShape | null, { en: string; he: string }][] = [
  ['course', { en: 'course: one run through a text (a course here at 10 hours or more)', he: 'קורס: לימוד רציף אחד על טקסט (קורס כאן מ־10 שעות)' }],
  ['section', { en: 'section: one chapter or siman across several passes', he: 'פרק: פרק או סימן אחד לאורך כמה מחזורים' }],
  ['topic', { en: 'topic: a halacha subject', he: 'נושא: נושא בהלכה' }],
  ['occasion', { en: 'occasion: a farbrengen occasion over the years', he: 'מועד: התוועדויות של מועד אחד לאורך השנים' }],
  ['recurring', { en: 'recurring: the same text taught again each year (Derech Chaim in Elul; left out for now)', he: 'חוזר: אותו טקסט נלמד שוב כל שנה (דרך חיים באלול; בינתיים לא כאן)' }],
  ['collection', { en: 'collection: specials and miscellany', he: 'אוסף: מיוחדים ושונות' }],
  [null, { en: 'no shape in the data', he: 'ללא סוג בנתונים' }],
];

function counts(ctx: SiteCtx): string {
  const rows = new Map<string, { series: number; rows: number; s: number }>();
  const n = new Map<string, number>();
  for (const s of ctx.model.series.values()) {
    if (s.src !== 'chasidut' || s.kind !== 'series') continue;
    const k = s.shape ?? 'null';
    n.set(k, (n.get(k) ?? 0) + 1);
  }
  for (const r of ctx.model.rows) {
    if (r.src !== 'chasidut' || !r.canonical || r.flags.includes('chasidut_stub') || r.flags.includes('chasidut_deleted')) continue;
    const s = r.series_id ? ctx.model.series.get(r.series_id) : undefined;
    if (!s || s.src !== 'chasidut') continue;
    const k = s.shape ?? 'null';
    const e = rows.get(k) ?? { series: 0, rows: 0, s: 0 };
    e.rows++;
    e.s += r.duration_s ?? 0;
    rows.set(k, e);
  }
  const courses = allCourses(ctx);
  const chasCourses = courses.filter((c) => c.kind === 'series' && c.s?.src === 'chasidut');
  const passes = courses.filter((c) => c.kind === 'pass');
  const inPass = ctx.model.rows.filter((r) => r.src === 'chasidut' && r.canonical && r.pass && courseKeyOf(ctx, r)).length;
  const tr = SHAPES.map(([k, l]) => {
    const key = k ?? 'null';
    const e = rows.get(key);
    if (!n.get(key)) return '';
    return `<tr><th scope="row">${ctx.b(l)}</th><td class="num-col">${num(n.get(key) ?? 0)}</td><td class="num-col">${num(e?.rows ?? 0)}</td><td class="num-col">${num(hours(e?.s ?? 0))}</td></tr>`;
  }).join('');
  const table = `<div class="sr-tablewrap"><table class="sr-table sr-shapes"><thead><tr><th scope="col">${ctx.b({ en: 'What the series is (Series.shape)', he: 'מה הסדרה (Series.shape)' })}</th><th scope="col" class="num-col">${ctx.b({ en: 'Series', he: 'סדרות' })}</th><th scope="col" class="num-col">${ctx.b({ en: 'Classes', he: 'שיעורים' })}</th><th scope="col" class="num-col">${ctx.b({ en: 'Hours', he: 'שעות' })}</th></tr></thead><tbody>${tr}</tbody></table></div>`;
  const e = entries(ctx);
  const sum = ctx.b({
    en: `On this site: ${num(e.length)} entries of 10 hours or more (${num(e.filter((c) => c.long).length)} of 20 hours or more), ${num(courses.length)} course pages. Of them, ${num(chasCourses.length)} are chasidut.net series marked as courses, and ${num(passes.length)} are yearly passes (${num(inPass)} chasidut.net classes) in ${num(allCycles(ctx).length)} cycles. A chasidut.net series marked as a course is shown when its classes come to ${num(SHORT_S / 3600)} hours.`,
    he: `באתר: ${num(e.length)} רשומות של 10 שעות ומעלה (${num(e.filter((c) => c.long).length)} של 20 שעות ומעלה), ${num(courses.length)} דפי קורס. מהם ${num(chasCourses.length)} סדרות של chasidut.net שמסומנות כקורס, ו־${num(passes.length)} מחזורים שנתיים (${num(inPass)} שיעורים של chasidut.net) ב־${num(allCycles(ctx).length)} מחזורים.`,
  });
  return `<p>${sum}</p>${table}`;
}

const how: ModuleDef = {
  name: 'site:how',
  pages(route, ctx) {
    return prose.pages(route, ctx);
  },
  render(page, route, ctx) {
    const where = (((route.params ?? {})['elsewhere'] as Where[] | undefined) ?? [])
      .map((w) => `<li><a href="${esc(w.href)}">${ctx.b(w.label)}</a>: ${ctx.b(w.what)}</li>`).join('');
    const rule = ctx.b({
      en: 'A course is one teacher’s run through a text, in order, that you can follow from its first class to its last. Here that is: a series of Heichal Menachem or Otzer HaChassidus, as before; a chasidut.net series only when the data marks it as a course (Series.shape); and a pass, one teacher’s run through a sefer in one year (the data’s pass). A class in a pass belongs to its pass, not to the series it was filed in. A teacher’s passes through one sefer are one entry in the catalogue, a yearly cycle, with a page of its own. A course or cycle is listed from 10 hours.',
      he: 'קורס הוא לימוד רציף של מגיד שיעור אחד על טקסט, לפי הסדר, שאפשר ללכת בו מהשיעור הראשון עד האחרון. כאן זה: סדרה של היכל מנחם או אוצר החסידות, כמו קודם; סדרה של chasidut.net רק כשהנתונים מסמנים אותה כקורס (Series.shape); ומחזור, לימוד של מגיד שיעור אחד על ספר בשנה אחת. שיעור שבמחזור שייך למחזור, לא לסדרה שבה הוא מתויק. המחזורים של מגיד שיעור על ספר אחד הם רשומה אחת בקטלוג, מחזור שנתי, עם דף משלו. קורס או מחזור מופיע מ־10 שעות.',
    });
    const sec = `<section class="ms-prose sr-what" id="course" aria-labelledby="sr-course-h"><h2 id="sr-course-h">${ctx.b({ en: 'What counts as a course', he: 'מה נחשב קורס' })}</h2><p>${rule}</p>${counts(ctx)}${where ? `<h3>${ctx.b({ en: 'Where the rest is', he: 'איפה השאר' })}</h3><ul>${where}</ul>` : ''}</section>`;
    const html = prose.render(page, route, ctx);
    return html + sec;
  },
};
export default how;
