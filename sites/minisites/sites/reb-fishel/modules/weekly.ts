/**
 * reb-fishel's weekly Torah Or / Likkutei Torah shiur (Yiddish), three page kinds by `params.part`:
 *
 * - `index` (`/weekly/`): chumash → parsha, each parsha with its count linking to its page; the
 *   yom tov drushim (rows with a TO/LT `work` and no `parsha`) under their section; a line to the
 *   second HM folder.
 * - `parsha` (`/weekly/:parsha/`): the parsha's maamarim (`piece_sid`), each with its shiurim in
 *   class order, as one course; prev / next parsha; the same maamarim in the second folder.
 * - `folder` (`/weekly/folder/`): course `folder` (lib.ts): rows whose piece is a TO/LT maamar but
 *   whose `work`, `section` and `parsha` are empty, and the rest of HM's "שיעורים מיוחדים" folder,
 *   grouped by maamar in the folder's order. Many are second uploads of a shiur already on a parsha
 *   page (docs/minisites/reb-fishel.md, data gap 2): the page says so and keeps them apart.
 *
 * Fields: `work`, `parsha` (subject `ord`, its chumash's `ord`), `section`, `piece_sid`, `units`.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { secId, sections, siblings, sortInClass, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { afterHead, conf, courseBody, ledgerLine, nh, note, ordIn, params, pieceOwner, rowsOf, SEP, t2, TOLT } from './lib';

interface Week { parsha: string; chumash: string | null; rows: RecordingDetail[] }
interface PieceGroup { piece: string | null; rows: RecordingDetail[] }

function subOrd(ctx: SiteCtx, sid: string): number {
  return ctx.subject(sid)?.ord ?? 1e6;
}

/** Weekly rows by parsha, in chumash and parsha order (a row with two parshiyos is on both). */
export function weeks(ctx: SiteCtx): Week[] {
  return ctx.cache('rf:weeks', () => {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of rowsOf(ctx, 'weekly')) for (const p of r.parsha) m.set(p, [...(m.get(p) ?? []), r]);
    const out: Week[] = [...m.entries()].map(([parsha, rows]) => {
      const s = ctx.subject(parsha);
      const ch = s && s.parent !== null ? (ctx.model.subjects[s.parent]?.sid ?? null) : null;
      return { parsha, chumash: ch, rows };
    });
    const key = (w: Week) => (w.chumash ? subOrd(ctx, w.chumash) : 1e6) * 1000 + subOrd(ctx, w.parsha);
    return out.sort((a, b) => key(a) - key(b));
  });
}

/** Weekly rows with no parsha, by their first `section` (the yom tov's section, e.g. דרושים לראש השנה). */
function yomTov(ctx: SiteCtx): { sec: string | null; rows: RecordingDetail[] }[] {
  return ctx.cache('rf:yt', () => {
    const m = new Map<string | null, RecordingDetail[]>();
    for (const r of rowsOf(ctx, 'weekly')) {
      if (r.parsha.length) continue;
      // The row's first section is its broadest (the data lists the yom tov before the maamar).
      const top = r.section[0] ?? null;
      m.set(top, [...(m.get(top) ?? []), r]);
    }
    return [...m.entries()].map(([sec, rows]) => ({ sec, rows: sortInClass(rows) })).sort((a, b) => (a.sec ? subOrd(ctx, a.sec) : 1e6) - (b.sec ? subOrd(ctx, b.sec) : 1e6));
  });
}

/** Rows by maamar (`piece_sid`), maamarim in order of their first row, rows in class order. */
function byPiece(rows: RecordingDetail[]): PieceGroup[] {
  const m = new Map<string | null, RecordingDetail[]>();
  for (const r of rows) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
  const first = (g: RecordingDetail[]) => Math.min(...g.map((r) => r.o));
  return [...m.entries()].map(([piece, rs]) => ({ piece, rows: sortInClass(rs) })).sort((a, b) => (a.piece === null ? 1 : 0) - (b.piece === null ? 1 : 0) || first(a.rows) - first(b.rows));
}

