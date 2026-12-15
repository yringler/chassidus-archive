/**
 * reb-fishel's English Likkutei Sichos (course `sichos` in lib.ts), one page (`/likkutei-sichos/`):
 * the rows by volume (their volume `section`, `Subject.level` `volume`, in `Subject.ord` order,
 * labelled by `Subject.short`), and inside a volume by sicha (`piece_sid`, `piece_method`
 * `ls_sicha`: `piece:likkutei_sichos:0:v<vol>_<occasion>[_<n>]`, in the volume's order,
 * `Subject.ord`), each sicha's classes in HM's folder order (`units[].ord`). A volume's classes
 * with no sicha follow its sichos; the rows of HM's "Project Likkutei Sichos" folder
 * (`units`, courses.sichos_unit) that carry no volume come last.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { bi, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { conf, nh, note, ordIn, rowsOf, sichosVolumes, t2 } from './lib';

interface Group { vol: string | null; rows: RecordingDetail[] }

function groups(ctx: SiteCtx): Group[] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rowsOf(ctx, 'sichos')) {
    const v = sichosVolumes(ctx, r)[0] ?? null;
    m.set(v, [...(m.get(v) ?? []), r]);
  }
  const ord = (v: string | null) => (v ? (ctx.subject(v)?.ord ?? 1e6) : 2e6);
  return [...m.entries()].sort((a, b) => ord(a[0]) - ord(b[0])).map(([vol, rows]) => ({ vol, rows }));
}

/** A volume's rows by sicha, sichos in the volume's order, rows with no sicha last. */
function bySicha(ctx: SiteCtx, rows: RecordingDetail[]): { piece: string | null; rows: RecordingDetail[] }[] {
  const uid = conf(ctx).sichos_unit;
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) {
    const k = r.piece_method === 'ls_sicha' ? r.piece_sid : null;
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  const ord = (p: string | null) => (p ? (ctx.model.pieces.get(p)?.ord ?? 1e6) : 2e6);
  const inClass = (a: RecordingDetail, b: RecordingDetail) => ordIn(a, uid) - ordIn(b, uid) || a.o - b.o;
  return [...m.entries()].sort((a, b) => ord(a[0]) - ord(b[0])).map(([piece, rs]) => ({ piece, rows: [...rs].sort(inClass) }));
}

function volLabel(ctx: SiteCtx, sid: string): string {
  const s = ctx.subject(sid);
  return s?.short ? bi(s.short.en ?? s.label_en, s.short.he ?? s.label_he) : ctx.subjectHtml(sid);
}

const sichos: ModuleDef = {
  name: 'site:sichos',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Likkutei Sichos', he: 'לקוטי שיחות' } }];
  },
  render(page, _route, ctx) {
    const all = rowsOf(ctx, 'sichos');
    const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all));
    const intro = note(ctx, {
      en: 'Project Likkutei Sichos: his English classes on the Rebbe’s sichos, a sicha at a time, by volume and then by sicha in the volume’s order.',
      he: 'פרויקט לקוטי שיחות: שיעוריו באנגלית בשיחות הרבי, שיחה אחר שיחה, לפי חלק ולפי סדר השיחות בחלק.',
    });
    const secs: Sec[] = groups(ctx).map((g) => {
      const body = g.vol
        ? bySicha(ctx, g.rows).map((s) => `<h3 class="rf-m">${s.piece ? ctx.subjectHtml(s.piece) : t2('Sicha not identified', 'שיחה שלא זוהתה')} ${nh(ctx, s.rows)}</h3>${ctx.list(s.rows)}`).join('')
        : note(ctx, { en: 'Classes in HM’s Project Likkutei Sichos folder that carry no volume of Likkutei Sichos (a maamar taught in the series), in the folder’s order.', he: 'שיעורים בתיקיית פרויקט לקוטי שיחות באתר המקור שאינם משויכים לחלק בלקוטי שיחות (מאמר שנלמד בסדרה), לפי סדר התיקייה.' }, 'rf-note rf-small') + ctx.list(bySicha(ctx, g.rows).flatMap((s) => s.rows));
      return {
        id: `g-${g.vol ? ctx.sectionKey(g.vol) : 'other'}`,
        label: g.vol ? volLabel(ctx, g.vol) : t2('In the folder, not in a volume', 'בתיקייה, לא בחלק'),
        count: g.rows.length,
        body,
      };
    });
    return `${head}${intro}${sections(ctx, secs, { index: 'list', closed: true })}`;
  },
};
export default sichos;
