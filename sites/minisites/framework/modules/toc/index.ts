/**
 * toc: a work's sections as a grid with counts. Sections with a numeric tail form the
 * grid; the others (front matter …) a row above it. A child that has children of its own
 * becomes a group with its own grid (three-level works).
 * params: { work: sid, hide_empty?: false }
 * Cells link to the `section` route whose params.work is the cell's parent.
 */
import type { Subject } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { bigNumber, bool, need, numericTail, rowsUnder } from '../util';

function cell(ctx: SiteCtx, s: Subject, parentSid: string, hideEmpty: boolean): string {
  const rows = rowsUnder(ctx, ctx.rows, s.sid);
  if (!rows.length && hideEmpty) return '';
  const n = numericTail(s.sid);
  const href = rows.length ? ctx.href('section', (p) => p['work'] === parentSid, { n: ctx.sectionKey(s.sid) }) : null;
  const st = ctx.stats(rows);
  const mark = n !== null ? `<span class="ms-cell-num">${bigNumber(n, s.sid)}</span>` : `<span class="ms-cell-label">${ctx.subjectHtml(s.sid)}</span>`;
  const meta = rows.length
    ? `<span class="ms-cell-meta"><span class="ms-n">${num(st.n)}</span>${st.speakers ? ` <span class="ms-cell-sp">· ${num(st.speakers)} ${ctx.t('speakers')}</span>` : ''}</span>`
    : `<span class="ms-cell-meta ms-empty">${ctx.t('missing')}</span>`;
  const label = n !== null ? `<span class="ms-cell-sub">${ctx.subjectHtml(s.sid)}</span>` : '';
  const inner = `${mark}${label}${meta}`;
  return `<li class="ms-cell${rows.length ? '' : ' ms-cell-empty'}" data-sid="${esc(s.sid)}">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
}

function grid(ctx: SiteCtx, parent: Subject, hideEmpty: boolean, depth: number): string {
  const kids = ctx.model.children.get(parent.i) ?? [];
  const numbered = kids.filter((k) => numericTail(k.sid) !== null && !(ctx.model.children.get(k.i)?.length));
  const nested = kids.filter((k) => ctx.model.children.get(k.i)?.length);
  const front = kids.filter((k) => numericTail(k.sid) === null && !(ctx.model.children.get(k.i)?.length));
  numbered.sort((a, b) => (numericTail(a.sid) ?? 0) - (numericTail(b.sid) ?? 0));
  const out: string[] = [];
  const fr = front.map((k) => cell(ctx, k, parent.sid, hideEmpty)).join('');
  if (fr) out.push(`<ul class="ms-toc-front" aria-label="front matter">${fr}</ul>`);
  const g = numbered.map((k) => cell(ctx, k, parent.sid, hideEmpty)).join('');
  if (g) out.push(`<ul class="ms-toc-grid">${g}</ul>`);
  for (const k of nested) {
    const rows = rowsUnder(ctx, ctx.rows, k.sid);
    if (!rows.length && hideEmpty) continue;
    const body = grid(ctx, k, hideEmpty, depth + 1);
    if (!body) continue;
    const h = depth === 0 ? 'h2' : 'h3';
    out.push(`<section class="ms-toc-sub"><${h}>${ctx.subjectHtml(k.sid)} ${ctx.statsHtml(rows)}</${h}>${body}</section>`);
  }
  return out.join('');
}

const toc: ModuleDef = {
  name: 'toc',
  pages(route, ctx) {
    const work = need(route.params ?? {}, 'work', 'toc');
    const s = ctx.subject(work);
    if (!s) throw new Error(`module toc: subject ${work} is not in subjects.json`);
    return [{ path: route.path, vars: {}, title: route.title ?? { he: s.label_he ?? work, en: s.label_en ?? s.label_he ?? work } }];
  },
  render(_page, route, ctx) {
    const p = route.params ?? {};
    const work = need(p, 'work', 'toc');
    const s = ctx.subject(work) as Subject;
    const rows = rowsUnder(ctx, ctx.rows, work);
    return pageHead(ctx, ctx.subjectHtml(work), ctx.statsHtml(rows, true)) + `<div class="ms-toc">${grid(ctx, s, bool(p, 'hide_empty', false), 0)}</div>`;
  },
};
export default toc;
