/**
 * baruch-wilhelm's Tanya.
 *   `/tanya/`        the five books in `series_ord` order: count, hours, the chapters he covered
 *                    (`Series.sections_covered`, `start_section`, `end_section`) and a tick per section
 *   `/tanya/:book/`  one book as a course: each chapter (`section` under the book's work) a group with its
 *                    classes, each class its parts in order and its source sheet (`Unit.pdf`); one queue,
 *                    so Play all runs the book from its first class to its last
 * Chapter order is otzer's series order (`Series.r`), which for his Tanya series is chapter and part order.
 */
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { sections, siblings, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { chapterLabel, chapters, classList, courseWrap, dt, pdfLink, progressHtml, SEP, stats, t2, tanyaBooks, workName, type Book, type Chapter, gridIndex } from './lib';

/** Books with more chapters than this are shown in runs of RUN chapters. */
const RUN_OVER = 16;
const RUN = 5;

/** The tanya mini-site's chapter page (its `section` route `/<book>/:n/`, key `ctx.sectionKey`). */
function otherTeachers(ctx: SiteCtx, b: Book, sid: string | null): string {
  if (!sid || ctx.subject(sid)?.n === null || ctx.subject(sid)?.n === undefined) return '';
  return `<a class="bw-out" href="/tanya/${esc(b.slug)}/${esc(ctx.sectionKey(sid))}/">${t2('Other teachers on this chapter', 'מגידי שיעור אחרים על פרק זה')} →</a>`;
}

function bookTitle(ctx: SiteCtx, b: Book): string {
  return ctx.b(workName(ctx, b.work));
}

function coverage(ctx: SiteCtx, b: Book): string {
  const w = ctx.subject(b.work);
  if (!w) return '';
  const kids = ctx.model.children.get(w.i) ?? [];
  const have = new Set(b.rows.flatMap((r) => r.section));
  const ticks = kids.map((k) => `<i class="${have.has(k.sid) ? 'on' : 'off'}" title="${esc(k.label_he ?? k.sid)}"></i>`).join('');
  const s = b.series;
  const from = s.start_section ? ctx.subjectHtml(s.start_section) : '';
  const to = s.end_section ? ctx.subjectHtml(s.end_section) : '';
  const span = from && to ? `${SEP}${from} – ${to}` : '';
  return `<figure class="bw-cov"><figcaption>${t2('Sections taught', 'סעיפים שנלמדו')}: ${num(s.sections_covered ?? have.size)} ${t2('of', 'מתוך')} ${num(kids.length)}${span}</figcaption><span class="bw-ticks" style="--n:${kids.length}" aria-hidden="true">${ticks}</span></figure>`;
}

function indexPage(ctx: SiteCtx, books: Book[], bookPath: (b: Book) => string): string {
  const all = books.flatMap((b) => b.rows);
  const cards = books.map((b, i) => `<li class="bw-stage-item"><span class="bw-step" aria-hidden="true">${num(i + 1)}</span><div><h2><a href="${esc(ctx.base + bookPath(b))}">${bookTitle(ctx, b)}</a></h2><p class="ms-sub">${stats(ctx, b.rows)}${SEP}${num(b.series.units)} ${t2('classes', 'יחידות לימוד')}</p>${coverage(ctx, b)}${progressHtml(ctx, `tanya-${b.slug}`, b.rows)}</div></li>`).join('');
  return `${pageHead(ctx, t2('Tanya', 'תניא'), `${t2('All five books, chapter by chapter, in Hebrew', 'כל חמשת חלקי התניא, פרק אחר פרק, בלשון הקודש')}${SEP}${stats(ctx, all)}`)}<ol class="bw-stages">${cards}</ol>`;
}

const tanya: ModuleDef = {
  name: 'site:tanya',
  pages(route, ctx) {
    const books = tanyaBooks(ctx);
    if (!route.path.includes(':book')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'תניא', en: 'Tanya' } }];
    return books.map((b): PageSpec => ({ path: route.path.replace(':book', b.slug), vars: { book: b.slug }, title: workName(ctx, b.work), data: b.slug }));
  },
  render(page, route, ctx) {
    const books = tanyaBooks(ctx);
    const bookRoute = ctx.routes.find((r) => r.module === 'site:tanya' && r.path.includes(':book'));
    const bookPath = (b: Book) => (bookRoute ? bookRoute.path.replace(':book', b.slug) : '/');
    if (!page.data) return indexPage(ctx, books, bookPath);
    const i = books.findIndex((b) => b.slug === page.data);
    const b = books[i] as Book;
    const chs = chapters(ctx, b.rows, b.work);
    const chapterBody = (ch: Chapter): string => {
      const body = ch.classes.map((c) => {
        const head = ch.classes.length > 1 ? `<h4 class="bw-class-t">${dt(c.title)}</h4>` : '';
        const tools = [pdfLink(c)].filter(Boolean).join(SEP);
        return `<div class="bw-class" id="c-${esc(c.key)}">${head}${tools ? `<p class="bw-tools">${tools}</p>` : ''}${classList(ctx, c)}</div>`;
      }).join('');
      const out = otherTeachers(ctx, b, ch.sid);
      return body + (out ? `<p class="bw-tools">${out}</p>` : '');
    };
    // A long book (Likkutei Amarim, Igeres HaKodesh) in runs of RUN chapters, each run a group with its
    // chapters as headings; a short one a group per chapter.
    let secs: (Sec & { short?: string })[];
    if (chs.length > RUN_OVER) {
      secs = [];
      for (let k = 0; k < chs.length; k += RUN) {
        const run = chs.slice(k, k + RUN);
        const first = run[0] as Chapter;
        const last = run[run.length - 1] as Chapter;
        const label = run.length > 1 ? `${chapterLabel(ctx, first.sid)} – ${chapterLabel(ctx, last.sid)}` : chapterLabel(ctx, first.sid);
        // A chapter of one class: its source sheet and the other teachers' link on the heading's line.
        const body = run.map((ch, j) => {
          const one = ch.classes.length === 1 ? (ch.classes[0] as Chapter['classes'][number]) : null;
          const tools = one ? [pdfLink(one), otherTeachers(ctx, b, ch.sid)].filter(Boolean).join(SEP) : '';
          const head = `<h3 class="bw-ch-t">${chapterLabel(ctx, ch.sid)} <span class="ms-n">${num(ch.rows.length)} ${ch.rows.length === 1 ? t2('recording', 'שיעור') : t2('recordings', 'שיעורים')}</span></h3>`;
          return `<section class="bw-ch" id="ch-${k + j + 1}">${one ? `<div class="bw-ch-h">${head}${tools ? `<p class="bw-tools">${tools}</p>` : ''}</div>${classList(ctx, one)}` : head + chapterBody(ch)}</section>`;
        }).join('');
        // The index cell: the chapter numbers only (Subject.n), else the full label.
        const n1 = ctx.subject(first.sid ?? '')?.n;
        const n2 = ctx.subject(last.sid ?? '')?.n;
        const short = typeof n2 === 'number' ? `${typeof n1 === 'number' ? num(n1) : chapterLabel(ctx, first.sid)}–${num(n2)}` : undefined;
        secs.push({ id: `run-${k / RUN + 1}`, label, count: run.reduce((a, c) => a + c.rows.length, 0), body, ...(short ? { short } : {}) });
      }
    } else {
      secs = chs.map((ch, k) => ({ id: `ch-${k + 1}`, label: chapterLabel(ctx, ch.sid), count: ch.rows.length, body: chapterBody(ch) }));
    }
    const rows = chs.flatMap((c) => c.rows);
    const prev = i > 0 ? { href: ctx.base + bookPath(books[i - 1] as Book), label: bookTitle(ctx, books[i - 1] as Book) } : null;
    const next = i < books.length - 1 ? { href: ctx.base + bookPath(books[i + 1] as Book), label: bookTitle(ctx, books[i + 1] as Book) } : null;
    const sib = siblings(ctx, { label: 'Books of Tanya', prev, next, at: [i + 1, books.length] });
    const sub = `${stats(ctx, rows)}${SEP}${num(chs.length)} ${t2('sections', 'סעיפים')}${SEP}${t2('in the order of the sefer', 'לפי סדר הספר')}`;
    void route;
    return `${pageHead(ctx, bookTitle(ctx, b), sub)}${courseWrap(ctx, `tanya-${b.slug}`, rows, page.path, gridIndex(ctx, secs, 'chapters') + sections(ctx, secs, { index: 'none', closed: secs.length > 3 }))}${sib}`;
  },
};
export default tanya;
