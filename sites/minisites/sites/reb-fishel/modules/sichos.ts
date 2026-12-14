/**
 * reb-fishel's English Likkutei Sichos (course `sichos` in lib.ts), one page (`/likkutei-sichos/`):
 * the rows that carry one Likkutei Sichos volume `section` (`sec:likkutei_sichos:vNN`) under that
 * volume; a row with several volume sections in a group of its own; then the rest of HM's
 * "Trending" folder (`units`, courses.sichos_unit) in the folder's order, which the data does not
 * sort by volume yet (reb-fishel.md data gap 4: volume, parsha and sicha for those rows).
 *
 * The volume number is the section sid's key (`v20`), not its label: the data's `label_he` of these
 * sections names one sicha of the volume (`חלק כ - שיחה ב`), so it is not shown as the volume.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { hebNum } from '../../../framework/shared/format';
import { conf, note, ordIn, rowsOf } from './lib';

const VOL = /^sec:likkutei_sichos:v(\d+)$/;

function volumes(r: RecordingDetail): number[] {
  return r.section.map((s) => VOL.exec(s)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
}

interface Group { key: string; vol: number | null; several: boolean; rows: RecordingDetail[] }

function groups(ctx: SiteCtx): Group[] {
  const uid = conf(ctx).sichos_unit;
  const vol = new Map<number, RecordingDetail[]>();
  const several: RecordingDetail[] = [];
  const rest: RecordingDetail[] = [];
  for (const r of rowsOf(ctx, 'sichos')) {
    const v = volumes(r);
    if (v.length === 1) vol.set(v[0] as number, [...(vol.get(v[0] as number) ?? []), r]);
    else if (v.length > 1) several.push(r);
    else rest.push(r);
  }
  const ord = (a: RecordingDetail, b: RecordingDetail) => ordIn(a, uid) - ordIn(b, uid) || a.o - b.o;
  const out: Group[] = [...vol.entries()].sort((a, b) => a[0] - b[0]).map(([v, rs]) => ({ key: `v${v}`, vol: v, several: false, rows: rs.sort(ord) }));
  if (several.length) out.push({ key: 'several', vol: null, several: true, rows: several.sort(ord) });
  if (rest.length) out.push({ key: 'unsorted', vol: null, several: false, rows: rest.sort(ord) });
  return out;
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
      en: 'Project Likkutei Sichos: his English classes on the Rebbe’s sichos, a sicha at a time. Classes the data files under a volume are listed by volume; the rest are in the order HM lists them, until the data gives their volume and parsha.',
      he: 'פרויקט לקוטי שיחות: שיעוריו באנגלית בשיחות הרבי, שיחה אחר שיחה. שיעורים שהנתונים משייכים לחלק מופיעים לפי חלק; השאר לפי סדר אתר המקור, עד שהנתונים יציינו חלק ופרשה.',
    });
    const secs: Sec[] = groups(ctx).map((g) => ({
      id: `g-${g.key}`,
      label: g.vol !== null
        ? `<span class="ui-en">Volume ${g.vol}</span><span class="ui-he" lang="he" dir="rtl">חלק ${hebNum(g.vol)}</span>`
        : g.several
          ? `<span class="ui-en">Across several volumes</span><span class="ui-he" lang="he" dir="rtl">כמה חלקים</span>`
          : `<span class="ui-en">Not yet sorted by volume</span><span class="ui-he" lang="he" dir="rtl">עדיין לא לפי חלק</span>`,
      count: g.rows.length,
      body: (g.key === 'unsorted' ? note(ctx, { en: 'In the order HM’s folder lists them. The data has no volume, parsha or sicha for these yet, so nothing here can divide them.', he: 'לפי סדר התיקייה באתר המקור. אין עדיין בנתונים חלק, פרשה או שיחה לשיעורים אלה, ולכן אין דרך לחלקם.' }, 'rf-note rf-small') : '') + ctx.list(g.rows),
    }));
    return `${head}${intro}${sections(ctx, secs, { index: 'list' })}`;
  },
};
export default sichos;
