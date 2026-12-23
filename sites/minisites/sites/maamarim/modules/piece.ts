/**
 * maamarim's piece page (maamarim.md, "Pages"): one maamar.
 * - a catalogue-card header: the ד"ה large, the year small, whose it is, parsha and occasion;
 *   a breadcrumb (the sefer or Rebbe it belongs to) and prev / next among that owner's maamarim;
 * - the Rebbe's own recording first, with the date it was said and links to the farbrengen it
 *   was said at (else that date) and that year in `kol-rabbeinu`;
 * - the classes. A short piece (COLS_MAX rows or fewer, COL_ROWS a teacher) keeps every teacher as a column (up to
 *   four across on a desk, tabs on a phone). A longer one opens as a "Who teaches this" table
 *   over one closed group per teacher (DESIGN C3, C2); teachers with one class share a last
 *   group; a teacher with more than RANGE_MIN parts has his parts in closed runs of 20 inside
 *   his group. A piece with one teacher is a part strip over runs of 20 (C6). Rows matched on
 *   the opening words only (`dibur_only`) sit under a "year not confirmed" note;
 * - other maamarim with the same ד"ה.
 * A piece over 200 rows (the framework's page size) is split at `page/<n>/` between groups;
 * the index on every page lists every group. A "piece" that is really one teacher's whole
 * course filed under one name (`courseLike`) lists its classes by the section they are on.
 * Pages at `/m/<10-hex key>/`.
 * params: none
 */
import type { RecordingDetail } from '@tlt/data/types';
import { gematriya } from '@hebcal/core';
import { bi, esc, type Crumb, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import {
  chunkGroups, dayHtml, group, pagePath, pagerHtml, PAGE_SIZE, pageTitle, partStrip, secId, sectionIndex, siblings, sortInClass, whoTable, yearNum, type Chunk, type Paging, type Teach,
} from '../../../framework/modules/util';
import { hebYear } from '../../../framework/modules/course/index';
import { guideLine } from '../../../framework/modules/guide/index';
import { courseLike, entry, hrs, pieceHref, pieces, REBBE, s, S, sidKey, sortKey, teacherGroups, yearMark, type PieceInfo } from './lib';
import { passagesHref } from './passages';
import { seferOrder } from './sefer';

/** Rows (the Rebbe's and the classes) that still fit as columns side by side. */
const COLS_MAX = 8;
/** …and no column longer than this (a column row is about 120 px tall in a column). */
const COL_ROWS = 3;
/** A teacher's group with more parts than this has them in runs of 20 inside. */
const RANGE_MIN = 40;
const RUN = 20;

/** One top-level group of a long piece: a teacher, the one-class teachers, a run of parts, or a section. */
interface Grp { id: string; label: string; rows: RecordingDetail[]; sp?: number | null; kind: 'teacher' | 'singles' | 'run' | 'section' | 'unsure' }
interface PiecePage { sid: string; mode: 'cols' | 'groups'; groups: Chunk<number>[]; paging: Paging }

const KOL = '/kol-rabbeinu';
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
  if (p.extUrl && p.extSrc) {
    const host = p.extSrc === 'chabadorg' ? 'Chabad.org' : 'ChabadLibrary.org';
    facts.push(`<li><span class="pf-k">${s('text')}</span> <a href="${esc(p.extUrl)}" rel="external noopener">${s('readAt')} ${host}</a></li>`);
  }
  if (p.occ.length) facts.push(`<li><span class="pf-k">${s('occasion')}</span> ${p.occ.map((x) => (/^cal:\d\d-\d\d$/.test(x) ? dayHtml(ctx, x) : ctx.subjectHtml(x))).join(', ')}</li>`);
  // One of the Basi LeGani maamarim: its chapter, and the page of all of them.
  const bl = ctx.model.basiLegani;
  const at = bl?.maamarim.find((x) => x.piece === p.sid);
  const all = ctx.href('site:basi');
  if (bl && all && (at || p.sid === bl.hemshech)) facts.push(`<li>${at ? `<span class="pf-k">${bi(`Chapter ${at.chapter}`, `פרק ${gematriya(at.chapter)}`)}</span> ` : ''}<a href="${esc(all)}">${s('basiAll')}</a></li>`);
  const guide = guideLine(ctx, p.sid);
  if (guide) facts.push(`<li>${guide}</li>`);
  const by = passagesHref(ctx, p);
  if (by) facts.push(`<li><a href="${esc(by)}">${s('passages')}</a> <span class="ms-n">(AI)</span></li>`);
  const st = ctx.stats(p.rows);
  const stats = [`${num(st.n)} ${st.n === 1 ? ctx.t('recording') : ctx.t('recordings')}`, st.h > 0 ? `${num(st.h)} ${ctx.t('hours')}` : '', st.speakers ? `${num(st.speakers)} ${st.speakers === 1 ? s('teacher1') : ctx.t('speakers')}` : ''].filter(Boolean).join(' <span class="ms-sep" aria-hidden="true">·</span> ');
  // Kicker: whose maamar it is: the Rebbe, or the sefer and its Rebbe, each linking to its index.
  const kick: string[] = [];
  if (p.owner?.startsWith('work:')) {
    const href = ctx.href('site:sefer', () => true, { work: sidKey(p.owner) });
    kick.push(href ? `<a href="${esc(href)}">${ctx.subjectHtml(p.owner)}</a>` : ctx.subjectHtml(p.owner));
    // The sefer is inferred from the recordings' filing, not from the maamar's sid or a source list (pipeline d1-7).
    if (p.workMethod === 'recordings') kick[kick.length - 1] += ` <span class="piece-inferred">(${s('workInferred')})</span>`;
  }
  if (p.rebbe) {
    const href = ctx.href('site:rebbe', () => true, { rebbe: sidKey(p.rebbe) });
    kick.push(href ? `<a href="${esc(href)}">${ctx.subjectHtml(p.rebbe)}</a>` : ctx.subjectHtml(p.rebbe));
  }
  const kicker = kick.length ? `<p class="piece-kicker">${kick.join(' <span class="ms-sep" aria-hidden="true">·</span> ')}</p>` : '';
  return `<header class="piece-head ms-pagehead">${kicker}<h1><span class="piece-dh" dir="auto">${esc(p.label)}</span>${yearMark(p, 'piece-y')}</h1><p class="ms-sub"><span class="ms-stats">${stats}</span></p>${facts.length ? `<ul class="piece-facts">${facts.join('')}</ul>` : ''}</header>`;
}

