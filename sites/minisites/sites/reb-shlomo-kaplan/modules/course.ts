/**
 * One course (`/courses/:course/`): its sessions in order with the session number (`part_no`, as
 * the data gives it, holes kept) in the margin; total hours; the years taught (`class_date`); one
 * labeled track per run or language when there is more than one; the numbers missing (`missing_parts`); previous / next course in the sefer;
 * a link to the same maamar with every teacher in the `maamarim` collection. A `pass` course (a year
 * through a sefer) lists its sessions in the data's order (`pass.pos`) under the parsha (`parsha`, else
 * the work's `section`) each run of sessions is on.
 */
import { createHash } from 'node:crypto';
import { esc, pageHead, type Crumb, type ModuleDef, type PageSpec } from '../../../build/context';
import { sections, siblings, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { courseHref, courses, farbrengens, hours, parentSid, REBBE, SPEAKER, sessionList, sessions, SEP, t2, taughtHtml, workHref, workHtml, workLabel, type Course, type Row } from './lib';

interface CoursePage { c: Course }

const FLAG_NOTE: Record<string, [string, string]> = {
  same_bytes_different_author: ['The same audio file is also in the catalog under another teacher; which of them gave it is not certain.', 'אותו קובץ שמע מופיע בקטלוג גם תחת מגיד שיעור אחר; לא ברור מי מהם אמרו.'],
  possible_mislabel: ['The catalog marks this recording as possibly filed under the wrong teacher or text.', 'הקטלוג מסמן הקלטה זו כאולי משויכת בטעות.'],
};

/** The session numbers no recording of the course carries (`courses.json` `missing_parts`). */
function missingNote(c: Course): string {
  const m = c.missing;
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

/** Section levels that number a text's parts (subjects `level`): a course whose sessions carry them gets the alignment table. */
const PART_LEVELS = new Set(['seif', 'chapter', 'os', 'siman']);

/**
 * A course in two or more tracks whose sessions each carry the parts of the text they cover
 * (`section`, one per session or a short range; subjects `level` se'if, chapter …): a table of the
 * parts in book order (`Subject.ord`), each with the sessions of each track that cover it, linked.
 */
function alignTable(ctx: Parameters<ModuleDef['render']>[2], c: Course): string {
  if (c.tracks.length < 2) return '';
  const partsOf = (r: Row) => r.section.filter((sid) => PART_LEVELS.has(ctx.subject(sid)?.level ?? ''));
  if (!c.rows.every((r) => partsOf(r).length)) return '';
  const sids = [...new Set(c.rows.flatMap(partsOf))].sort((a, b) => (ctx.subject(a)?.ord ?? 0) - (ctx.subject(b)?.ord ?? 0));
  const head = c.tracks.map((t) => `<th scope="col">${ctx.b(t.label)}</th>`).join('');
  const body = sids.map((sid) => {
    const cells = c.tracks.map((t) => {
      const rs = t.rows.filter((r) => r.section.includes(sid));
      return `<td>${rs.map((r) => `<a href="#r${esc(r.id)}">${esc(r.part_no !== null ? String(r.part_no) : '·')}</a>`).join(' ')}</td>`;
    }).join('');
    return `<tr><th scope="row">${ctx.subjectHtml(sid)}</th>${cells}</tr>`;
  }).join('');
  const [en, he] = ctx.subject(sids[0] as string)?.level === 'seif' ? ['se’if', 'סעיף'] : ['chapter', 'פרק'];
  return `<details class="kp-align"><summary>${t2(`By ${en}: the sessions of each track on each ${en}`, `לפי ${he}: שיעורי כל מסלול על כל ${he}`)}</summary><table class="kp-align-t"><thead><tr><td></td>${head}</tr></thead><tbody>${body}</tbody></table></details>`;
}

/** A pass's sessions in its order, in runs under the parsha (or the work's section) they are on. */
function passBody(ctx: Parameters<ModuleDef['render']>[2], c: Course): string {
  const where = (r: Row): string => r.parsha[0] ?? r.section.find((s) => c.work && parentSid(ctx, s) === c.work) ?? '';
  const runs: { sid: string; rows: Row[] }[] = [];
  for (const r of c.rows) {
    const k = where(r);
    const last = runs[runs.length - 1];
    if (last && last.sid === k) last.rows.push(r);
    else runs.push({ sid: k, rows: [r] });
  }
  if (runs.length < 2) return sessionList(ctx, c.rows);
  const secs = runs.map((g, i): Sec => ({ id: `p-${i + 1}`, label: g.sid ? ctx.subjectHtml(g.sid) : t2('Other', 'שונות'), count: g.rows.length, hours: hours(g.rows), body: sessionList(ctx, g.rows, { toolbar: false, compact: true }) }));
  const bar = c.rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  return `<p class="kp-intro">${t2('One year’s run through the sefer, in the order he taught it; the headings are the parsha each run of sessions is on.', 'סבב אחד בספר בשנה אחת, כסדר שלימד; הכותרות הן הפרשה של כל רצף שיעורים.')}</p>${bar}${sections(ctx, secs, { index: 'list' })}`;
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
        if (wh) trail.push({ href: wh, label: workHtml(ctx, c.work) });
        if (wh && c.group) trail.push({ href: `${wh}#g-${c.group.key}`, label: ctx.b(c.group.label) });
      } else if (c.farbrengen) {
        const f = ctx.href('site:farbrengens');
        if (f) trail.push({ href: f, label: t2('Farbrengens', 'התוועדויות') });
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
    const taught = taughtHtml(c.rows);
    if (taught) sub.push(taught);
    if (c.work) {
      const wh = workHref(ctx, c.work);
      sub.push(wh ? `<a href="${esc(wh)}">${workHtml(ctx, c.work)}</a>` : workHtml(ctx, c.work));
    }
    if (c.farbrengen) sub.push(t2('Farbrengen', 'התוועדות'));
    const head = pageHead(ctx, ctx.b(c.label), sub.join(SEP));

    // The run with the most sessions starts open.
    const main = c.tracks.reduce((a, t) => (t.rows.length > a.rows.length ? t : a));
    const body = c.rule === 'pass' && !many
      ? passBody(ctx, c)
      : many
      ? sections(ctx, c.tracks.map((t): Sec => ({ id: `t-${t.key}`, label: ctx.b(t.label), count: t.rows.length, hours: hours(t.rows), body: sessionList(ctx, t.rows, { compact: true }) })), { index: 'list', closed: true, open: [`t-${main.key}`] })
      : sessionList(ctx, c.rows);
    const progress = `<div class="ms-progress" data-ms-progress><progress max="${c.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(c.rows.length)} ${ctx.t('heard')}</span></div>`;

    // Other teachers on this maamar: the `maamarim` collection's page (its key: maamarim/modules/lib.ts pieceKey).
    const sid = c.rule === 'piece' ? c.subject : null;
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
    const sibs = c.farbrengen ? farbrengens(ctx) : courses(ctx).filter((x) => (c.work ? x.work === c.work : false));
    const i = sibs.indexOf(c);
    const link = (x: Course | undefined) => (x ? { href: courseHref(ctx, x), label: ctx.b(x.label) } : null);
    const nav = siblings(ctx, { label: c.work ? `${workLabel(ctx, c.work).en}: courses` : 'Farbrengens', prev: link(sibs[i - 1]), next: link(sibs[i + 1]), at: [i + 1, sibs.length] });

    return `${head}${missingNote(c)}${flagNotes(c.rows)}${others}${alignTable(ctx, c)}<div data-ms-queue data-ms-course>${progress}${body}</div>${nav}`;
  },
};
export default course;
