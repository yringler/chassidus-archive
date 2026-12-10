/**
 * hemshechim's course page: one teacher's run through a hemshech, in the order of the
 * maamarim (data/order.json), with the depth gauge: total hours in large type, hours per
 * maamar, and the framework's progress bar over the whole course in hours ("12 / 117 hours heard").
 * A course is a series, a gurari folder group, or a teacher's HM / Otzer classes with no series.
 * path: /<h>/course/:series/ ; params: { hemshech, min?: 2 } (200 rows a page)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { chunkGroups, need, numParam, pagePath, pagerHtml, pageSize, pageTitle, partLabel, type Chunk, type Paging } from '../../../framework/modules/util';
import { hours, num } from '../../../framework/shared/format';
import { courseTitle, hoursHtml, MIN_COURSE, OTHER_KEY, placed, whenHtml } from './order';

interface Data { id: string; chunks: Chunk<number>[]; paging: Paging }

function plain(html: string, lang: 'en' | 'he'): string {
  const drop = lang === 'en' ? /<span class="ui-he"[^>]*>.*?<\/span>/g : /<span class="ui-en"[^>]*>.*?<\/span>/g;
  return html.replace(drop, '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

const course: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const p = route.params ?? {};
    const key = need(p, 'hemshech', 'site:course');
    const pl = placed(ctx, key);
    const min = numParam(p, 'min', MIN_COURSE);
    const size = pageSize(p);
    return pl.courses.filter((c) => c.rows.length >= min).flatMap((c) => {
      const parts = new Map<number, RecordingDetail[]>();
      for (const r of c.rows) {
        const i = pl.idx.get(r.id) ?? -1;
        parts.set(i, [...(parts.get(i) ?? []), r]);
      }
      const groups = [...parts.entries()].sort((a, b) => (a[0] < 0 ? 1e6 : a[0]) - (b[0] < 0 ? 1e6 : b[0])).map(([i, rows]) => ({ group: i, rows }));
      const base = route.path.replace(':series', c.id);
      const pages = chunkGroups(ctx, groups, size);
      const t = courseTitle(ctx, c);
      const title = { en: plain(t, 'en'), he: plain(t, 'he') };
      const labels = pages.map((ch) => {
        const i = ch[0]?.group ?? -1;
        const m = pl.h.maamarim[i];
        return m ? `<span lang="he" dir="rtl">${esc(m.he)}</span>` : '';
      });
      return pages.map((chunks, n) => ({
        path: pagePath(base, n + 1),
        vars: { series: c.id },
        title: pageTitle(title, n + 1),
        data: { id: c.id, chunks, paging: { base, page: n + 1, pages: pages.length, labels } } satisfies Data,
      }));
    });
  },
  render(page, route, ctx) {
    const key = need(route.params ?? {}, 'hemshech', 'site:course');
    const pl = placed(ctx, key);
    const { id, chunks, paging } = page.data as Data;
    const c = pl.courses.find((x) => x.id === id);
    if (!c) return '';
    const total = pl.h.maamarim.length;
    const far = c.reach.size ? Math.max(...c.reach) + 1 : 0;
    // Part numbers run through the whole course.
    const start = new Map<string, number>();
    c.rows.forEach((r, n) => start.set(r.id, n + 1));
    const sections = chunks.map((ch) => {
      const i = ch.group;
      const m = pl.h.maamarim[i];
      const all = c.rows.filter((r) => (pl.idx.get(r.id) ?? -1) === i);
      const secs = all.reduce((s, r) => s + (r.duration_s ?? 0), 0);
      const name = m
        ? `<a href="${esc(`${ctx.base}/${key}/m/${encodeURIComponent(m.key)}/`)}"><span class="hm-no">${i + 1}</span> <span lang="he" dir="rtl">${esc(m.he)}</span></a>`
        : `<a href="${esc(`${ctx.base}/${key}/m/${OTHER_KEY}/`)}"><span class="ui-en">Other classes</span><span class="ui-he" lang="he" dir="rtl">שיעורים נוספים</span></a>`;
      const when = m ? ` <span class="hm-when">${whenHtml(m)}</span>` : '';
      const h = `<h2 class="hm-part-h">${name}${when}${ch.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''} <span class="hm-part-n">${hoursHtml(secs)}</span></h2>`;
      const list = ctx.list(ch.rows, { x: (r) => partLabel(start.get(r.id) ?? 0), toolbar: false, cls: 'ms-course' });
      return `<section class="hm-part">${h}${list}</section>`;
    }).join('');
    // Progress in hours over the whole course (every page): the shard carries ids and seconds.
    const durs = c.rows.map((r) => r.duration_s ?? 0);
    const url = ctx.shard(`course-${key}-${id.replace(/[^a-z0-9]+/gi, '-')}`, { ids: c.rows.map((r) => r.id), d: durs });
    const progress = `<div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(url)}"><progress max="${c.seconds}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(hours(c.seconds))} ${ctx.t('hoursHeard')}</span></div>`;
    const gauge = `<div class="hm-gauge">${hoursHtml(c.seconds)}<span class="hm-gauge-sub"><span class="ui-en">${c.rows.length} classes · reaches maamar ${far} of ${total}</span><span class="ui-he" lang="he" dir="rtl">${c.rows.length} שיעורים · מגיע עד מאמר ${far} מתוך ${total}</span></span></div>`;
    const crumbs = `<p class="hm-crumb"><a href="${esc(`${ctx.base}/${key}/`)}">${ctx.b(pl.h.name)}</a></p>`;
    const playAll = c.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${crumbs}${pageHead(ctx, courseTitle(ctx, c))}${gauge}<div data-ms-queue data-ms-course>${progress}${playAll}${sections}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default course;
