/**
 * baruch-wilhelm's Chassidus on the parsha: his Torah Or and Likkutei Torah series as one run by parsha.
 *   `/parsha/`          every chumash with every parsha (`chumash` → `parsha` subjects, `Subject.ord`): a cell
 *                       per parsha with his count and the sefer it is from (`work`); parshiyos he has nothing on
 *                       are grey. Extra cells for sections with no parsha (params.extra: Megillas Esther).
 *   `/parsha/:parsha/`  that parsha's maamarim, one group per class (`units[0].uid`), its parts in order, the
 *                       source sheet (`Unit.pdf`), the maamar's text (`Piece.ext_url`) and the archive's page
 *                       for the maamar (every teacher). Prev / next parsha among those he taught.
 * Rows: his series on `work:torah_or` and `work:likkutei_torah`. A row's cell is its `parsha` sid, else the
 * configured extra `section`. Inside a parsha the classes are in otzer's order, which is alphabetical by title:
 * the printed order of the maamarim is not in the data (spec, data gap 2), and the page says so.
 */
import type { RecordingDetail, Subject } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { sections, siblings, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { archiveSubjectUrl, classesOf, classList, courseWrap, dt, mergeUnjoined, params, pdfLink, PARSHA_WORKS, SEP, seriesRows, stats, t2, workName, type Cls, type Params, gridIndex } from './lib';

/** A cell for a section with no parsha. `label`: its English name, while the section's `Subject.label_en` is null (spec, data gaps). */
interface Extra { section: string; chumash: string; after: string; label?: { en?: string } }
interface Cell { sid: string; key: string; label: Subject | undefined; en: string | null; rows: RecordingDetail[]; works: string[] }
interface Chumash { sid: string; cells: Cell[] }

function extras(p: Params): Extra[] {
  const e = p['extra'];
  return Array.isArray(e) ? (e as Extra[]) : [];
}

function cellRows(ctx: SiteCtx, p: Params): { chumashim: Chumash[]; other: RecordingDetail[] } {
  return ctx.cache('bw:parsha', () => {
    const rows = seriesRows(ctx, PARSHA_WORKS);
    const ex = extras(p);
    const by = new Map<string, RecordingDetail[]>();
    const other: RecordingDetail[] = [];
    for (const r of rows) {
      const sid = r.parsha[0] ?? ex.find((x) => r.section.includes(x.section))?.section ?? null;
      if (sid === null) other.push(r);
      else by.set(sid, [...(by.get(sid) ?? []), r]);
    }
    const mk = (sid: string): Cell => {
      const rs = by.get(sid) ?? [];
      const label = ctx.subject(sid);
      const en = label?.label_en ?? ex.find((x) => x.section === sid)?.label?.en ?? null;
      return { sid, key: ctx.sectionKey(sid), label, en, rows: rs, works: PARSHA_WORKS.filter((w) => rs.some((r) => r.work.includes(w))) };
    };
    const chumashim = ctx.model.subjects.filter((s) => s.facet === 'chumash').sort((a, b) => a.ord - b.ord).map((c): Chumash => {
      const cells: Cell[] = [];
      for (const k of ctx.model.children.get(c.i) ?? []) {
        cells.push(mk(k.sid));
        for (const x of ex.filter((y) => y.chumash === c.sid && y.after === k.sid)) cells.push(mk(x.section));
      }
      return { sid: c.sid, cells };
    });
    return { chumashim, other };
  });
}

function cellLabel(ctx: SiteCtx, c: Cell): string {
  return c.label && !c.label.label_en && c.en ? ctx.b({ he: c.label.label_he ?? c.en, en: c.en }) : ctx.subjectHtml(c.sid);
}

function workBadges(ctx: SiteCtx, c: Cell): string {
  return c.works.map((w) => `<span class="bw-work" data-w="${esc(w.slice(5))}">${ctx.b(workName(ctx, w))}</span>`).join(' ');
}

function gridPage(ctx: SiteCtx, p: Params, href: (c: Cell) => string): string {
  const { chumashim, other } = cellRows(ctx, p);
  const all = chumashim.flatMap((c) => c.cells.flatMap((x) => x.rows));
  const blocks = chumashim.map((ch) => {
    const n = ch.cells.reduce((a, c) => a + c.rows.length, 0);
    const lis = ch.cells.map((c) => c.rows.length
      ? `<li><a class="bw-cell" href="${esc(href(c))}"><span class="bw-cell-t">${cellLabel(ctx, c)}</span><span class="bw-cell-n">${num(c.rows.length)}</span>${workBadges(ctx, c)}</a></li>`
      : `<li><span class="bw-cell bw-cell-0"><span class="bw-cell-t">${cellLabel(ctx, c)}</span><span class="bw-cell-none">${t2('none of his in the archive', 'אין משלו בארכיון')}</span></span></li>`).join('');
    if (!n) return `<section class="bw-chumash" id="${esc(ctx.sectionKey(ch.sid))}"><h2>${ctx.subjectHtml(ch.sid)} <span class="ms-n">0</span></h2><p class="ms-note">${t2('None of his classes on this chumash are in the archive.', 'אין בארכיון משיעוריו על חומש זה.')}</p></section>`;
    return `<section class="bw-chumash" id="${esc(ctx.sectionKey(ch.sid))}"><h2>${ctx.subjectHtml(ch.sid)} <span class="ms-n">${num(n)}</span></h2><ol class="bw-cells">${lis}</ol></section>`;
  }).join('');
  const why = `<p class="ms-note">${t2('Maamarim of Torah Or (Bereishis and Shemos) and Likkutei Torah (from Pekudei on), by parsha. A grey parsha has no class of his in the archive.', 'מאמרי תורה אור (בראשית ושמות) ולקוטי תורה (מפקודי ואילך), לפי פרשה. פרשה באפור: אין לה שיעור שלו בארכיון.')}</p>`;
  const left = other.length ? `<p class="ms-note">${num(other.length)} ${t2('classes have no parsha in the data and are not shown here.', 'שיעורים ללא פרשה בנתונים אינם מוצגים כאן.')}</p>` : '';
  return `${pageHead(ctx, t2('Chassidus on the parsha', 'חסידות על הפרשה'), `${t2('Torah Or and Likkutei Torah', 'תורה אור ולקוטי תורה')}${SEP}${stats(ctx, all)}`)}${why}<p class="bw-tools"><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${t2('This week’s parsha', 'פרשת השבוע')}</a></p><nav class="bw-grid" data-sec-index data-grid="parsha" aria-label="Parshiyos">${blocks}</nav>${left}`;
}

function classLabel(ctx: SiteCtx, c: Cls, shared: boolean): string {
  const r = c.rows[0] as RecordingDetail;
  const piece = r.piece_sid ? ctx.model.pieces.get(r.piece_sid) : undefined;
  // A maamar with one class here: its name (`Piece.label_he`). Two classes on one maamar: each its own class title.
  return !shared && piece?.label_he ? dt(piece.label_he) : dt(c.title);
}

function classBody(ctx: SiteCtx, c: Cls): string {
  const loose = c.unjoined === true;
  const r = c.rows[0] as RecordingDetail;
  const piece = r.piece_sid ? ctx.model.pieces.get(r.piece_sid) : undefined;
  const tools: string[] = [];
  if (c.pdf) tools.push(pdfLink(c));
  if (piece?.ext_url) tools.push(`<a href="${esc(piece.ext_url)}" rel="noopener" target="_blank">${t2('Read the maamar', 'לנוסח המאמר')}</a>`);
  const arch = r.piece_sid ? archiveSubjectUrl(ctx, r.piece_sid) : null;
  if (arch) tools.push(`<a href="${esc(arch)}">${t2('Every class on this maamar', 'כל השיעורים על מאמר זה')}</a>`);
  const title = loose ? '' : `<p class="bw-class-full">${dt(c.title)}</p>`;
  // Parts of this class that are byte-identical to another file (a tier-A cluster's other member) are left out of
  // the selection; say which, with a link to the file kept.
  const hidden = (c.unit?.r ?? []).map((o) => ctx.model.rows[o]).filter((x): x is RecordingDetail => !!x && !x.canonical && !!x.cluster);
  const copy = hidden.map((x) => `<p class="ms-note">${t2('One part of this class is, at the source, the same file as another class’s part, so it is left out:', 'אחד מחלקי שיעור זה הוא במקור אותו קובץ כמו חלק של שיעור אחר, ולכן אינו מוצג:')} <a href="${esc(ctx.archiveUrl(x.id))}">${dt(x.title)}</a></p>`).join('');
  const note = copy + (loose ? `<p class="ms-note">${t2('Not joined to the other parts of this maamar in the data, and with no part number: the order of these parts may be wrong.', 'לא מחובר לשאר חלקי המאמר בנתונים, וללא מספר חלק: ייתכן שסדר החלקים שגוי.')}</p>` : '');
  return `${title}${tools.length ? `<p class="bw-tools">${tools.join(SEP)}</p>` : ''}${note}${classList(ctx, c)}`;
}

const parsha: ModuleDef = {
  name: 'site:parsha',
  pages(route, ctx) {
    const p = params(route);
    if (!route.path.includes(':parsha')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'חסידות על הפרשה', en: 'Chassidus on the parsha' } }];
    const { chumashim } = cellRows(ctx, p);
    return chumashim.flatMap((ch) => ch.cells).filter((c) => c.rows.length).map((c): PageSpec => ({
      path: route.path.replace(':parsha', c.key), vars: { parsha: c.key }, title: { he: c.label?.label_he ?? c.key, en: c.en ?? c.label?.label_he ?? c.key }, data: c.sid,
    }));
  },
  render(page, route, ctx) {
    const p = params(route);
    const pageRoute = ctx.routes.find((r) => r.module === 'site:parsha' && r.path.includes(':parsha'));
    const href = (c: Cell) => `${ctx.base}${pageRoute ? pageRoute.path.replace(':parsha', c.key) : '/'}`;
    if (!page.data) return gridPage(ctx, p, href);
    const { chumashim } = cellRows(ctx, p);
    const cells = chumashim.flatMap((ch) => ch.cells).filter((c) => c.rows.length);
    const i = cells.findIndex((c) => c.sid === page.data);
    const cell = cells[i] as Cell;
    const ch = chumashim.find((x) => x.cells.includes(cell));
    const cls = mergeUnjoined(classesOf(ctx, cell.rows));
    const perPiece = new Map<string, number>();
    for (const c of cls) {
      const ps = c.rows[0]?.piece_sid;
      if (ps) perPiece.set(ps, (perPiece.get(ps) ?? 0) + 1);
    }
    const secs: Sec[] = cls.map((c, k) => {
      const ps = c.rows[0]?.piece_sid ?? null;
      const shared = !!ps && (perPiece.get(ps) ?? 0) > 1;
      return { id: `m-${k + 1}`, label: classLabel(ctx, c, shared), count: c.rows.length, body: classBody(ctx, c) };
    });
    const rows = cls.flatMap((c) => c.rows);
    const lab = (c: Cell) => cellLabel(ctx, c);
    const prev = i > 0 ? { href: href(cells[i - 1] as Cell), label: lab(cells[i - 1] as Cell) } : null;
    const next = i < cells.length - 1 ? { href: href(cells[i + 1] as Cell), label: lab(cells[i + 1] as Cell) } : null;
    const sib = siblings(ctx, { label: 'Parshiyos', prev, next, at: [i + 1, cells.length] });
    const gridRoute = ctx.routes.find((r) => r.module === 'site:parsha' && !r.path.includes(':parsha'));
    const where = ch ? `<a href="${esc(`${ctx.base}${gridRoute?.path ?? '/'}#${ctx.sectionKey(ch.sid)}`)}">${ctx.subjectHtml(ch.sid)}</a>${SEP}` : '';
    const sub = `${where}${workBadges(ctx, cell)}${SEP}${stats(ctx, rows)}${SEP}${num(cls.length)} ${t2('classes', 'יחידות לימוד')}`;
    const order = `<p class="ms-note">${t2('The maamarim are listed alphabetically, as the source lists them: their order in the sefer is not in the data yet.', 'המאמרים מסודרים לפי א-ב, כפי שהמקור מסדר אותם: סדרם בספר עוד אינו בנתונים.')}</p>`;
    return `${pageHead(ctx, cellLabel(ctx, cell), sub)}${order}${courseWrap(ctx, `parsha-${cell.key}`, rows, page.path, gridIndex(ctx, secs, 'maamarim') + sections(ctx, secs, { index: 'none', closed: secs.length > 3 }))}${sib}`;
  },
};
export default parsha;
