/**
 * hemshechim's course page: one teacher's run through a hemshech, in the order of the
 * maamarim (the data's hemshechim.json), with the depth gauge: total hours in large type, hours per
 * maamar, and the framework's progress bar over the whole course in hours ("12 / 117 hours heard").
 * A course is a series, a gurari folder group, or a teacher's HM / Otzer classes with no series.
 * path: /<h>/course/:series/ ; params: { hemshech, min?: 2 } (200 rows a page)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { chunkGroups, need, numParam, pagePath, pagerHtml, PAGE_SIZE, pageTitle, partLabel, group, secId, sections as secList, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';
import { hours, num } from '../../../framework/shared/format';
import { courseTitle, hoursHtml, MIN_COURSE, OTHER_KEY, placed, taughtHtml, whenHtml } from './order';

interface Data { id: string; chunks: Chunk<number>[]; paging: Paging }

function plain(html: string, lang: 'en' | 'he'): string {
  const drop = lang === 'en' ? /<span class="ui-he"[^>]*>.*?<\/span>/g : /<span class="ui-en"[^>]*>.*?<\/span>/g;
  return html.replace(drop, '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/** More than 12 groups: runs of consecutive groups (about 8 each) under "first – last" headings, the groups nested inside. */
function bucketed(secs: Sec[], pre: string): Sec[] {
  if (secs.length <= 12) return secs;
  const k = Math.ceil(secs.length / 8);
  const size = Math.ceil(secs.length / k);
  const strip = (h: string) => h.replace(/ <span class="ms-cont">.*?<\/span>/, '');
  const out: Sec[] = [];
  for (let i = 0; i < secs.length; i += size) {
    const run = secs.slice(i, i + size);
    const a = run[0] as Sec;
    const b = run[run.length - 1] as Sec;
    const body = run.map((x) => group(x.label, `${x.links ?? ''}${x.body ?? ''}`, { id: x.id, count: x.count, hours: x.hours, level: 3, open: false })).join('');
    out.push({ id: `${pre}${i / size + 1}`, label: run.length > 1 ? `${strip(a.label)} – ${strip(b.label)}` : a.label, count: run.reduce((n, x) => n + x.count, 0), hours: a.hours !== undefined ? Math.round(run.reduce((n, x) => n + (x.hours ?? 0), 0) * 10) / 10 : undefined, body });
  }
  return out;
}

const course: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const p = route.params ?? {};
    const key = need(p, 'hemshech', 'site:course');
    const pl = placed(ctx, key);
    const min = numParam(p, 'min', MIN_COURSE);
    const size = PAGE_SIZE;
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
      // One teacher's course: the registry lists it on his archive page (RegistryEntry.speaker_pages).
      const speaker = c.speaker !== null && c.rows.every((r) => r.speaker_id === c.speaker) ? { speaker: c.speaker } : {};
      return pages.map((chunks, n) => ({
        ...speaker,
        path: pagePath(base, n + 1),
        vars: { series: c.id },
        title: pageTitle(title, n + 1),
        trail: [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, { href: `${ctx.base}/${key}/`, label: ctx.b(pl.h.name) }],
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
    const secs: Sec[] = chunks.map((ch): Sec => {
      const i = ch.group;
      const m = pl.h.maamarim[i];
      const all = c.rows.filter((r) => (pl.idx.get(r.id) ?? -1) === i);
      const secs = all.reduce((s, r) => s + (r.duration_s ?? 0), 0);
      const name = m
        ? `<span class="hm-no">${i + 1}</span> <span lang="he" dir="rtl">${esc(m.he)}</span>`
        : `<span class="ui-en">Other classes</span><span class="ui-he" lang="he" dir="rtl">שיעורים נוספים</span>`;
      const href = `${ctx.base}/${key}/m/${m ? encodeURIComponent(m.key) : OTHER_KEY}/`;
      const link = `<p class="hm-part-link"><a href="${esc(href)}"><span class="ui-en">Every teacher on this maamar →</span><span class="ui-he" lang="he" dir="rtl">כל המגידים על מאמר זה ←</span></a></p>`;
      const when = m ? ` <span class="hm-when">${whenHtml(m)}</span>` : '';
      const label = `${name}${when}${ch.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      const list = ctx.list(ch.rows, { x: (r) => partLabel(start.get(r.id) ?? 0), toolbar: false, cls: 'ms-course' });
      return { id: secId('m-', i < 0 ? 'other' : i + 1), label, count: all.length, hours: Math.round(secs / 360) / 10, body: list, links: link };
    });
    // Mostly one class per maamar: headings would outnumber rows, so one plain list.
    const thin = secs.filter((x) => x.count <= 1).length * 2 > secs.length;
    const sections = thin ? ctx.list(chunks.flatMap((ch) => ch.rows), { x: (r) => partLabel(start.get(r.id) ?? 0), toolbar: false, cls: 'ms-course' }) : secList(ctx, bucketed(secs, 'r-'), { index: 'auto' });
    const why = paging.pages > 1 && paging.page === 1
      ? `<p class="ms-note" data-paged-why><span class="ui-en">${num(c.rows.length)} classes in maamar order, 200 a page; a maamar that crosses the page break is marked (continued).</span><span class="ui-he" lang="he" dir="rtl">${num(c.rows.length)} שיעורים לפי סדר המאמרים, 200 בעמוד; מאמר שעובר לעמוד הבא מסומן (המשך).</span></p>`
      : '';
    // Progress in hours over the whole course (every page): the shard carries ids and seconds.
    const durs = c.rows.map((r) => r.duration_s ?? 0);
    const url = ctx.shard(`course-${key}-${id.replace(/[^a-z0-9]+/gi, '-')}`, { ids: c.rows.map((r) => r.id), d: durs });
    const progress = `<div class="ms-progress" data-ms-progress data-ms-hours data-ms-ids="${esc(url)}"><progress max="${c.seconds}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(hours(c.seconds))} ${ctx.t('hoursHeard')}</span></div>`;
    const taught = taughtHtml(c.rows);
    const gauge = `<div class="hm-gauge">${hoursHtml(c.seconds)}<span class="hm-gauge-sub"><span class="ui-en">${c.rows.length} classes · reaches maamar ${far} of ${total}</span><span class="ui-he" lang="he" dir="rtl">${c.rows.length} שיעורים · מגיע עד מאמר ${far} מתוך ${total}</span>${taught ? ` · ${taught}` : ''}</span></div>`;
    const crumbs = '';
    const playAll = c.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${crumbs}${pageHead(ctx, courseTitle(ctx, c))}${gauge}${why}<div data-ms-queue data-ms-course>${progress}${playAll}${sections}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default course;