function diburNote(ctx: SiteCtx, p: PieceInfo): string {
  if (!p.dibur) return '';
  return `<p class="piece-note" role="note"><strong>${s('notConfirmed')}.</strong> <span class="ui-en">${num(p.dibur)} of ${num(p.rows.length)} recordings here were ${esc(S.diburNote[0])}</span><span class="ui-he" lang="he" dir="rtl">${num(p.dibur)} מתוך ${num(p.rows.length)} ההקלטות כאן ${esc(S.diburNote[1])}</span></p>`;
}


/** "Parts 21–40" (bilingual). */
function runLabel(from: number, to: number): string {
  return `<span class="ui-en">${S.partsRun[0]} ${from}–${to}</span><span class="ui-he" lang="he" dir="rtl">${S.partsRun[1]} ${from}–${to}</span>`;
}

const isSure = (r: RecordingDetail) => r.piece_method !== 'dibur_only';

/** The deepest of a row's sections (the maamar it is on, for a course filed as one piece). */
function deepestSection(ctx: SiteCtx, r: RecordingDetail): string | null {
  let best: string | null = null;
  let bd = -1;
  for (const sid of r.section) {
    let d = 0;
    for (let x = ctx.subject(sid); x && x.parent !== null; x = ctx.model.subjects[x.parent]) d++;
    if (d > bd) { best = sid; bd = d; }
  }
  return best;
}

