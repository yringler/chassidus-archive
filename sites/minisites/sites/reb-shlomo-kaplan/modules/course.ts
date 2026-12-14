/**
 * One course (`/courses/:course/`): its sessions in order with the session number (`part_no`, as
 * the data gives it, holes kept) in the margin; total hours; one labeled track per run or language
 * when there is more than one; the numbers missing from a run; previous / next course in the sefer;
 * a link to the same maamar with every teacher in the `maamarim` collection.
 */
import { createHash } from 'node:crypto';
import { esc, pageHead, type Crumb, type ModuleDef, type PageSpec } from '../../../build/context';
import { sections, siblings, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseHref, courses, hours, REBBE, SPEAKER, sessionList, sessions, SEP, t2, workConf, workHref, type Course, type Row } from './lib';

interface CoursePage { c: Course }

const FLAG_NOTE: Record<string, [string, string]> = {
  same_bytes_different_author: ['The same audio file is also in the catalog under another teacher; which of them gave it is not certain.', 'אותו קובץ שמע מופיע בקטלוג גם תחת מגיד שיעור אחר; לא ברור מי מהם אמרו.'],
  possible_mislabel: ['The catalog marks this recording as possibly filed under the wrong teacher or text.', 'הקטלוג מסמן הקלטה זו כאולי משויכת בטעות.'],
};

/** Session numbers missing between 1 and the highest `part_no` of a run. */
function missing(rows: Row[]): number[] {
  if (rows.some((r) => r.part_no === null)) return [];
  const have = new Set(rows.map((r) => r.part_no as number));
  const max = Math.max(...have);
  const out: number[] = [];
  for (let i = 1; i <= max; i++) if (!have.has(i)) out.push(i);
  return out;
}

function missingNote(rows: Row[]): string {
  const m = missing(rows);
  if (!m.length) return '';
  const list = m.map((x) => num(x)).join(', ');
  return `<p class="kp-missing">${t2(`Not in the archive: ${m.length === 1 ? 'session' : 'sessions'} ${list}. The numbers are the source's.`, `חסרים בארכיון: ${m.length === 1 ? 'שיעור' : 'שיעורים'} ${list}. המספרים כפי שבמקור.`)}</p>`;
}

function flagNotes(rows: Row[]): string {
  const out: string[] = [];
  for (const [f, [en, he]] of Object.entries(FLAG_NOTE)) {
    const n = rows.filter((r) => r.flags.includes(f)).length;
    if (n) out.push(`<p class="kp-flag">${t2(`${en} (${n} ${n === 1 ? 'recording' : 'recordings'})`, `${he} (${n})`)}</p>`);
  }
  return out.join('');
}

const course: ModuleDef = {
  name: 'site:course',
  pages(route, ctx) {
    const all = courses(ctx);
    return all.map((c): PageSpec => {
      const trail: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }];
      if (c.work) {
        const sef = ctx.href('site:sefarim', (q) => Array.isArray(q['works']));
        if (sef) trail.push({ href: sef, label: t2('Sefarim', 'ספרים') });
        const wh = workHref(ctx, c.work);
        if (wh) trail.push({ href: wh, label: ctx.subjectHtml(c.work) });
        if (wh && c.group) trail.push({ href: `${wh}#g-${c.group.key}`, label: ctx.b(c.group.label) });
      } else {
        const y = ctx.href('site:year', () => true);
        if (y) trail.push({ href: y, label: t2('Through the year', 'במשך השנה') });
      }
      return { path: route.path.replace(':course', c.key), vars: { course: c.key }, title: c.label, trail, crumb: ctx.b(c.label), data: { c } satisfies CoursePage };
    });
  },
  render(page, _route, ctx) {
    const { c } = page.data as CoursePage;
    const many = c.tracks.length > 1;
    const sub: string[] = [sessions(ctx, c.rows)];
    if (c.work) {
      const wh = workHref(ctx, c.work);
      sub.push(wh ? `<a href="${esc(wh)}">${ctx.subjectHtml(c.work)}</a>` : ctx.subjectHtml(c.work));
    }
    if (c.farbrengen) sub.push(t2('Farbrengen', 'התוועדות'));
    const head = pageHead(ctx, ctx.b(c.label), sub.join(SEP));

    const body = many
      ? sections(ctx, c.tracks.map((t): Sec => ({ id: `t-${t.key}`, label: ctx.b(t.label), count: t.rows.length, hours: hours(t.rows), body: `${missingNote(t.rows)}${sessionList(ctx, t.rows, { compact: true })}` })), { index: 'list', closed: true, open: [`t-${c.tracks[0]?.key}`] })
      : `${missingNote(c.rows)}${sessionList(ctx, c.rows)}`;
    const progress = `<div class="ms-progress" data-ms-progress><progress max="${c.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(c.rows.length)} ${ctx.t('heard')}</span></div>`;

    // Other teachers on this maamar: the `maamarim` collection's page (its key: maamarim/modules/lib.ts pieceKey).
    const sid = c.rule === 'piece' ? c.rows[0]?.piece_sid ?? null : null;
    const pc = sid ? ctx.model.pieces.get(sid) : undefined;
    // Counted as that page counts them: teachers other than him, and the Rebbe's own recording apart.
    const otherSp = pc ? pc.speakers.filter((x) => x !== SPEAKER && x !== REBBE) : [];
    const rebbe = !!pc?.speakers.includes(REBBE);
    const otherT = otherSp.length
      ? t2(`This maamar with ${otherSp.length} other ${otherSp.length === 1 ? 'teacher' : 'teachers'}${rebbe ? ', and the Rebbe’s own recording' : ''}`, `המאמר אצל ${otherSp.length === 1 ? 'מגיד שיעור נוסף' : `${otherSp.length} מגידי שיעור נוספים`}${rebbe ? ', והקלטת הרבי עצמו' : ''}`)
      : t2('The Rebbe’s own recording of this maamar', 'הקלטת הרבי עצמו של המאמר');
    const others = sid && pc && (pc.kind ?? 'maamar') === 'maamar' && (otherSp.length || rebbe) && !c.rows.some((r) => r.flags.includes('piece_not_maamar'))
      ? `<p class="kp-others"><a href="/maamarim/m/${createHash('sha256').update(sid).digest('hex').slice(0, 10)}/">${otherT} <span class="kp-arr" aria-hidden="true">→</span></a></p>`
      : '';

    // Previous / next course in the same sefer (or among the farbrengens).
    const sibs = courses(ctx).filter((x) => (c.work ? x.work === c.work : x.farbrengen && c.farbrengen));
    const i = sibs.indexOf(c);
    const link = (x: Course | undefined) => (x ? { href: courseHref(ctx, x), label: ctx.b(x.label) } : null);
    const nav = siblings(ctx, { label: c.work ? `${ctx.subject(c.work)?.label_en ?? workConf(ctx, c.work)?.key ?? 'Courses'}: courses` : 'Farbrengens', prev: link(sibs[i - 1]), next: link(sibs[i + 1]), at: [i + 1, sibs.length] });

    return `${head}${flagNotes(c.rows)}${others}<div data-ms-queue data-ms-course>${progress}${body}</div>${nav}`;
  },
};
export default course;
