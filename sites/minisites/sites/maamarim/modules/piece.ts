/**
 * maamarim's piece page (maamarim.md, "Pages"): one maamar.
 * - a catalogue-card header: the ד"ה large, the year small, whose it is, parsha and occasion;
 * - the Rebbe's own recording first, with the date it was said and links to the farbrengen it
 *   was said at (else that date) and that year in `kol-rabbeinu`;
 * - every teacher as a column (up to four across on a desk, tabs on a phone), the column head
 *   giving hours, language and parts, the parts as rows; rows matched on the opening words
 *   only (`dibur_only`) sit under a "year not confirmed" note at the foot of their column;
 * - other maamarim with the same ד"ה.
 * Pages at `/m/<10-hex key>/`. A long piece is split at `page/<n>/` so that every page still
 * shows the teachers side by side: page n holds the next slice of each column (see `slices`),
 * page 1 within 200 rows (the framework's page size) and PAGE_BYTES of rows, so a piece of at
 * most 400 recordings takes at most two pages.
 * params: { page_size? (ignored: 200) }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { dayHtml, PAGE_BYTES, rowBytes, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, yearNum, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { hebYear } from '../../../framework/modules/course/index';
import { entry, hrs, pieces, REBBE, s, S, sidKey, teacherGroups, yearMark, type PieceInfo } from './lib';

type G = number | null | 'source';
interface PiecePage { sid: string; chunks: Chunk<G>[]; paging: Paging }

const KOL = '/kol-rabbeinu';

/**
 * Pages that keep every teacher side by side: page n shows rows [(n-1)K, nK) of each column,
 * with K the largest slice that keeps page 1 (the source and every column) within `size` rows
 * and PAGE_BYTES of row HTML. Long columns continue on the next pages.
 */
function slices(ctx: SiteCtx, groups: { group: G; rows: RecordingDetail[] }[], size: number): Chunk<G>[][] {
  const w = rowBytes(ctx);
  const src = groups.filter((g) => g.group === 'source' && g.rows.length);
  const cols = groups.filter((g) => g.group !== 'source' && g.rows.length);
  const srcRows = src.reduce((a, g) => a + g.rows.length, 0);
  const srcBytes = src.reduce((a, g) => a + g.rows.reduce((b, r) => b + w(r), 0), 0);
  const fits = (k: number) => {
    let n = srcRows;
    let bytes = srcBytes;
    for (const g of cols) for (const r of g.rows.slice(0, k)) { n++; bytes += w(r); }
    return n <= size && bytes <= PAGE_BYTES;
  };
  const longest = Math.max(0, ...cols.map((g) => g.rows.length));
  let k = Math.min(5, longest);
  while (k < longest && fits(k + 1)) k++;
  const pages: Chunk<G>[][] = [];
  const first: Chunk<G>[] = src.map((g) => ({ group: g.group, rows: g.rows, cont: false, start: 0 }));
  for (let start = 0; start < longest || pages.length === 0; start += Math.max(k, 1)) {
    const page = start === 0 ? first : [];
    for (const g of cols) if (g.rows.length > start) page.push({ group: g.group, rows: g.rows.slice(start, start + k), cont: start > 0, start });
    pages.push(page);
    if (k === 0) break;
  }
  return pages;
}

function deliveredDay(r: RecordingDetail): string | null {
  const days = r.cal.filter((c) => /^cal:\d\d-\d\d$/.test(c));
  return days.find((c) => r.cal_role[c] === 'delivered' || r.cal_role[c] === 'both') ?? (days.length === 1 ? (days[0] as string) : null);
}

/**
 * kol-rabbeinu's farbrengen pages, `/kol-rabbeinu/f/<yyyy>-<MM-DD>/`: one per year and delivered
 * day of the Rebbe's canonical `genre:farbrengen` recordings (kol-rabbeinu.md, "Data needs").
 */
function kolEvents(ctx: SiteCtx): Set<string> {
  return ctx.cache('maamarim:kol-events', () => {
    const out = new Set<string>();
    for (const r of ctx.model.rows) {
      if (!r.canonical || (r.src !== 'hm' && r.src !== 'otzer') || r.speaker_id !== REBBE || !r.genre.includes('genre:farbrengen')) continue;
      const day = deliveredDay(r);
      const y = yearNum(r.year[0] ?? '');
      if (day && y) out.add(`${y}-${day.slice(4)}`);
    }
    return out;
  });
}

