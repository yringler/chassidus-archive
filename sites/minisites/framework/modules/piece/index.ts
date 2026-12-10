/**
 * piece: one maamar — the source recording first, then every class on it, by teacher.
 * params:
 *   where?: expr
 *   source_speaker?: 87      whose recording is "the source"
 *   min?: 1                  pieces with fewer canonical rows in the selection are left out
 * Without `:piece` in the path: the list of pieces with counts.
 */
import type { Piece, RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../shared/format';
import { hebYear } from '../course/index';
import { bySpeaker, group, numParam, sortInClass, type Params } from '../util';

function pieceRows(ctx: SiteCtx, p: Params): Map<string, RecordingDetail[]> {
  return ctx.cache(`pieces:${JSON.stringify(p['where'] ?? null)}`, () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.filter(ctx.rows, p['where'])) if (r.piece_sid) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
    return m;
  });
}

function key(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return (s?.slug ?? sid).replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase();
}

function label(ctx: SiteCtx, sid: string): string {
  const pc: Piece | undefined = ctx.model.pieces.get(sid);
  const s = ctx.subject(sid);
  const t = pc?.label_he ?? s?.label_he ?? s?.label_en ?? sid;
  return `<span dir="auto">${esc(t)}</span>${pc?.year ? ` <span class="ms-year">${hebYear(pc.year)}</span>` : ''}`;
}

const piece: ModuleDef = {
  name: 'piece',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const title = route.title ?? { he: 'מאמרים', en: 'Maamarim' };
    if (!route.path.includes(':piece')) return [{ path: route.path, vars: {}, title }];
    const min = numParam(p, 'min', 1);
    return [...pieceRows(ctx, p).entries()].filter(([, rs]) => rs.length >= min).map(([sid]) => {
      const s = ctx.subject(sid);
      const t = ctx.model.pieces.get(sid)?.label_he ?? s?.label_he ?? sid;
      return { path: route.path.replace(':piece', key(ctx, sid)), vars: { piece: key(ctx, sid) }, title: { he: t, en: s?.label_en ?? t }, data: sid };
    });
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const all = pieceRows(ctx, p);
    if (page.data === undefined) {
      const min = numParam(p, 'min', 1);
      const items = [...all.entries()].filter(([, rs]) => rs.length >= min).sort((a, b) => b[1].length - a[1].length).map(([sid, rs]) => {
        const href = ctx.href('piece', () => true, { piece: key(ctx, sid) });
        const inner = `<span class="ms-idx-t">${label(ctx, sid)}</span> <span class="ms-n">${num(rs.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
      });
      return pageHead(ctx, ctx.b(page.title)) + (items.length ? `<ul class="ms-index">${items.join('')}</ul>` : '');
    }
    const sid = page.data as string;
    const rows = all.get(sid) ?? [];
    const src = numParam(p, 'source_speaker', 87);
    const source = sortInClass(rows.filter((r) => r.speaker_id === src));
    const classes = rows.filter((r) => r.speaker_id !== src);
    const pc = ctx.model.pieces.get(sid);
    const owner = pc?.owner ? `<p class="ms-sub">${ctx.subjectHtml(pc.owner)}</p>` : '';
    const srcHtml = source.length ? `<section class="ms-piece-source"><h2>${ctx.t('source_recording')}</h2>${ctx.list(source, { toolbar: false })}</section>` : '';
    const cls = classes.length
      ? `<section class="ms-piece-classes"><h2>${ctx.t('classes')}</h2>${bySpeaker(classes).map(([sp, rs]) => group(ctx.speakerHtml(sp), ctx.list(sortInClass(rs), { toolbar: false }), { count: rs.length })).join('')}</section>`
      : '';
    return `${pageHead(ctx, label(ctx, sid), ctx.statsHtml(rows, true))}${owner}<div class="ms-piece" data-ms-queue>${srcHtml}${cls}</div>`;
  },
};
export default piece;