/** The groups of a long piece, in page order (memoised). */
function grpsOf(ctx: SiteCtx, p: PieceInfo): Grp[] {
  return ctx.cache(`maamarim:grps:${p.sid}`, () => {
    const classes = p.rows.filter((r) => r.speaker_id !== REBBE);
    if (courseLike(ctx, p)) {
      const by = new Map<string | null, RecordingDetail[]>();
      for (const r of sortInClass(classes)) {
        const k = deepestSection(ctx, r);
        by.set(k, [...(by.get(k) ?? []), r]);
      }
      const ord = (k: string | null) => (k === null ? 1e9 : (ctx.subject(k)?.ord ?? 1e8));
      return [...by.entries()].sort((a, b) => ord(a[0]) - ord(b[0]) || b[1].length - a[1].length).map(([k, rs]) => ({
        id: secId('s-', k ? ctx.sectionKey(k) : 'none'), label: k ? ctx.subjectHtml(k) : ctx.t('other'), rows: rs, kind: 'section' as const,
      }));
    }
    const tg = teacherGroups(p);
    if (tg.length === 1) {
      const [sp, rs] = tg[0] as [number | null, RecordingDetail[]];
      const out: Grp[] = [];
      // Runs of about RUN parts (21 parts are 11 + 10, not 20 + 1); unconfirmed rows in runs of their own.
      const runs = (l: RecordingDetail[], unsure: boolean) => {
        // More than 12 rows open would pass two screens: then at least two closed runs.
        const size = Math.ceil(l.length / Math.max(l.length > 12 ? 2 : 1, Math.ceil(l.length / RUN)));
        for (let i = 0; i < l.length; i += size) {
          const to = Math.min(l.length, i + size);
          const lab = runLabel(i + 1, to);
          out.push(unsure
            ? { id: `u-${i + 1}`, label: `${s('notConfirmed')}${l.length > size ? ` <span class="ms-sep" aria-hidden="true">·</span> ${lab}` : ''}`, rows: l.slice(i, to), sp, kind: 'unsure' }
            : { id: `p-${i + 1}`, label: lab, rows: l.slice(i, to), sp, kind: 'run' });
        }
      };
      runs(sortInClass(rs.filter(isSure)), false);
      runs(sortInClass(rs.filter((r) => !isSure(r))), true);
      return out;
    }
    const singles = tg.filter(([, rs]) => rs.length === 1);
    const fold = singles.length >= 2;
    // The order of the who-teaches table: most classes, then most hours.
    const secs = (rs: RecordingDetail[]) => hrs(rs.reduce((a, r) => a + (r.duration_s ?? 0), 0));
    const kept = tg.filter(([, rs]) => !fold || rs.length > 1).sort((a, b) => b[1].length - a[1].length || secs(b[1]) - secs(a[1]));
    const out: Grp[] = kept.map(([sp, rs]) => ({
      id: secId('t-', sp ?? 'none'), label: ctx.speakerHtml(sp), sp, kind: 'teacher' as const,
      rows: [...sortInClass(rs.filter(isSure)), ...sortInClass(rs.filter((r) => !isSure(r)))],
    }));
    if (fold) out.push({ id: 't-one', label: ctx.t('oneEach'), rows: singles.flatMap(([, rs]) => rs), kind: 'singles' });
    return out;
  });
}

/** Rows of a teacher group: sure rows (in runs of 20 when many), then the unconfirmed ones. */
function teacherBody(ctx: SiteCtx, g: Grp, rows: RecordingDetail[], start: number): string {
  const sure = rows.filter(isSure);
  const unsure = rows.filter((r) => !isSure(r));
  let body = '';
  if ((g.kind === 'teacher' || g.kind === 'section') && sure.length > RANGE_MIN) {
    for (let i = 0; i < sure.length; i += RUN) {
      const from = start + i + 1;
      const to = start + Math.min(sure.length, i + RUN);
      body += group(runLabel(from, to), ctx.list(sure.slice(i, i + RUN), { toolbar: false, cls: 'ms-list-c' }), { id: `${g.id}-p-${from}`, count: to - from + 1, level: 3, open: false });
    }
  } else if (sure.length) body += ctx.list(sure, { toolbar: false, cls: 'ms-list-c' });
  if (unsure.length) body += `<div class="tc-unsure"><p class="tc-unsure-h">${s('notConfirmed')}</p>${ctx.list(unsure, { toolbar: false, cls: 'ms-list-c' })}</div>`;
  return body;
}