/** The second folder by maamar, in the folder's own order; rows tied to no TO/LT maamar last. */
function folderGroups(ctx: SiteCtx): PieceGroup[] {
  return ctx.cache('rf:folder', () => {
    const uid = conf(ctx).folder_unit;
    const m = new Map<string | null, RecordingDetail[]>();
    for (const r of rowsOf(ctx, 'folder')) {
      const owner = pieceOwner(ctx, r.piece_sid);
      const k = owner && TOLT.has(owner) ? r.piece_sid : null;
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    const first = (g: RecordingDetail[]) => Math.min(...g.map((r) => ordIn(r, uid)));
    return [...m.entries()]
      .map(([piece, rows]) => ({ piece, rows: [...rows].sort((a, b) => ordIn(a, uid) - ordIn(b, uid) || a.o - b.o) }))
      .sort((a, b) => (a.piece === null ? 1 : 0) - (b.piece === null ? 1 : 0) || first(a.rows) - first(b.rows));
  });
}

export function folderAnchor(ctx: SiteCtx, piece: string): string {
  return secId('m-', ctx.subject(piece)?.slug ?? piece);
}

function parshaPath(ctx: SiteCtx, parsha: string): string {
  return `/weekly/${ctx.sectionKey(parsha)}/`;
}

function parshaTitle(ctx: SiteCtx, parsha: string): { en: string; he: string } {
  const s = ctx.subject(parsha);
  const he = s?.label_he ?? parsha;
  return { en: `Parshas ${s?.label_en ?? he}`, he: `פרשת ${he}` };
}

function pieceLabel(ctx: SiteCtx, piece: string | null): string {
  return piece ? ctx.subjectHtml(piece) : t2('Maamar not identified', 'מאמר שלא זוהה');
}

const weekly: ModuleDef = {
  name: 'site:weekly',
  pages(route, ctx) {
    const part = params(route)['part'];
    if (part === 'parsha') {
      return weeks(ctx).map((w) => ({ path: route.path.replace(':parsha', ctx.sectionKey(w.parsha)), vars: { parsha: ctx.sectionKey(w.parsha) }, title: parshaTitle(ctx, w.parsha), data: w }));
    }
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Weekly shiur', he: 'שיעור שבועי' } }];
  },
  render(page, route, ctx) {
    const part = params(route)['part'];
    if (part === 'parsha') return renderParsha(page, route, ctx);
    if (part === 'folder') return renderFolder(page, ctx);
    if (part === 'yomtov') return renderYomTov(page, ctx);
    return renderIndex(page, ctx);
  },
};
export default weekly;

function renderIndex(page: PageSpec, ctx: SiteCtx): string {
  const all = rowsOf(ctx, 'weekly');
  const ws = weeks(ctx);
  const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all));
  const intro = note(ctx, {
    en: 'His weekly shiur in Yiddish on the Alter Rebbe’s Torah Or and Likkutei Torah, the maamarim of each week’s parsha. Pick a parsha; each page holds its maamarim with their shiurim in order.',
    he: 'שיעורו השבועי באידיש בתורה אור ולקוטי תורה, מאמרי פרשת השבוע. בחרו פרשה; בכל דף מאמריה ושיעוריהם לפי הסדר.',
  });
  const week = `<p class="rf-week"><a class="ms-btn" href="${esc(`${ctx.base}/today`)}">${t2('This week’s parsha', 'פרשת השבוע')} <span class="rf-arr" aria-hidden="true">→</span></a></p>`;
  const books = new Map<string | null, Week[]>();
  for (const w of ws) books.set(w.chumash, [...(books.get(w.chumash) ?? []), w]);
  const blocks = [...books.entries()].map(([ch, list]) => {
    const rows = [...new Set(list.flatMap((w) => w.rows))];
    const lines = list.map((w) => ledgerLine(ctx, ctx.subjectHtml(w.parsha), w.rows, ctx.base + parshaPath(ctx, w.parsha))).join('');
    return `<li class="rf-book"><h2>${ch ? ctx.subjectHtml(ch) : t2('Other', 'שונות')} ${nh(ctx, rows)}</h2><ol class="rf-ledger">${lines}</ol></li>`;
  }).join('');
  const yt = yomTov(ctx);
  const ytRows = yt.flatMap((g) => g.rows);
  const ytHtml = ytRows.length
    ? `<section class="rf-yt"><h2>${t2('Yom tov drushim', 'דרושים למועדים')}</h2><ul class="rf-ledger rf-ledger-u">${ledgerLine(ctx, t2('Shiurim on maamarim for a yom tov or Shabbos Shuva', 'שיעורים על מאמרים למועד ולשבת שובה'), ytRows, `${ctx.base}/weekly/yom-tov/`, yt.map((g) => (g.sec ? ctx.subjectHtml(g.sec) : '')).filter(Boolean).join(SEP))}</ul></section>`
    : '';
  const folder = rowsOf(ctx, 'folder');
  const fold = folder.length
    ? `<section class="rf-fold"><h2>${t2('The second folder', 'התיקייה השנייה')}</h2>${note(ctx, { en: 'HM files more of these shiurim in a folder of its own (“שיעורים מיוחדים”) without a parsha. Many are a second upload of a shiur listed above; they are kept on their own page until the data marks which.', he: 'באתר המקור עוד משיעורים אלה בתיקייה נפרדת ("שיעורים מיוחדים") בלי פרשה. רבים מהם העלאה שנייה של שיעור שכבר מופיע כאן; הם בדף נפרד עד שהנתונים יסמנו אילו.' }, 'rf-note rf-small')}<ul class="rf-ledger rf-ledger-u">${ledgerLine(ctx, t2('Shiurim by maamar, from the second folder', 'שיעורים לפי מאמר, מהתיקייה השנייה'), folder, `${ctx.base}/weekly/folder/`)}</ul></section>`
    : '';
  // The outline is the page's index: a grid of chumashim, each a short ledger of parshiyos.
  const books2 = `<nav class="rf-grid" data-sec-index data-grid="outline" aria-label="Parshiyos"><ol class="rf-books">${blocks}</ol></nav>`;
  return `${head}${intro}${week}${books2}${ytHtml}${fold}`;
}

