/**
 * section: one section of a work — its recordings grouped by speaker, then series, in part order.
 * route path has `:n`, the section key (numeric tail, ASCII tail, or subject slug).
 * params: { work: sid (the parent), group?: "speaker" | "series" | "piece" | "none", outline?: [levels] }
 *   "piece": one group per maamar or sicha (`piece_sid`, in order of first part; those with one
 *   recording together in a last group), its series as
 *   subheadings, so a volume taught in one series per maamar is not one tiny group per class.
 * If the visitor chose "my teacher" (course `my_teacher`), his group comes first, open.
 * Up to 400 rows: 200 a page at /page/2/ … (groups continue across pages). A section over 400
 * rows becomes an outline (framework/modules/outline.ts; default speaker, series, part, decade,
 * year).
 */
import type { RecordingDetail, Subject } from '@tlt/data/types';
import { esc, pageHead, type Link, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hours } from '../../shared/format';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../outline';
import { bigNumber, bySeries, bySpeaker, chunkGroups, group, langChips, need, numericTail, pagePath, pagerHtml, PAGE_SIZE, pageTitle, rowsUnder, RUN_AT, runSections, secId, seriesTitle, siblings, sortInClass, str, whoTable, type Chunk, type Paging, type Params, type Teach } from '../util';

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

/** A run of rows under one speaker (or none) and one series (or none). */
/** `one`: the trailing group of teachers with one recording each (rows show the teacher). */
interface Seg { sp: number | null | undefined; series: string | null | undefined; subheads: boolean; one?: boolean; few?: number; piece?: string | null; /** the "one each" group of `group: "piece"` */ pieces?: boolean }
interface SectionPage { sid: string; rows: RecordingDetail[]; chunks: Chunk<Seg>[]; paging: Paging; trail: Crumb[]; label: string | null; unsplit?: boolean; /** speaker (or "one") → page holding his group */ at?: [string, number][] }

