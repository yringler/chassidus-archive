/**
 * Helpers of the shaar-hayichud site (docs/minisites/shaar-hayichud.md). Not a module: no route names it.
 *
 * Everything here is a field, never a title: a class's chapter is its `section`, and which of a teacher's times through the
 * sefer it belongs to is its `round`. Rabbi Walters's first recording of chapters 1, 2 and 10 (round `original`) was replaced by a
 * later one, and stands only under More (the owner, 2026-12-30).
 */
import type { Bilingual, FollowChapter, RecordingDetail, Subject } from '@tlt/data/types';
import { bi, type SiteCtx } from '../../../build/context';
import { openTexts } from '../../../framework/modules/follow-text';
import { bySpeaker, rowsUnder, secId, sections, sortInClass, type Sec } from '../../../framework/modules/util';

export const WORK = 'work:shaar_hayichud_mitteler';
export const BOOK = 'shaar_hayichud_mitteler';
const ORIGINAL = 'original';

export const isOriginal = (r: RecordingDetail): boolean => r.round?.key === ORIGINAL;

/** The site's classes without those that a later recording replaced. */
export const current = (ctx: SiteCtx): RecordingDetail[] => ctx.cache('sh:current', () => ctx.rows.filter((r) => !isOriginal(r)));

/** The chapters that have classes, in the order of the sefer. */
export function chapters(ctx: SiteCtx): Subject[] {
  return ctx.cache('sh:chapters', () => {
    const work = ctx.subject(WORK);
    if (!work) throw new Error(`shaar-hayichud: ${WORK} is not in subjects.json`);
    return [...(ctx.model.children.get(work.i) ?? [])].filter((s) => s.n !== null && rowsUnder(ctx, current(ctx), s.sid).length > 0).sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
  });
}

export const chapterHref = (ctx: SiteCtx, s: Subject): string => ctx.href('site:section', () => true, { n: String(s.n) }) as string;

/** A chapter's text page, when a class reads from it. */
export const textOf = (ctx: SiteCtx, sid: string): (FollowChapter & { page: string }) | undefined => openTexts(ctx, BOOK).find((c) => c.sids.includes(sid));

const NONE: Bilingual = { en: 'Other', he: 'אחר' };

/** One teacher's rows, under a heading for each round when there is more than one; each in the order they were given. */
function byRound(ctx: SiteCtx, rows: readonly RecordingDetail[]): string {
  const at = new Map<string, RecordingDetail[]>();
  for (const r of rows) at.set(r.round?.key ?? '', [...(at.get(r.round?.key ?? '') ?? []), r]);
  const list = (rs: RecordingDetail[]): string => ctx.list(sortInClass(rs), { toolbar: false, oneSpeaker: true });
  if (at.size < 2) return list([...rows]);
  return [...at.values()].sort((a, b) => (a[0]?.round?.ord ?? 1e6) - (b[0]?.round?.ord ?? 1e6)).map((rs) => {
    const name = rs[0]?.round ?? NONE;
    return `<div class="ms-sub"><h3 class="ms-subhead">${bi(name.en, name.he)} <span class="ms-n">${rs.length}</span></h3>${list(rs)}</div>`;
  }).join('');
}

/** `rows` as a page's groups, one for each teacher. */
export const teacherSecs = (ctx: SiteCtx, rows: readonly RecordingDetail[]): Sec[] =>
  bySpeaker([...rows]).map(([sp, rs]) => ({
    id: sp === null ? 't-none' : `t-${sp}`, label: sp === null ? bi('Teacher not named', 'מגיד השיעור לא צוין') : ctx.speakerHtml(sp), count: rs.length, hours: ctx.stats(rs).hours, sp, body: byRound(ctx, rs),
  }));

export const teacherSections = (ctx: SiteCtx, rows: readonly RecordingDetail[]): string => sections(ctx, teacherSecs(ctx, rows));

export const ORIGINAL_ID = secId('g-', ORIGINAL);
