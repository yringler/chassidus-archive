/**
 * hemshechim's maamar page: one maamar of the hemshech across teachers. Recordings come
 * grouped by course (a teacher's series or run of classes), each in class order, with a link
 * to the whole course; prev / next follow the draft order of the data's hemshechim.json.
 * path: /<h>/m/:piece/ ; params: { hemshech } (200 rows a page)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { chunkGroups, group, hebYear, need, pagePath, pagerHtml, PAGE_SIZE, pageTitle, secId, sections, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';
import { courseTitle, hasPage, OTHER_KEY, placed, whenHtml, type Course } from './order';

interface Data { i: number; rows: RecordingDetail[]; chunks: Chunk<string>[]; paging: Paging }

const OTHER = { en: 'Other classes on the hemshech', he: 'שיעורים נוספים על ההמשך' };

function href(ctx: SiteCtx, h: string, key: string): string {
  return `${ctx.base}/${h}/m/${encodeURIComponent(key)}/`;
}

const maamar: ModuleDef = {
  name: 'site:maamar',
  pages(route, ctx) {
    const p = route.params ?? {};
    const key = need(p, 'hemshech', 'site:maamar');
    const pl = placed(ctx, key);
    const size = PAGE_SIZE;
    const out: { i: number; key: string; title: { he: string; en: string }; rows: RecordingDetail[] }[] = pl.h.maamarim.map((m, i) => ({ i, key: m.key, title: { he: m.he, en: m.en }, rows: pl.byMaamar[i] ?? [] }));
    if (pl.other.length) out.push({ i: -1, key: OTHER_KEY, title: OTHER, rows: pl.other });
    return out.filter((x) => x.rows.length).flatMap((x) => {
      const groups = pl.courses.map((c) => ({ group: c.id, rows: x.rows.filter((r) => c.rows.includes(r)) })).filter((g) => g.rows.length);
      const base = route.path.replace(':piece', x.key);
      const pages = chunkGroups(ctx, groups, size);
      return pages.map((chunks, n) => ({
        path: pagePath(base, n + 1),
        vars: { piece: x.key },
        title: pageTitle(x.title, n + 1),
        data: { i: x.i, rows: x.rows, chunks, paging: { base, page: n + 1, pages: pages.length } } satisfies Data,
      }));
    });
  },
  render(page, route, ctx) {
    const key = need(route.params ?? {}, 'hemshech', 'site:maamar');
    const pl = placed(ctx, key);
    const { i, rows, chunks, paging } = page.data as Data;
    const m = i >= 0 ? pl.h.maamarim[i] : undefined;
    const byId = new Map<string, Course>(pl.courses.map((c) => [c.id, c]));
    const title = m ? `<span lang="he" dir="rtl">${esc(m.he)}</span>` : ctx.b(OTHER);
    const no = i >= 0 ? `<span class="hm-no-big"><span class="ui-en">Maamar ${i + 1} of ${pl.h.maamarim.length}</span><span class="ui-he" lang="he" dir="rtl">מאמר ${i + 1} מתוך ${pl.h.maamarim.length}</span></span> · ` : '';
    const sub = `${no}${m ? `${whenHtml(m)} · ` : ''}${ctx.statsHtml(rows, true)}`;
    const crumbs = `<p class="hm-crumb"><a href="${esc(`${ctx.base}/${key}/`)}">${ctx.b(pl.h.name)}</a></p>`;
    const q = m?.uncertain ? `<p class="hm-note"><span class="ui-en">Place in the order still to be checked.</span><span class="ui-he" lang="he" dir="rtl">מקומו בסדר עדיין לבדיקה.</span></p>` : '';
    // The classes on maamarim the draft order does not hold yet: a closed group per maamar (the rows' piece) in each course.
    const byPiece = (rs: RecordingDetail[]): Sec[] => {
      const by = new Map<string, RecordingDetail[]>();
      for (const r of rs) by.set(r.piece_sid ?? '', [...(by.get(r.piece_sid ?? '') ?? []), r]);
      return [...by].map(([sid, xs]) => {
        const pc = ctx.model.pieces.get(sid);
        const year = pc?.year && pc.label_year === false ? ` <span lang="he" dir="rtl">${hebYear(pc.year)}</span>` : '';
        return { id: secId('p-', `${xs[0]?.id ?? ''}`), label: pc ? `<span lang="he" dir="rtl">${esc(pc.label_he ?? '')}</span>${year}` : ctx.b({ en: 'Maamar not named', he: 'לא צוין איזה מאמר' }), count: xs.length, level: 3 as const, body: ctx.list(xs, { toolbar: false }) };
      });
    };
    const body = chunks.map((c) => {
      const course = byId.get(c.group);
      const all = course ? course.rows.filter((r) => rows.includes(r)).length : c.rows.length;
      const link = course && hasPage(course) ? ` <a class="hm-course-link" href="${esc(`${ctx.base}/${key}/course/${encodeURIComponent(course.id)}/`)}"><span class="ui-en">whole course</span><span class="ui-he" lang="he" dir="rtl">כל הקורס</span> →</a>` : '';
      const t = `${course ? courseTitle(ctx, course) : ''}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      return group(t, (i < 0 && c.rows.length > 24 ? sections(ctx, byPiece(c.rows), { closed: true }) : ctx.list(c.rows, { toolbar: false })) + (c.cont ? '' : link), { count: all });
    }).join('');
    const nav = (j: number) => {
      const x = pl.h.maamarim[j];
      return x && (pl.byMaamar[j]?.length ?? 0) > 0 ? { href: href(ctx, key, x.key), label: `<span lang="he" dir="rtl">${esc(x.he)}</span>` } : null;
    };
    const find = (from: number, step: number) => {
      for (let j = from; j >= 0 && j < pl.h.maamarim.length; j += step) if ((pl.byMaamar[j]?.length ?? 0) > 0) return nav(j);
      return null;
    };
    const pn = i >= 0 ? prevNext(ctx, find(i - 1, -1), find(i + 1, 1)) : '';
    const playAll = rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${crumbs}${pageHead(ctx, title, sub)}${q}<div class="hm-maamar" data-ms-queue>${playAll}${body}</div>${paging.pages > 1 ? `<p class="ms-note" data-paged-why>${ctx.b({ en: `${rows.length} classes, ${PAGE_SIZE} a page.`, he: `${rows.length} שיעורים, ${PAGE_SIZE} בעמוד.` })}</p>` : ''}${pagerHtml(ctx, paging)}${pn}`;
  },
};
export default maamar;