function segments(rows: RecordingDetail[], mode: string): { group: Seg; rows: RecordingDetail[] }[] {
  if (mode === 'none') return [{ group: { sp: undefined, series: undefined, subheads: false }, rows: sortInClass(rows) }];
  if (mode === 'series') return bySeries(rows).map(([id, rs]) => ({ group: { sp: undefined, series: id, subheads: false }, rows: sortInClass(rs) }));
  if (mode === 'piece') {
    const by = new Map<string | null, RecordingDetail[]>();
    for (const r of [...rows].sort((a, b) => a.o - b.o)) {
      const k = r.piece_sid ?? null;
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    // pieces in order of first recording, rows with no piece last
    const keys: (string | null)[] = [...by.keys()].filter((k) => k !== null);
    // Maamarim with one recording share a trailing group, as teachers with one do below (d1-13:
    // Melukat vol. 3 has 70 maamarim on two pages, 25 of them taught once).
    const singles = keys.filter((k) => by.get(k)!.length === 1);
    const fold = singles.length >= 2 && keys.length >= 3;
    const kept = fold ? keys.filter((k) => by.get(k)!.length > 1) : keys;
    if (by.has(null)) kept.push(null);
    const out = kept.flatMap((piece) => {
      const ser = bySeries(by.get(piece)!);
      return ser.map(([id, xs]) => ({ group: { sp: undefined, series: id, subheads: ser.length > 1, piece } as Seg, rows: sortInClass(xs) }));
    });
    if (fold) out.push({ group: { sp: null, series: undefined, subheads: false, one: true, few: 1, pieces: true }, rows: singles.flatMap((k) => by.get(k)!) });
    return out;
  }
  const sps = bySpeaker(rows);
  // Teachers with one recording share a trailing group; with more than 12 teachers, those with up to
  // three as well (a chapter taught by 20 teachers otherwise opens as 20 summaries).
  const small = sps.length > 12 ? 3 : 1;
  const singles = sps.filter(([sp, rs]) => sp !== null && rs.length <= small);
  const fold = singles.length >= 2 && sps.length >= 3;
  const out = sps.filter(([sp, rs]) => !fold || sp === null || rs.length > small).flatMap(([sp, rs]) => {
    const ser = bySeries(rs);
    return ser.map(([id, xs]) => ({ group: { sp, series: id, subheads: ser.length > 1 } as Seg, rows: sortInClass(xs) }));
  });
  if (fold) out.push({ group: { sp: null, series: undefined, subheads: false, one: true, few: small }, rows: singles.flatMap(([, rs]) => rs) });
  return out;
}

const segKey = (g: Seg) => (g.one ? 'one' : String(g.sp));

/** Who teaches this section: one line per teacher group (and the "one each" group). */
function teachRows(ctx: SiteCtx, rows: RecordingDetail[], at: Map<string, number>, base: string, page: number): { list: Teach[]; singles: string | undefined } {
  const href = (k: string, id: string) => {
    const n = at.get(k) ?? page;
    return `${n === page ? '' : ctx.base + pagePath(base, n)}#${id}`;
  };
  const list: Teach[] = [];
  for (const [sp, rs] of bySpeaker(rows)) {
    const k = sp !== null && rs.length <= 2 && at.has('one') && !at.has(String(sp)) ? 'one' : String(sp);
    if (!at.has(k)) continue;
    let sec = 0;
    for (const r of rs) sec += r.duration_s ?? 0;
    list.push({ sp, langs: [...new Set(rs.map((r) => r.l).filter((l): l is 'he' | 'yi' | 'en' => !!l))], classes: rs.length, series: new Set(rs.map((r) => r.series_id)).size, hours: hours(sec), href: href(k, k === 'one' ? 't-one' : sp === null ? 't-none' : `t-${sp}`) });
  }
  return { list, singles: at.has('one') ? href('one', 't-one') : undefined };
}

/** Every row of the section in page order. */
function chunksAll(rows: RecordingDetail[], mode: string): RecordingDetail[] {
  return segments(rows, mode).flatMap((g) => g.rows);
}

const section: ModuleDef = {
  name: 'section',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const work = need(p, 'work', 'section');
    if (!route.path.includes(':n')) throw new Error(`module section: path ${route.path} needs :n`);
    const size = PAGE_SIZE;
    const mode = str(p, 'group') ?? 'speaker';
    const levels = outlineLevels(ctx, p, ['speaker', 'series', 'part', 'decade', 'year']);
    return sections(ctx, work).flatMap((s) => {
      const title = { he: s.label_he ?? s.sid, en: s.label_en ?? s.label_he ?? s.sid };
      return outlinePages(ctx, rowsUnder(ctx, ctx.rows, s.sid), {
        path: route.path.replace(':n', ctx.sectionKey(s.sid)),
        title,
        vars: { n: ctx.sectionKey(s.sid) },
        levels,
        extra: s.sid,
        stamp: { sid: s.sid },
        leaf: (rows, at) => {
          const pages = chunkGroups(ctx, segments(rows, mode), size);
          const where: [string, number][] = [];
          pages.forEach((cs, i) => cs.forEach((c) => {
            if (!c.cont && c.group.sp !== undefined) where.push([segKey(c.group), i + 1]);
          }));
          return pages.map((chunks, i) => ({
            path: pagePath(at.path, i + 1),
            vars: at.vars,
            title: pageTitle(at.title, i + 1),
            data: { sid: s.sid, rows, chunks, paging: { base: at.path, page: i + 1, pages: pages.length }, trail: at.trail, label: at.label, unsplit: at.unsplit === true, at: where } satisfies SectionPage,
          }));
        },
      });
    });
  },
  render(page, route, ctx) {
    const p = route.params ?? {};
    const work = need(p, 'work', 'section');
    const sibs = sections(ctx, work);
    const link = (s: Subject | undefined): Link | null =>
      s ? { href: ctx.base + route.path.replace(':n', ctx.sectionKey(s.sid)), label: ctx.subjectHtml(s.sid) } : null;
    const od = page.data;
    const sibNav = (sid: string, full = true) => {
      const j = sibs.findIndex((s) => s.sid === sid);
      const w = ctx.subject(work);
      const nums = sibs.map((s) => numericTail(s.sid));
      const numbered = nums.filter((x) => x !== null).length;
      const strip = numericTail(sid) !== null && numbered >= 2 && numbered <= 60
        ? sibs.flatMap((s, k) => (nums[k] === null ? [] : [{ ...(link(s) as Link), n: nums[k] as number, current: k === j }]))
        : undefined;
      return siblings(ctx, {
        label: w?.label_en ?? w?.label_he ?? work, prev: link(sibs[j - 1]), next: link(sibs[j + 1]), at: [j + 1, sibs.length],
        ...(!full ? {} : strip ? { strip } : { all: sibs.map((s) => link(s) as Link) }),
      });
    };
    if (isOutline(od)) return renderOutline(ctx, page) + sibNav(od.extra as string);
    const { sid, rows, chunks, paging, trail, unsplit, label: sub, at: where } = page.data as SectionPage;
    const n = numericTail(sid);
    const head = pageHead(ctx, `${n !== null ? `<span class="ms-bignum">${bigNumber(n, sid)}</span> ` : ''}${ctx.subjectHtml(sid)}${sub ? ` · ${sub}` : ''}`, ctx.statsHtml(rows, true)) + trailHtml(ctx, trail, unsplit);
    const serTitle = (id: string | null) => (id && ctx.model.series.get(id) ? seriesTitle(ctx, ctx.model.series.get(id)!) : ctx.t('other'));
    const total = (pred: (r: RecordingDetail) => boolean) => rows.filter(pred).length;
    const hrs = (pred: (r: RecordingDetail) => boolean) => hours(rows.filter(pred).reduce((a, r) => a + (r.duration_s ?? 0), 0));
    const at = new Map(where ?? []);
    // The table of every teacher only when the groups are spread over pages (else the index lists them).
    const who = at.size > 8 && paging.pages > 1 ? teachRows(ctx, rows, at, paging.base, paging.page) : null;
    let body = '';
    // A group's list of more than RUN_AT rows: runs of RUN in closed groups (ids `r<k>-<from>`).
    const runs = (rs: RecordingDetail[], k: number) => runSections(ctx, rs, (x) => ctx.list(x, { toolbar: false }), { id: `r${k}-` });
    // Consecutive chunks of one speaker share a group.
    for (let k = 0; k < chunks.length; ) {
      const c = chunks[k] as Chunk<Seg>;
      if (c.group.piece !== undefined) {
        // consecutive chunks of one piece share a group, its series as subheadings
        const pc = c.group.piece;
        let inner = '';
        while (k < chunks.length && (chunks[k] as Chunk<Seg>).group.piece === pc) {
          const x = chunks[k] as Chunk<Seg>;
          inner += x.group.subheads
            ? `<div class="ms-sub"><h3 class="ms-subhead">${serTitle(x.group.series ?? null)}</h3>${ctx.list(x.rows, { toolbar: false })}</div>`
            : runs(x.rows, k);
          k++;
        }
        const mine = (r: RecordingDetail) => (r.piece_sid ?? null) === pc;
        const label = pc === null ? ctx.t('other') : ctx.subject(pc) ? ctx.subjectHtml(pc) : `<span lang="he" dir="rtl">${esc(ctx.model.pieces.get(pc)?.label_he ?? pc)}</span>`;
        body += group(label, inner, { count: total(mine), hours: hrs(mine), id: secId('p-', pc ?? 'other') });
        continue;
      }
      if (c.group.sp === undefined) {
        body += c.group.series === undefined
          ? ctx.list(c.rows)
          : group(serTitle(c.group.series), c.rows.length > RUN_AT ? runs(c.rows, k) : ctx.list(c.rows), { count: total((r) => r.series_id === c.group.series) });
        k++;
        continue;
      }
      if (c.group.one) {
        body += group(ctx.t(c.group.pieces ? 'oneEachPiece' : c.group.few === 3 ? 'fewerEach' : c.group.few === 2 ? 'fewEach' : 'oneEach'), ctx.list(c.rows, { toolbar: false }), { count: c.rows.length, id: 't-one' });
        k++;
        continue;
      }
      const sp = c.group.sp;
      let inner = '';
      while (k < chunks.length && (chunks[k] as Chunk<Seg>).group.sp === sp && !(chunks[k] as Chunk<Seg>).group.one) {
        const x = chunks[k] as Chunk<Seg>;
        inner += x.group.subheads
          ? `<div class="ms-sub"><h4 class="ms-subhead">${serTitle(x.group.series ?? null)}</h4>${ctx.list(x.rows, { toolbar: false })}</div>`
          : runs(x.rows, k);
        k++;
      }
      const mine = (r: RecordingDetail) => r.speaker_id === sp;
      body += group(ctx.speakerHtml(sp), inner, { count: total(mine), hours: hrs(mine), cls: 'ms-group-sp', sp, id: sp === null ? 't-none' : `t-${sp}` });
    }
    const pageRows = chunks.flatMap((c) => c.rows);
    // Paged: chips filter every page through a data shard (as on a paged shelf), counts are the section's.
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard(`section-${paging.base.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}`, chunksAll(rows, str(p, 'group') ?? 'speaker').map((r) => ctx.rowData(r))))}"` : '';
    return `${head}${sibNav(sid, false)}${who ? whoTable(ctx, who.list, who.singles ? { singles: who.singles } : {}) : ''}${langChips(ctx, paging.pages > 1 ? rows : pageRows)}<div class="ms-groups" data-ms-queue data-ms-filterable${shard}>${pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${body}</div>${pagerHtml(ctx, paging)}${sibNav(sid)}`;
  },
};

export default section;