/** The date line and kol-rabbeinu links for the Rebbe's recording(s): the farbrengen it was said at, else that day; that year. */
function sourceMeta(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const r of rows) {
    const day = deliveredDay(r);
    const y = yearNum(r.year[0] ?? '');
    const k = `${day ?? ''}|${y ?? ''}`;
    if (seen.has(k) || (!day && !y)) continue;
    seen.add(k);
    const when = [day ? dayHtml(ctx, day) : '', y ? `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>` : ''].filter(Boolean).join(' ');
    const links: string[] = [];
    const ev = day && y ? `${y}-${day.slice(4)}` : null;
    if (ev && kolEvents(ctx).has(ev)) links.push(`<a href="${KOL}/f/${esc(ev)}/">${s('thatFarbrengen')}</a>`);
    else if (day) links.push(`<a href="${KOL}/day/${esc(day.slice(4))}/">${s('thatDay')}</a>`);
    if (y) links.push(`<a href="${KOL}/year/${y}/">${s('thatYear')}</a>`);
    lines.push(`<li><span class="src-when">${s('said')} ${when}</span> <span class="src-kol">${s('inKol')}: ${links.join(' · ')}</span></li>`);
  }
  if (!lines.length) lines.push(`<li><span class="src-kol">${s('inKol')}: <a href="${KOL}/maamarim/">${s('kolMaamarim')}</a></span></li>`);
  return `<ul class="src-meta">${lines.join('')}</ul>`;
}

function langsHtml(ctx: SiteCtx, rows: RecordingDetail[]): string {
  const c = new Map<string, number>();
  for (const r of rows) if (r.l) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => ctx.t(l as 'he')).join(', ');
}

/** One teacher's column: the head, his rows in class order, then his unconfirmed rows. */
function column(ctx: SiteCtx, p: PieceInfo, sp: number | null, rows: RecordingDetail[], i: number, cont: boolean): string {
  const all = p.rows.filter((r) => r.speaker_id === sp);
  const secs = all.reduce((a, r) => a + (r.duration_s ?? 0), 0);
  const h = hrs(secs);
  const meta = [
    `${num(all.length)} ${all.length === 1 ? s('part1') : s('parts')}`,
    h > 0 ? `${num(h)} ${ctx.t('hours')}` : '',
    langsHtml(ctx, all),
  ].filter(Boolean).join(' <span class="ms-sep" aria-hidden="true">·</span> ');
  const sure = rows.filter((r) => r.piece_method !== 'dibur_only');
  const unsure = rows.filter((r) => r.piece_method === 'dibur_only');
  const body = (sure.length ? ctx.list(sure) : '') + (unsure.length
    ? `<div class="tc-unsure"><p class="tc-unsure-h">${s('notConfirmed')}</p>${ctx.list(unsure, { toolbar: false })}</div>`
    : '');
  const contMark = cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
  return `<section class="teacher-col" data-i="${i}" data-ms-queue aria-labelledby="tc-h${i}"><header class="tc-head"><h3 id="tc-h${i}">${ctx.speakerHtml(sp)}${contMark}</h3><p class="tc-meta">${meta}</p></header>${body}</section>`;
}

function header(ctx: SiteCtx, p: PieceInfo): string {
  const facts: string[] = [];
  if (p.parsha.length) facts.push(`<li><span class="pf-k">${s('parsha')}</span> ${p.parsha.map((x) => ctx.subjectHtml(x)).join(', ')}</li>`);
  if (p.occ.length) facts.push(`<li><span class="pf-k">${s('occasion')}</span> ${p.occ.map((x) => (/^cal:\d\d-\d\d$/.test(x) ? dayHtml(ctx, x) : ctx.subjectHtml(x))).join(', ')}</li>`);
  const st = ctx.stats(p.rows);
  const stats = [`${num(st.n)} ${st.n === 1 ? ctx.t('recording') : ctx.t('recordings')}`, st.h > 0 ? `${num(st.h)} ${ctx.t('hours')}` : '', st.speakers ? `${num(st.speakers)} ${ctx.t('speakers')}` : ''].filter(Boolean).join(' <span class="ms-sep" aria-hidden="true">·</span> ');
  // Kicker: whose maamar it is: the Rebbe, or the sefer and its Rebbe, each linking to its index.
  const kick: string[] = [];
  if (p.owner?.startsWith('work:')) {
    const href = ctx.href('site:sefer', () => true, { work: sidKey(p.owner) });
    kick.push(href ? `<a href="${esc(href)}">${ctx.subjectHtml(p.owner)}</a>` : ctx.subjectHtml(p.owner));
  }
  if (p.rebbe) {
    const href = ctx.href('site:rebbe', () => true, { rebbe: sidKey(p.rebbe) });
    kick.push(href ? `<a href="${esc(href)}">${ctx.subjectHtml(p.rebbe)}</a>` : ctx.subjectHtml(p.rebbe));
  }
  const kicker = kick.length ? `<p class="piece-kicker">${kick.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</p>` : '';
  return `<header class="piece-head ms-pagehead">${kicker}<h1><span class="piece-dh" dir="auto">${esc(p.label)}</span>${yearMark(p.year, 'piece-y', p.label)}</h1><p class="ms-sub"><span class="ms-stats">${stats}</span></p>${facts.length ? `<ul class="piece-facts">${facts.join('')}</ul>` : ''}</header>`;
}

