/**
 * likkutei-torah's maamar page: one maamar (piece) of a sefer, every class on it grouped by
 * teacher, each group in class order with a link to the teacher's run through the sefer.
 * When a teacher gave the maamar more than once (his rows fall in two or more classes: `series_id`
 * × `class_date.taught_year`), each class gets a subheading with its series and year.
 * Prev / next walk the maamarim in the sefer's order.
 * path: /<sefer>/:section/:piece/ ; params: { sefer } (200 rows a page)
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { bySpeaker, chunkGroups, group, hebYear, need, seriesTitle, pagePath, pagerHtml, PAGE_SIZE, pageTitle, type Chunk, type Paging } from '../../../framework/modules/util';
import { pieceHref, pieceName, secName, sectionHref, sefer, teacherHref, type PieceAt, type SectionAt } from './sefer';
import type { SiteCtx } from '../../../build/context';
import { aidRows, aidsOf } from '../../../framework/modules/aids';

/** A teacher's rows on one maamar, by class (series × taught year), the dated classes first by year. */
function byClass(rows: RecordingDetail[]): { series: string | null; year: number | null; rows: RecordingDetail[] }[] {
  const m = new Map<string, { series: string | null; year: number | null; rows: RecordingDetail[] }>();
  for (const r of rows) {
    const y = r.class_date?.taught_year ?? null;
    const k = `${r.series_id ?? ''}|${y ?? ''}`;
    const g = m.get(k) ?? { series: r.series_id, year: y, rows: [] };
    g.rows.push(r);
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => (a.year ?? 1e5) - (b.year ?? 1e5) || (a.series ?? '').localeCompare(b.series ?? ''));
}

function classList(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const cls = byClass(rows);
  if (cls.length < 2) return ctx.list(rows, { toolbar: false });
  return cls.map((c) => {
    const se = c.series ? ctx.model.series.get(c.series) : undefined;
    const name = se ? seriesTitle(ctx, se) : '';
    const yr = c.year !== null ? `<span class="ui-en">${c.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(c.year)}</span>` : `<span class="ui-en">year not given</span><span class="ui-he" lang="he" dir="rtl">בלי שנה</span>`;
    return `<div class="ms-sub"><h3 class="ms-subhead">${yr}${name ? ` · ${name}` : ''} <span class="ms-n">${c.rows.length}</span></h3>${ctx.list(c.rows, { toolbar: false })}</div>`;
  }).join('');
}

interface Data { sec: string; piece: string; chunks: Chunk<number | null>[]; paging: Paging }

const maamar: ModuleDef = {
  name: 'site:maamar',
  pages(route, ctx) {
    const p = route.params ?? {};
    const sf = sefer(ctx, need(p, 'sefer', 'site:maamar'));
    const size = PAGE_SIZE;
    return sf.sections.flatMap((at) => at.pieces.filter((pc) => pc.rows.length).flatMap((pc) => {
      const base = route.path.replace(':section', at.def.key).replace(':piece', pc.key);
      const groups = bySpeaker(pc.rows).map(([sp, rows]) => ({ group: sp, rows }));
      const pages = chunkGroups(ctx, groups, size);
      return pages.map((chunks, n) => ({
        path: pagePath(base, n + 1),
        vars: { section: at.def.key, piece: pc.key },
        title: pageTitle({ he: pc.label, en: pc.label }, n + 1),
        data: { sec: at.def.key, piece: pc.key, chunks, paging: { base, page: n + 1, pages: pages.length } } satisfies Data,
      }));
    }));
  },
  render(page, route, ctx) {
    const sf = sefer(ctx, need(route.params ?? {}, 'sefer', 'site:maamar'));
    const { sec, piece, chunks, paging } = page.data as Data;
    const at = sf.sections.find((s) => s.def.key === sec) as SectionAt;
    const pc = at.pieces.find((x) => x.key === piece) as PieceAt;
    const key = sf.def.key;
    const crumb = `<p class="lt-crumb"><a href="${esc(`${ctx.base}/${key}/`)}">${ctx.b(sf.def.name)}</a> · <a href="${esc(sectionHref(ctx, key, at.def))}">${secName(at.def)}</a></p>`;
    const count = (sp: number | null) => pc.rows.filter((r: RecordingDetail) => r.speaker_id === sp).length;
    const body = chunks.map((c) => {
      const run = c.group !== null && !c.cont ? `<a class="lt-run" href="${esc(teacherHref(ctx, c.group))}"><span class="ui-en">his classes through the sefer</span><span class="ui-he" lang="he" dir="rtl">כל שיעוריו על הספר</span> →</a>` : '';
      const t = `${ctx.speakerHtml(c.group)}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      // `#t<speaker>`: the section page's per-teacher counts open this group.
      const anchor = c.group !== null && !c.cont ? `<span id="t${c.group}"></span>` : '';
      return anchor + group(t, classList(ctx, c.rows) + run, { count: count(c.group), sp: c.group });
    }).join('');
    // Prev / next over every maamar of the sefer with recordings, in order.
    const flat: [SectionAt, PieceAt][] = sf.sections.flatMap((s) => s.pieces.filter((x) => x.rows.length).map((x) => [s, x] as [SectionAt, PieceAt]));
    const i = flat.findIndex(([, x]) => x === pc);
    const nav = (j: number) => {
      const f = flat[j];
      return f ? { href: pieceHref(ctx, key, f[0].def, f[1]), label: pieceName(f[1]) } : null;
    };
    const playAll = pc.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const sub = ctx.statsHtml(pc.rows, true);
    const text = aidRows(ctx, (aidsOf(ctx)?.subjects[pc.sid] ?? []).filter((a) => a.kind === 'text').map((aid) => ({ aid })));
    return `${crumb}${pageHead(ctx, pieceName(pc), sub)}${text}<div class="lt-maamar" data-ms-queue>${playAll}${body}</div>${pagerHtml(ctx, paging)}${prevNext(ctx, nav(i - 1), nav(i + 1))}`;
  },
};
export default maamar;
