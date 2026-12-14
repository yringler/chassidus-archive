/**
 * reb-fishel's "more" page (`/more/`): course `more` (lib.ts), the rows no course above holds,
 * under their genre (`genre`), else their work (`work`), else "not filed"; says why it is unsorted.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { pageHead, type ModuleDef } from '../../../build/context';
import { sections, sortInClass, type Sec } from '../../../framework/modules/util';
import { note, rowsOf, t2 } from './lib';

const more: ModuleDef = {
  name: 'site:more',
  pages(route) {
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'More', he: 'עוד' } }];
  },
  render(page, _route, ctx) {
    const rows = rowsOf(ctx, 'more');
    const m = new Map<string | null, RecordingDetail[]>();
    for (const r of rows) {
      const k = r.genre[0] ?? r.work[0] ?? null;
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    const secs: Sec[] = [...m.entries()].sort((a, b) => (a[0] === null ? 1 : 0) - (b[0] === null ? 1 : 0) || b[1].length - a[1].length).map(([k, rs]) => ({
      id: `g-${(k ?? 'none').replace(/[^a-z0-9]+/gi, '-')}`,
      label: k ? ctx.subjectHtml(k) : t2('Not filed', 'לא מסווג'),
      count: rs.length,
      body: ctx.list(sortInClass(rs)),
    }));
    const why = note(ctx, {
      en: 'Classes that belong to none of the courses on this site: talks on a theme, and a single maamar shiur. They are under their genre or sefer as the data gives it.',
      he: 'שיעורים שאינם שייכים לאף אחד מהקורסים באתר: שיחות בנושא, ושיעור יחיד על מאמר. הם לפי הסוג או הספר שבנתונים.',
    });
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${why}${sections(ctx, secs)}`;
  },
};
export default more;