function langCodes(rows: RecordingDetail[]): string[] {
  const c = new Map<string, number>();
  for (const r of rows) if (r.l) c.set(r.l, (c.get(r.l) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l);
}

/** Where group `gi` is: `#id` on this page, else its page's path with the fragment. */
function grpHref(ctx: SiteCtx, pd: PiecePage, all: Chunk<number>[][], gi: number, id: string): string {
  const at = all.findIndex((pg) => pg.some((c) => c.group === gi && !c.cont));
  return at < 0 || at + 1 === pd.paging.page ? `#${id}` : `${ctx.base}${pagePath(pd.paging.base, at + 1)}#${id}`;
}

function groupsHtml(ctx: SiteCtx, p: PieceInfo, pd: PiecePage): string {
  const gs = grpsOf(ctx, p);
  const all = pageChunks(ctx, p);
  const kind = gs[0]?.kind;
  let index = '';
  if (kind === 'teacher' || kind === 'singles') {
    const teach: Teach[] = gs.filter((g) => g.kind === 'teacher').map((g) => ({
      sp: g.sp ?? null, langs: langCodes(g.rows), classes: g.rows.length, hours: hrs(g.rows.reduce((a, r) => a + (r.duration_s ?? 0), 0)),
      href: grpHref(ctx, pd, all, gs.indexOf(g), g.id),
    }));
    const one = gs.findIndex((g) => g.kind === 'singles');
    if (one >= 0) {
      for (const r of (gs[one] as Grp).rows) teach.push({ sp: r.speaker_id, langs: r.l ? [r.l] : [], classes: 1, hours: hrs(r.duration_s ?? 0), href: '#t-one' });
    }
    index = whoTable(ctx, teach, one >= 0 ? { singles: grpHref(ctx, pd, all, one, 't-one') } : {});
  } else if (kind === 'run' || kind === 'unsure') {
    const lis = gs.map((g, i) => `<li><a href="${esc(grpHref(ctx, pd, all, i, g.id))}">${g.kind === 'run' ? `${num(Number(g.id.slice(2)))}–${num(Number(g.id.slice(2)) + g.rows.length - 1)}` : g.kind === 'unsure' && g.id !== 'u-1' ? `${num(Number(g.id.slice(2)))}–${num(Number(g.id.slice(2)) + g.rows.length - 1)}` : s('notConfirmed')}</a></li>`).join('');
    index = gs.length > 1 ? `<nav class="ms-strip" data-sec-index data-grid="parts" aria-label="${esc(S.partsRun[0])}" data-he-label="${esc(S.partsRun[1])}"><ol>${lis}</ol></nav>` : '';
  } else {
    index = sectionIndex(ctx, gs.map((g, i) => {
      const href = grpHref(ctx, pd, all, i, g.id);
      return href.startsWith('#') ? { id: g.id, label: g.label, count: g.rows.length, body: 'x' } : { id: g.id, label: g.label, count: g.rows.length, href };
    }));
  }
  const body = pd.groups.map((c) => {
    const g = gs[c.group] as Grp;
    const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
    const inner = g.kind === 'teacher' || g.kind === 'section' ? teacherBody(ctx, g, c.rows, c.start) : ctx.list(c.rows, { toolbar: false, cls: 'ms-list-c' });
    return group(g.label + cont, inner, { id: c.cont ? `${g.id}-c` : g.id, count: c.rows.length, level: 2, open: pd.groups.length === 1, ...(g.sp !== undefined && g.kind === 'teacher' ? { sp: g.sp, cls: 'ms-group-sp' } : {}) });
  }).join('');
  const note = courseLike(ctx, p)
    ? `<p class="piece-note" role="note">${bilingual(S.courseNote, ctx.speakerHtml(p.speakers[0] ?? null), num(p.rows.length), num(gs.length))}</p>`
    : '';
  const head = courseLike(ctx, p) ? s('bySection') : kind === 'run' || kind === 'unsure' ? `${s('classes')} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.speakerHtml(gs[0]?.sp ?? null)}` : s('teachersCols');
  return `<section class="piece-teachers piece-groups" data-ms-queue><h2>${head}</h2>${note}${index}${body}</section>`;
}

/** `{a}` `{n}` `{m}` in both strings. */
function bilingual(t: readonly [string, string], a: string, n: string, m: string): string {
  const f = (x: string) => x.replace('{a}', a).replace('{n}', n).replace('{m}', m);
  return `<span class="ui-en">${f(t[0])}</span><span class="ui-he" lang="he" dir="rtl">${f(t[1])}</span>`;
}

function mode(ctx: SiteCtx, p: PieceInfo): 'cols' | 'groups' {
  const longest = Math.max(0, ...teacherGroups(p).map(([, rs]) => rs.length));
  return p.rows.length <= COLS_MAX && longest <= COL_ROWS && !courseLike(ctx, p) ? 'cols' : 'groups';
}

/** The pages of a long piece: groups in order, at most PAGE_SIZE rows a page. */
function pageChunks(ctx: SiteCtx, p: PieceInfo): Chunk<number>[][] {
  return ctx.cache(`maamarim:pchunks:${p.sid}`, () => {
    // Whole groups, packed in order; only a group longer than a page is split.
    const pages: Chunk<number>[][] = [];
    let cur: Chunk<number>[] = [];
    let n = 0;
    grpsOf(ctx, p).forEach((g, i) => {
      if (g.rows.length > PAGE_SIZE) {
        if (cur.length) pages.push(cur);
        const parts = chunkGroups(ctx, [{ group: i, rows: g.rows }], PAGE_SIZE);
        pages.push(...parts.slice(0, -1));
        cur = parts[parts.length - 1] ?? [];
        n = cur.reduce((a, c) => a + c.rows.length, 0);
        return;
      }
      if (n + g.rows.length > PAGE_SIZE && cur.length) {
        pages.push(cur);
        cur = [];
        n = 0;
      }
      cur.push({ group: i, rows: g.rows, cont: false, start: 0 });
      n += g.rows.length;
    });
    if (cur.length || !pages.length) pages.push(cur);
    return pages;
  });
}

/** Breadcrumb: the site, the Rebbe, then the sefer the maamar is in. */
export function trailOf(ctx: SiteCtx, p: PieceInfo): Crumb[] {
  const out: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }];
  if (p.rebbe) {
    const href = ctx.href('site:rebbe', () => true, { rebbe: sidKey(p.rebbe) });
    if (href) out.push({ href, label: ctx.subjectHtml(p.rebbe) });
  }
  if (p.owner?.startsWith('work:')) {
    const href = ctx.href('site:sefer', () => true, { work: sidKey(p.owner) });
    if (href) out.push({ href, label: ctx.subjectHtml(p.owner) });
  }
  return out;
}