function renderParsha(page: PageSpec, route: Parameters<ModuleDef['render']>[1], ctx: SiteCtx): string {
  const w = page.data as Week;
  const groups = byPiece(w.rows);
  const parts = groups.map((g) => ({ title: pieceLabel(ctx, g.piece), rows: g.rows }));
  const title = ctx.b(parshaTitle(ctx, w.parsha));
  let html = courseBody(ctx, page, route, title, parts);
  const ws = weeks(ctx);
  const at = ws.findIndex((x) => x.parsha === w.parsha);
  const link = (x: Week | undefined) => (x ? { href: ctx.base + parshaPath(ctx, x.parsha), label: ctx.subjectHtml(x.parsha) } : null);
  const sib = siblings(ctx, { label: 'Parshiyos', prev: link(ws[at - 1]), next: link(ws[at + 1]), at: [at + 1, ws.length] });
  const lineBits = [w.chumash ? `<span class="rf-tag">${ctx.subjectHtml(w.chumash)}</span>` : '', `<span class="rf-tag">${num(groups.length)} ${groups.length === 1 ? t2('maamar', 'מאמר') : t2('maamarim', 'מאמרים')}</span>`].filter(Boolean);
  html = afterHead(html, `<p class="rf-tags">${lineBits.join(' ')}</p>`);
  // The same maamarim in the second folder: each count opens that maamar's group there.
  const fg = new Map(folderGroups(ctx).filter((g) => g.piece).map((g) => [g.piece as string, g.rows]));
  const also = groups.filter((g) => g.piece && fg.has(g.piece)).map((g) => ledgerLine(ctx, ctx.subjectHtml(g.piece as string), fg.get(g.piece as string) as RecordingDetail[], `${ctx.base}/weekly/folder/#${folderAnchor(ctx, g.piece as string)}`)).join('');
  const alsoHtml = also
    ? `<section class="rf-also"><h2>${t2('Also in the second folder', 'גם בתיקייה השנייה')}</h2>${note(ctx, { en: 'More shiurim on these maamarim, filed without a parsha; some are second uploads of the ones above.', he: 'עוד שיעורים על מאמרים אלה, בלי פרשה; חלקם העלאה שנייה של השיעורים שלמעלה.' }, 'rf-note rf-small')}<ul class="rf-ledger rf-ledger-u">${also}</ul></section>`
    : '';
  return `${html}${alsoHtml}${sib}`;
}

