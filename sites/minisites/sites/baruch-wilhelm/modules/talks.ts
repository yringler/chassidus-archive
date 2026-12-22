/**
 * baruch-wilhelm's talks: his rows in no series (22), his chasidut.net talks (19) and his @chassidus channel
 * talks (46; `lib.ts` talkRows), under headings from their subjects: the first `topics` sid, else the first
 * `cal` sid (Purim), else the source for the chasidut.net and channel talks that have neither (`src`). A talk in two or more parts stays together, in part
 * order (`units[].ord`). Headings in the order their first talk comes in the data.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { sections, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classesOf, courseWrap, partX, SEP, stats, t2, talkRows, type Cls } from './lib';

const CHASIDUT = 'src:chasidut';
const YTCHASSIDUS = 'src:ytchassidus';

function headOf(r: RecordingDetail): string | null {
  return r.topics[0] ?? r.cal[0] ?? (r.src === 'chasidut' ? CHASIDUT : r.src === 'ytchassidus' ? YTCHASSIDUS : null);
}

const talks: ModuleDef = {
  name: 'site:talks',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'שיחות', en: 'Talks' } }];
  },
  render(page, _route, ctx) {
    const cls = classesOf(ctx, talkRows(ctx)).sort((a, b) => (a.rows[0]?.o ?? 0) - (b.rows[0]?.o ?? 0));
    const by = new Map<string | null, Cls[]>();
    for (const c of cls) {
      const k = headOf(c.rows[0] as RecordingDetail);
      by.set(k, [...(by.get(k) ?? []), c]);
    }
    const secs: Sec[] = [...by].map(([sid, cs], k) => {
      const rows = cs.flatMap((c) => c.rows);
      const xs = new Map<string, [string, string] | null>();
      for (const c of cs) c.rows.forEach((r, i) => xs.set(r.id, partX(c, i)));
      return {
        id: `t-${k + 1}`,
        label: sid === CHASIDUT ? t2('Short talks on chasidut.net, mostly in Yiddish', 'שיחות קצרות בחסידות.נט, רובן באידיש')
          : sid === YTCHASSIDUS ? t2('Short talks on the @chassidus YouTube channel', 'שיחות קצרות בערוץ היוטיוב \u200e@chassidus') : sid ? ctx.subjectHtml(sid) : t2('Other', 'שונות'),
        count: rows.length,
        body: ctx.list(rows, { x: (r) => xs.get(r.id) ?? null, toolbar: false }),
      };
    });
    const all = secs.length ? cls.flatMap((c) => c.rows) : [];
    const sub = `${t2('Short talks on emuna, bitachon, simcha, ahava and tefila, two for Purim, and his short talks on chasidut.net and the @chassidus YouTube channel', 'שיחות קצרות על אמונה, בטחון, שמחה, אהבה ותפילה, שתיים לפורים, ושיחותיו הקצרות בחסידות.נט ובערוץ היוטיוב \u200e@chassidus')}${SEP}${stats(ctx, all)}${SEP}${num(cls.length)} ${t2('talks', 'שיחות')}`;
    return `${pageHead(ctx, ctx.b(page.title), sub)}${courseWrap(ctx, 'talks', secs.length ? [...by.values()].flat().flatMap((c) => c.rows) : [], page.path, sections(ctx, secs, { index: 'auto' }))}`;
  },
};
export default talks;