/**
 * Each maamar's place among its owner's: a sefer's in the sefer page's order (by section), a
 * Rebbe's by year (undated last, by ד"ה).
 */
function ownerSeq(ctx: SiteCtx): Map<string, { list: PieceInfo[]; i: number }> {
  return ctx.cache('maamarim:owner-seq', () => {
    const by = new Map<string, PieceInfo[]>();
    for (const p of pieces(ctx).values()) if (p.owner) by.set(p.owner, [...(by.get(p.owner) ?? []), p]);
    const out = new Map<string, { list: PieceInfo[]; i: number }>();
    for (const [owner, l] of by) {
      const list = owner.startsWith('work:')
        ? seferOrder(ctx, owner)
        : l.sort((a, b) => (a.year ?? 1e5) - (b.year ?? 1e5) || sortKey(a.label).localeCompare(sortKey(b.label), 'he'));
      list.forEach((p, i) => out.set(p.sid, { list, i }));
    }
    return out;
  });
}

function sibNav(ctx: SiteCtx, p: PieceInfo): string {
  const seq = ownerSeq(ctx).get(p.sid);
  if (!seq || seq.list.length < 2) return '';
  const l = (x: PieceInfo | undefined) => (x ? { href: pieceHref(ctx, x), label: `<span dir="auto">${esc(x.label)}</span>${yearMark(x, 'cat-y')}` } : null);
  return siblings(ctx, { label: S.maamarim[0], prev: l(seq.list[seq.i - 1]), next: l(seq.list[seq.i + 1]), at: [seq.i + 1, seq.list.length] });
}

