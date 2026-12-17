/**
 * The teacher's home: the framework `home` (hero, continue listening, doors, shelves) with a
 * hand-made "start here" list after the doors and the long courses after that
 * (wechter.md: doors, start here, the long courses).
 * params: those of `home`, and
 *   start?: { title: {he,en}, note?: {he,en}, items: [{href, label:{he,en}, sub?:{he,en}}] }  (href site-relative)
 *   courses?: { title: {he,en}, min_hours?: 10, complete?: [id…], limit?: 8, href?: "/courses/", where?: expr }
 *   years?: { title: {he,en}, href: "/years/", year: "/years/:year/" }  a strip of the years he taught
 *     (`class_date.taught_year`), each with its count, linking to its year page; then the undated rows
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { courseBoard, longCourses, oneTeacher, params } from './lib';
import { yearKeys, yearRows } from './groups';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/util';

interface StartP { title?: Bilingual; note?: Bilingual; items?: { href: string; label: Bilingual; sub?: Bilingual }[] }
interface YearsP { title?: Bilingual; href: string; year: string }

/** The year strip: one chip per year (count of rows), then "Not dated", then a link to the axis. */
function yearStrip(ctx: Parameters<ModuleDef['render']>[2], y: YearsP | undefined): string {
  if (!y) return '';
  const keys = yearKeys(ctx.rows);
  if (!keys.length) return '';
  const chips = keys.map((k) => {
    const n = yearRows(ctx.rows, k).length;
    const t = k === 'undated' ? ctx.b({ he: 'בלי שנה', en: 'Not dated' }) : `<span class="ui-en">${k}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(Number(k))}</span>`;
    return `<li><a href="${esc(ctx.base + y.year.replace(':year', k))}"><span class="wx-ys-y">${t}</span> <span class="ms-n">${num(n)}</span></a></li>`;
  }).join('');
  return `<section class="wx-ystrip"><h2><a href="${esc(ctx.base + y.href)}">${ctx.b(y.title ?? { he: 'לפי שנה', en: 'By year' })}</a></h2><ol>${chips}</ol></section>`;
}

interface CoursesP { title?: Bilingual; min_hours?: number; complete?: string[]; limit?: number; href?: string; where?: unknown }

const ryHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    // Hero: the teacher's archive-wide total (Speaker.total); this collection is all of it.
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    const html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, route, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const st = params(route)['start'] as StartP | undefined;
    const years = yearStrip(ctx, params(route)['years'] as YearsP | undefined);
    const startHtml = years + (st?.items?.length
      ? `<section class="wx-start"><h2>${ctx.b(st.title ?? { he: 'להתחיל כאן', en: 'Start here' })}</h2><ol>${st.items.map((i) => `<li><div><a href="${esc(ctx.base + i.href)}">${ctx.b(i.label)}</a>${i.sub ? `<p>${ctx.b(i.sub)}</p>` : ''}</div></li>`).join('')}</ol>${st.note ? `<p class="wx-draft">${ctx.b(st.note)}</p>` : ''}</section>`
      : '');
    const c = params(route)['courses'] as CoursesP | undefined;
    if (!c) return afterDoors(html, startHtml);
    const all = longCourses(ctx, c.min_hours ?? 10, (c.complete ?? []).map(String), c.where);
    const shown = all.slice(0, c.limit ?? 8);
    if (!shown.length) return afterDoors(html, startHtml);
    const more = c.href && all.length > shown.length ? ` <a class="ms-more" href="${esc(ctx.base + c.href)}">${ctx.t('all')} (${all.length}) <span class="ry-arr" aria-hidden="true">→</span></a>` : '';
    const block = `<section class="ry-home-courses"><h2>${ctx.b(c.title ?? { he: 'הקורסים הארוכים', en: 'The long courses' })}${more}</h2>${courseBoard(ctx, shown, { taught: false })}</section>`;
    return afterDoors(html, startHtml + block);
  },
};

/** Inserts `block` after the doors (or at the end when there are none). */
function afterDoors(html: string, block: string): string {
  if (!block) return html;
  const at = html.indexOf('</nav>', html.indexOf('class="ms-doors"'));
  return html.includes('class="ms-doors"') && at >= 0 ? html.slice(0, at + 6) + block + html.slice(at + 6) : html + block;
}
export default ryHome;