function renderFolder(page: PageSpec, ctx: SiteCtx): string {
  const rows = rowsOf(ctx, 'folder');
  const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows));
  const why = note(ctx, {
    en: 'HM’s folder “שיעורים מיוחדים”: shiurim of the weekly series filed with no parsha or section. Most name a maamar (a field the data has), so they are grouped by it; where the same maamar has a parsha page (or is on the yom tov page), a link leads there. Many of these are a second upload of a shiur on that page (same shiur, another file): the data does not mark them yet, so they stay here rather than appear twice.',
    he: 'התיקייה "שיעורים מיוחדים" באתר המקור: שיעורים מהסדרה השבועית בלי פרשה או מדור. רובם משויכים למאמר, ולכן הם מקובצים לפיו; כשיש למאמר דף פרשה (או שהוא בדף המועדים), קישור מוביל אליו. רבים מהם העלאה שנייה של שיעור שבאותו דף: הנתונים עדיין אינם מסמנים זאת, ולכן הם כאן ולא פעמיים.',
  });
  const weeklyByPiece = new Map<string, Week[]>();
  for (const w of weeks(ctx)) for (const r of w.rows) if (r.piece_sid) {
    const l = weeklyByPiece.get(r.piece_sid) ?? [];
    if (!l.includes(w)) l.push(w);
    weeklyByPiece.set(r.piece_sid, l);
  }
  // Maamarim of the weekly series' yom tov page (weekly rows with no parsha).
  const ytPieces = new Set(yomTov(ctx).flatMap((g) => g.rows.map((r) => r.piece_sid)).filter((p): p is string => p !== null));
  // By sefer (the maamar's `Piece.owner`), then by maamar under its own heading: one closed group per
  // sefer, so the page opens on three lines; a link to `#m-<maamar>` opens its group (client C2).
  const bySefer = new Map<string | null, PieceGroup[]>();
  for (const g of folderGroups(ctx)) {
    const k = pieceOwner(ctx, g.piece);
    bySefer.set(k, [...(bySefer.get(k) ?? []), g]);
  }
  const secs: Sec[] = [...bySefer.entries()].map(([owner, gs]) => ({
    id: `g-${owner ? owner.slice(owner.indexOf(':') + 1).replace(/_/g, '-') : 'none'}`,
    label: owner ? ctx.subjectHtml(owner) : t2('Maamar not identified', 'מאמר שלא זוהה'),
    count: gs.reduce((a, g) => a + g.rows.length, 0),
    hours: ctx.stats(gs.flatMap((g) => g.rows)).h,
    body: gs.map((g) => {
      const ws = g.piece ? (weeklyByPiece.get(g.piece) ?? []) : [];
      const yt = g.piece !== null && ytPieces.has(g.piece) ? [`<a href="${esc(`${ctx.base}/weekly/yom-tov/`)}">${t2('Weekly shiur', 'השיעור השבועי')}: ${t2('Yom tov drushim', 'דרושים למועדים')} <span class="rf-arr" aria-hidden="true">→</span></a>`] : [];
      const links = [...ws.map((w) => `<a href="${esc(ctx.base + parshaPath(ctx, w.parsha))}">${t2('Weekly shiur', 'השיעור השבועי')}: ${ctx.subjectHtml(w.parsha)} <span class="rf-arr" aria-hidden="true">→</span></a>`), ...yt].join(SEP);
      const h = g.piece ? `<h3 class="rf-m" id="${esc(folderAnchor(ctx, g.piece))}">${pieceLabel(ctx, g.piece)} ${nh(ctx, g.rows)}</h3>` : '';
      return `${h}${links ? `<p class="rf-mlinks">${links}</p>` : ''}${ctx.list(g.rows)}`;
    }).join(''),
  }));
  return `${head}${why}${sections(ctx, secs, { closed: true })}`;
}

function renderYomTov(page: PageSpec, ctx: SiteCtx): string {
  const yt = yomTov(ctx);
  const rows = yt.flatMap((g) => g.rows);
  const intro = note(ctx, { en: 'Shiurim of the weekly series on maamarim for a yom tov or Shabbos Shuva rather than a parsha, under the section of the sefer they belong to.', he: 'שיעורים מהסדרה השבועית על מאמרים למועד או לשבת שובה ולא לפרשה, לפי מדורם בספר.' });
  const body = yt.map((g) => `<h2 class="rf-m">${g.sec ? ctx.subjectHtml(g.sec) : t2('Other', 'שונות')} ${nh(ctx, g.rows)}</h2>${ctx.list(g.rows)}`).join('');
  return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(rows))}${intro}<div data-ms-queue>${body}</div>`;
}