function diburNote(ctx: SiteCtx, p: PieceInfo): string {
  if (!p.dibur) return '';
  return `<p class="piece-note" role="note"><strong>${s('notConfirmed')}.</strong> <span class="ui-en">${num(p.dibur)} of ${num(p.rows.length)} recordings here were ${esc(S.diburNote[0])}</span><span class="ui-he" lang="he" dir="rtl">${num(p.dibur)} מתוך ${num(p.rows.length)} ההקלטות כאן ${esc(S.diburNote[1])}</span></p>`;
}

const piece: ModuleDef = {
  name: 'site:piece',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const size = pageSize(p);
    const out: PageSpec[] = [];
    for (const pc of pieces(ctx).values()) {
      const groups: { group: G; rows: RecordingDetail[] }[] = [
        { group: 'source', rows: sortInClass(pc.rows.filter((r) => r.speaker_id === REBBE)) },
        ...teacherGroups(pc).map(([sp, rs]) => ({ group: sp as G, rows: [...sortInClass(rs.filter((r) => r.piece_method !== 'dibur_only')), ...sortInClass(rs.filter((r) => r.piece_method === 'dibur_only'))] })),
      ];
      const base = route.path.replace(':piece', pc.key);
      const chunks = slices(ctx, groups, size);
      const t = pc.year ? `${pc.label} ${hebYear(pc.year)}` : pc.label;
      chunks.forEach((c, i) => out.push({ path: pagePath(base, i + 1), vars: { piece: pc.key }, title: pageTitle({ he: t, en: t }, i + 1), data: { sid: pc.sid, chunks: c, paging: { base, page: i + 1, pages: chunks.length } } satisfies PiecePage }));
    }
    return out;
  },
  render(page, _route, ctx) {
    const { sid, chunks, paging } = page.data as PiecePage;
    const p = pieces(ctx).get(sid) as PieceInfo;
    const source = chunks.filter((c) => c.group === 'source').flatMap((c) => c.rows);
    const cols = chunks.filter((c) => c.group !== 'source');
    const out: string[] = [header(ctx, p), diburNote(ctx, p)];
    if (source.length) {
      out.push(`<section class="piece-source" data-ms-queue><h2>${s('source')}</h2>${sourceMeta(ctx, source)}${ctx.list(source)}</section>`);
    }
    if (cols.length) {
      const tabs = cols.length > 1
        ? `<div class="tc-tabs" role="radiogroup" aria-label="${esc(S.tabsLabel[0])}">${cols.map((c, i) => `<label><input type="radio" name="tc" value="${i}"${i === 0 ? ' checked' : ''}><span class="tc-tab">${ctx.speakerHtml(c.group as number | null)}</span></label>`).join('')}</div>`
        : '';
      const n = Math.min(cols.length, 4);
      out.push(`<section class="piece-teachers"><h2>${s('teachersCols')}</h2>${tabs}<div class="teacher-cols" style="--n:${n}">${cols.map((c, i) => column(ctx, p, c.group as number | null, c.rows, i, c.cont)).join('')}</div></section>`);
    } else if (paging.page === 1 && p.hasRebbe && p.speakers.length === 1) {
      out.push(`<p class="ms-note">${s('noClasses')}</p>`);
    }
    out.push(pagerHtml(ctx, paging));
    if (paging.page === 1 && p.siblings.length) {
      const all = pieces(ctx);
      const sib = p.siblings.map((x) => all.get(x)).filter((x): x is PieceInfo => !!x).sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
      out.push(`<section class="piece-same"><h2>${s('sameDh')}</h2><ul lang="he" dir="rtl" class="cat-list">${sib.map((x) => entry(ctx, x, { owner: true })).join('')}</ul></section>`);
    }
    return out.join('');
  },
};
export default piece;