const piece: ModuleDef = {
  name: 'site:piece',
  pages(route, ctx) {
    const out: PageSpec[] = [];
    for (const pc of pieces(ctx).values()) {
      const base = route.path.replace(':piece', pc.key);
      const t = pc.year ? `${pc.label} ${hebYear(pc.year)}` : pc.label;
      const trail = trailOf(ctx, pc);
      const crumb = `<span dir="auto">${esc(pc.label)}</span>`;
      if (mode(ctx, pc) === 'cols') {
        out.push({ path: base, vars: { piece: pc.key }, title: { he: t, en: t }, trail, crumb, data: { sid: pc.sid, mode: 'cols', groups: [], paging: { base, page: 1, pages: 1 } } satisfies PiecePage });
        continue;
      }
      const chunks = pageChunks(ctx, pc);
      chunks.forEach((c, i) => out.push({
        path: pagePath(base, i + 1), vars: { piece: pc.key }, title: pageTitle({ he: t, en: t }, i + 1), trail, crumb,
        data: { sid: pc.sid, mode: 'groups', groups: c, paging: { base, page: i + 1, pages: chunks.length } } satisfies PiecePage,
      }));
    }
    return out;
  },
  render(page, _route, ctx) {
    const pd = page.data as PiecePage;
    const p = pieces(ctx).get(pd.sid) as PieceInfo;
    const first = pd.paging.page === 1;
    const source = first ? sortInClass(p.rows.filter((r) => r.speaker_id === REBBE)) : [];
    const nav = sibNav(ctx, p);
    const out: string[] = [header(ctx, p), nav, first ? diburNote(ctx, p) : ''];
    if (source.length) out.push(`<section class="piece-source" data-ms-queue><h2>${s('source')}</h2>${sourceMeta(ctx, source)}${ctx.list(source)}</section>`);
    if (pd.mode === 'cols') {
      const cols = teacherGroups(p).map(([sp, rs]) => ({ sp, rows: [...sortInClass(rs.filter(isSure)), ...sortInClass(rs.filter((r) => !isSure(r)))] }));
      if (cols.length) {
        const tabs = cols.length > 1
          ? `<div class="tc-tabs" role="radiogroup" aria-label="${esc(S.tabsLabel[0])}">${cols.map((c, i) => `<label><input type="radio" name="tc" value="${i}"${i === 0 ? ' checked' : ''}><span class="tc-tab">${ctx.speakerHtml(c.sp)}</span></label>`).join('')}</div>`
          : '';
        out.push(`<section class="piece-teachers"><h2>${s('teachersCols')}</h2>${tabs}<div class="teacher-cols" style="--n:${Math.min(cols.length, 4)}">${cols.map((c, i) => column(ctx, p, c.sp, c.rows, i, false)).join('')}</div></section>`);
      } else if (p.hasRebbe && p.speakers.length === 1) out.push(`<p class="ms-note">${s('noClasses')}</p>`);
    } else {
      if (pd.paging.pages > 1) out.push(`<p class="ms-note" data-paged-why>${bilingual(S.pagedWhy, '', num(p.rows.length), num(pd.paging.pages))}</p>`);
      out.push(groupsHtml(ctx, p, pd));
      out.push(pagerHtml(ctx, pd.paging));
    }
    if (first && p.siblings.length) {
      const all = pieces(ctx);
      const sib = p.siblings.map((x) => all.get(x)).filter((x): x is PieceInfo => !!x).sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
      out.push(`<section class="piece-same"><h2>${s('sameDh')}</h2><ul lang="he" dir="rtl" class="cat-list">${sib.map((x) => entry(ctx, x, { owner: true })).join('')}</ul></section>`);
    }
    if (nav) out.push(nav.replace('<nav class="ms-sibs"', '<nav class="ms-sibs ms-sibs-foot"'));
    return out.join('');
  },
};
export default piece;
