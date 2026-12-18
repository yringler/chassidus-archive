/**
 * The course table used by the home catalogue and the sefer / teacher pages: a sortable
 * table on wide screens, stacked cards on a phone (theme.css). Every number comes from the
 * build; the "You" column is filled in the browser from the shared heard set.
 */
import { esc, type SiteCtx } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import { avgMin, courseHref, courseLabel, cycleYears, indexShard, langHtml, link, speakerLink, t2, T, yearHtml, type Course } from './lib';

export type Col = 'teacher';

/** Length bucket for the catalogue's length filter. */
export function lenKey(c: Course): 's' | 'm' | 'l' | 'x' {
  const h = c.seconds / 3600;
  return h < 20 ? 'x' : h < 50 ? 's' : h < 100 ? 'm' : 'l';
}

/**
 * The years a course was taught: a pass's `pass.year`, a cycle's first and last pass, else the first
 * and last `class_date.taught_year` of its rows where the data states one (null: none).
 */
export function yearsOf(c: Course): [number, number] | null {
  if (c.kind === 'pass' && c.pass) return [c.pass.year, c.pass.year];
  if (c.kind === 'cycle') return cycleYears(c);
  const ys = c.rows.map((r) => r.class_date?.taught_year ?? null).filter((y): y is number => y !== null);
  return ys.length ? [Math.min(...ys), Math.max(...ys)] : null;
}
function yearsHtml(c: Course): string {
  const y = yearsOf(c);
  return !y ? '–' : y[0] === y[1] ? yearHtml(y[0]) : `${yearHtml(y[0])}–${yearHtml(y[1])}`;
}

/** A sortable column head (the framework's `table[data-ms-table]`); text columns sort A–Z first. */
function th(key: string, label: [string, string], numeric = false): string {
  return `<th scope="col"${numeric ? ' class="num-col"' : ''}><button type="button" class="sr-sortb" data-ms-sort="${key}"${numeric ? '' : ' data-ms-text'}>${t2(label)}</button></th>`;
}

/**
 * The course table. The sefer is the first part of every course label, so it has no column of
 * its own; the phone layout's cell labels come from theme.css (`.c-*::before`), not markup.
 */
export function courseTable(ctx: SiteCtx, courses: Course[], opts: { hide?: Col[]; id?: string; note?: boolean } = {}): string {
  if (!courses.length) return '';
  const hide = new Set(opts.hide ?? []);
  const head = [
    th('t', T.course),
    hide.has('teacher') ? '' : th('sp', T.teacher),
    th('l', T.language),
    th('y', T.years, true),
    th('n', T.classesH, true),
    th('h', T.hoursH, true),
    th('a', T.avgH, true),
    th('g', T.gapsH, true),
    `<th scope="col" class="num-col">${t2(T.yours)}</th>`,
  ].join('');
  const rows = courses.map((c) => {
    const l = courseLabel(ctx, c);
    const sp = c.speaker !== null ? ctx.model.speakers.get(c.speaker) : undefined;
    const gaps = c.numbered < 0.5 ? '–' : num(c.gaps);
    const lib = c.library ? ` <span class="sr-tag">${t2(T.library)}</span>` : '';
    const ys = yearsOf(c);
    const attrs = `data-id="${esc(c.id)}" data-l="${c.l ?? ''}" data-len="${lenKey(c)}" data-t="${esc(l.plain.en)}" data-sp="${esc(sp?.name_en ?? sp?.name_he ?? '')}" data-y="${ys ? ys[0] : 0}" data-n="${c.rows.length}" data-h="${Math.round(c.seconds)}" data-a="${avgMin(c)}" data-g="${c.numbered < 0.5 ? -1 : c.gaps}" style="--line:var(--ms-line-${c.line})"`;
    return `<tr ${attrs}><th scope="row"><span class="sr-dot" aria-hidden="true"></span>${link(courseHref(ctx, c.id), l.html)}${lib}</th>${
      hide.has('teacher') ? '' : `<td class="c-sp">${speakerLink(ctx, c.speaker)}</td>`
    }<td class="c-l">${langHtml(ctx, c.l)}</td><td class="num-col c-yr">${yearsHtml(c)}</td><td class="num-col c-n">${num(c.rows.length)}</td><td class="num-col c-h">${num(hours(c.seconds))}</td><td class="num-col c-a">${num(avgMin(c))}</td><td class="num-col c-g${c.gaps && c.numbered >= 0.5 ? ' sr-has-gaps' : ''}">${gaps}</td><td class="num-col c-y"${c.kind === 'cycle' ? '' : ` data-sr-prog="${esc(c.id)}"`}></td></tr>`;
  });
  return `<div class="sr-tablewrap"><table class="sr-table" data-ms-table data-sr-index="${esc(indexShard(ctx))}"${opts.id ? ` id="${esc(opts.id)}"` : ''}><thead><tr>${head}</tr></thead><tbody>${rows.join('')}</tbody></table></div>${opts.note === false ? '' : `<p class="sr-tnote">${ctx.b({ en: 'Hours and classes count each recording once. Average class in minutes. Years: when the classes were given, where the data says (– where it does not). Missing parts: part numbers absent from the recording set (– where the source does not number the classes, and for yearly passes, which follow the order taught).', he: 'השעות והשיעורים סופרים כל הקלטה פעם אחת. שיעור ממוצע בדקות. שנים: מתי נמסרו השיעורים, היכן שהנתונים אומרים (– כשאינם אומרים). חלקים חסרים: מספרי חלקים שאינם בהקלטות (– כשהמקור אינו ממספר את השיעורים, ובמחזורים השנתיים, שהולכים לפי סדר הלימוד).' })}</p>`}`;
}

/** The note under course tables (once a page). */
export function tableNote(ctx: SiteCtx): string {
  return `<p class="sr-tnote">${ctx.b({ en: 'Hours and classes count each recording once. Average class in minutes. Years: when the classes were given, where the data says (– where it does not). Missing parts: part numbers absent from the recording set (– where the source does not number the classes, and for yearly passes, which follow the order taught).', he: 'השעות והשיעורים סופרים כל הקלטה פעם אחת. שיעור ממוצע בדקות. שנים: מתי נמסרו השיעורים, היכן שהנתונים אומרים (– כשאינם אומרים). חלקים חסרים: מספרי חלקים שאינם בהקלטות (– כשהמקור אינו ממספר את השיעורים, ובמחזורים השנתיים, שהולכים לפי סדר הלימוד).' })}</p>`;
}

/** "119 courses · 9,716 classes · 4,864 hours · 21 teachers" */
export function totals(ctx: SiteCtx, courses: Course[]): string {
  const n = courses.reduce((a, c) => a + c.rows.length, 0);
  const s = courses.reduce((a, c) => a + c.seconds, 0);
  const sp = new Set(courses.map((c) => c.speaker).filter((x) => x !== null)).size;
  const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
  return `<span class="num">${num(courses.length)}</span> ${t2(T.courses)}${sep}<span class="num">${num(n)}</span> ${t2(T.classes)}${sep}<span class="num">${num(hours(s))}</span> ${ctx.t('hours')}${sp ? `${sep}<span class="num">${num(sp)}</span> ${ctx.t('speakers')}` : ''}`;
}
