/**
 * moadim's occasion page (`/:occ/`, moadim.md "Pages"): one page per occasion with
 * `occasion_min` (20) or more recordings, and the narrower pages under it (DESIGN §3 family 1).
 *
 * The top block (`data-ms-today-content`) is what the home page's "Coming next" box loads for
 * the visitor's day through the Worker's today.json: the name, the coming date with every
 * named day on it, "Start with one" (one recording per language) and the two occasions after it.
 * Below it, seven bands: the Rebbe's voice (by year), maamarim by ד"ה, farbrengens of chassidim
 * (by year, `class_date.taught_year`, then farbrengen, `event.key`; with a link to the
 * `farbrengen` site), chazaras of the Rebbe's farbrengens (by year, then `farbrengen.key`), halachos of the day (`topic:halacha`, by teacher then series), classes and
 * ideas (by teacher), stories. Daily-cycle rows are not in the selection: a day's page links to
 * that day on `yomi` (`/yomi/d/MM-DD/`).
 *
 * The same module builds `/month/:month/itself/` (path with `:month`): the rows about a month
 * itself, when they reach 100 (lib.monthItself), as an occasion.
 *
 * No page holds more than 200 rows and nothing is paged (DESIGN principle 2):
 * - an occasion of 200 rows or fewer keeps its bands on the page as closed groups, each with its
 *   years, maamarim or teachers as closed groups inside;
 * - over 200, every band of 10+ rows has its own page, `/:occ/<band>/`. The Rebbe's band lists
 *   years under a year grid; teacher bands a who-teaches table and teacher groups; a teacher band
 *   over 200 goes by year instead, years of 10+ rows on pages `/:occ/<band>/<year>/`;
 * - the maamarim band lists seforim; a sefer of 10+ rows has a page `/:occ/maamar/<sefer>/`: a
 *   table of its maamarim (ד"ה, year, parts, hours, who taught each), every maamar of 10+ rows
 *   on a page `/:occ/maamar/<sefer>/<key>/` (key as the maamarim site's) with its teachers as
 *   groups, the smaller ones as groups on the sefer page.
 * Every page has the trail Moadim › month › occasion › band › sefer, and prev/next among its siblings
 * at the foot (the trail is the way up; the head stays short).
 *
 * params: { farbrengen?: "/farbrengen/" }
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type Crumb, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { bySpeaker, onMaamarimSite, crumbs, group, hebYear, langChips, PAGE_SIZE, pieceTable, related, siblings, sortInClass, str, type Params, type PieceRow, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { REBBE, countdownHtml, isDaySid, itselfPages, monthLabel, monthStyle, namedHtml, namedOn, occurrence, pages as occPages, runningSpan, t2, todayIso, upcoming, whenHtml, type Occ } from './lib';
import { OPEN_MAX, allClosed, rowList, byYear, eventFlat, eventList, eventSecs, pieceKey, pieceLabel, seriesList, teacherBlock, teacherSecs, yearHtml, yearSecs, yearX, type XFn, secsHtml, sourceSplit } from './groups';

export type Band = 'rebbe' | 'maamar' | 'farbrengen' | 'chazara' | 'halacha' | 'classes' | 'story';
const BANDS: Band[] = ['rebbe', 'maamar', 'farbrengen', 'chazara', 'halacha', 'classes', 'story'];
const BAND_T: Record<Band, [string, string]> = {
  rebbe: ["The Rebbe's voice", 'קול רבינו'],
  maamar: ['Maamarim, by ד"ה', 'מאמרים לפי ד"ה'],
  farbrengen: ['Farbrengens of chassidim', 'התוועדויות חסידים'],
  chazara: ["Chazaras of the Rebbe's farbrengens", 'חזרות על התוועדויות הרבי'],
  halacha: ['Halachos of the day', 'הלכות היום'],
  classes: ['Classes and ideas', 'שיעורים ורעיונות'],
  story: ['Stories', 'סיפורים'],
};
/** Band names in page titles (`Yud-Tes Kislev · Farbrengens of chassidim`). */
const BAND_NAME: Record<Band, [string, string]> = { ...BAND_T, maamar: ['Maamarim', 'מאמרים'] };

export function bandOf(r: RecordingDetail): Band {
  // Rabbi Seligson's zichronos.app stories (the Rebbe's voice clips among them) are stories.
  if (r.src === 'zichronos') return 'story';
  if (r.speaker_id === REBBE) return 'rebbe';
  if (r.genre.includes('genre:story')) return 'story';
  if (r.genre.includes('genre:farbrengen')) return 'farbrengen';
  // a chozer's review of a farbrengen of the Rebbe is no farbrengen (owner decision 20, 2026-12-23)
  if (r.genre.includes('genre:chazara')) return 'chazara';
  if (r.piece_sid || r.genre.includes('genre:maamar')) return 'maamar';
  if (r.topics.includes('topic:halacha')) return 'halacha';
  return 'classes';
}

/** "Start with one": per language, the recording whose maamar has the most classes; else the Rebbe's maamar; else the first class. */
export function startWithOne(ctx: SiteCtx, rows: RecordingDetail[]): { r: RecordingDetail; l: string; n: number }[] {
  const classes = (r: RecordingDetail) => (r.piece_sid ? (ctx.model.pieces.get(r.piece_sid)?.r.length ?? 0) : 0);
  const out: { r: RecordingDetail; l: string; n: number }[] = [];
  for (const l of ['he', 'yi', 'en']) {
    const rs = rows.filter((r) => r.l === l);
    if (!rs.length) continue;
    const score = (r: RecordingDetail) => classes(r) * 4 + (r.speaker_id === REBBE ? 2 : 0) + (r.play ? 1 : 0);
    const best = [...rs].sort((a, b) => score(b) - score(a) || (a.genre.includes('genre:daily') ? 1 : 0) - (b.genre.includes('genre:daily') ? 1 : 0) || a.o - b.o)[0];
    const rebbe = rs.find((r) => r.speaker_id === REBBE && r.genre.includes('genre:maamar'));
    const pick = best && classes(best) >= 2 ? best : rebbe ?? best;
    if (pick) out.push({ r: pick, l, n: classes(pick) });
  }
  return out;
}


/** The top block: shared by the occasion page and the home page's "Coming next" box. */
export function heroHtml(ctx: SiteCtx, o: Occ, iso: string): string {
  const running = runningSpan(ctx, o.sid, iso);
  const w = running ?? occurrence(ctx, o.sid, iso);
  const pagePathOf = (x: Occ) => `${ctx.base}/${x.key}/`;
  const name = `<p class="mo-hero-name"><a href="${esc(pagePathOf(o))}">${ctx.b(o.label)}</a></p>`;
  const now = w && w.from <= iso && iso <= w.to ? `<span class="mo-now">${t2('Now', 'עכשיו')}</span> <span class="ms-sep" aria-hidden="true">·</span> ` : '';
  const when = w ? `<p class="mo-when">${now}${whenHtml(w)}${now ? '' : countdownHtml(w.from)}</p>${namedHtml(ctx, namedOn(ctx, running ? iso : w.from))}` : '';
  const stats = `<p class="ms-sub">${ctx.statsHtml(o.rows, true)}</p>`;
  const picks = startWithOne(ctx, o.rows);
  const start = picks.length
    ? `<section class="mo-start"><h2>${t2('Start with one', 'התחילו באחד')}</h2>${ctx.list(picks.map((p) => p.r), {
        toolbar: false,
        x: (r) => {
          const p = picks.find((q) => q.r === r);
          return p && p.n >= 2 ? [`${num(p.n)} classes on this maamar`, `${num(p.n)} שיעורים על המאמר`] : null;
        },
      })}</section>`
    : '';
  const from = w?.from ?? iso;
  const then = upcoming(ctx, from).filter((x) => x.o.sid !== o.sid && x.w.from > from).slice(0, 2);
  const thenHtml = then.length
    ? `<nav class="mo-then"><h2>${t2('Then', 'ואחר כך')}</h2><ul>${then.map((x) => `<li><a href="${esc(pagePathOf(x.o))}">${ctx.b(x.o.label)}</a> <span class="mo-d">${whenHtml(x.w)}${countdownHtml(x.w.from)}</span></li>`).join('')}</ul></nav>`
    : '';
  return `<div class="mo-hero" data-ms-today-content data-ms-queue>${name}${when}${stats}${start}${thenHtml}</div>`;
}


// ---------------------------------------------------------------------------
// The page tree of an occasion
// ---------------------------------------------------------------------------

/** A page holds at most this many rows; past it, groups of MIN or more rows get a page of their own (DESIGN principle 2). */
const BIG = PAGE_SIZE;
const MIN = 10;
/** A band of this many rows gets its own page when its occasion is over 200 (`/:occ/<band>/`). */
export const BAND_MIN = MIN;
/** Rows of a sefer's maamar table (DESIGN C3 piece variant) before the smallest share one row. */
const TABLE_MAX = 22;

type Kind = 'root' | 'band' | 'sefer' | 'maamar' | 'year';
interface ONode {
  kind: Kind;
  o: Occ;
  band?: Band;
  /** Top-level work sid of a maamar ('' = none). */
  sefer?: string;
  /** piece sid ('' = maamarim with no named piece). */
  piece?: string;
  year?: number;
  rows: RecordingDetail[];
  path: string;
  title: Bilingual;
  /** Short HTML label (breadcrumb, sibling links). */
  label: string;
  trail: Crumb[];
  /** Child pages by key (band, sefer sid, piece sid, year). */
  kids: Map<string, ONode>;
  parent: ONode | null;
}

/** The sefer of a maamar: the top-level work (Sefer HaMaamarim, Likkutei Torah …), not a volume of it. */
const seferOf = (r: RecordingDetail): string => (r.work[0] ? `work:${r.work[0].slice(5).split('/')[0]}` : '');
const seferSlug = (k: string): string => (k ? k.slice(5).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x' : 'other');
function seferLabel(ctx: SiteCtx, k: string): Bilingual {
  if (!k) return { en: 'Other', he: 'אחר' };
  const s = ctx.subject(k);
  return { en: s?.label_en ?? s?.label_he ?? k, he: s?.label_he ?? s?.label_en ?? k };
}
function pieceTitle(ctx: SiteCtx, sid: string): Bilingual {
  const p = sid ? ctx.model.pieces.get(sid) : undefined;
  if (!p) return { en: 'Other maamarim', he: 'מאמרים נוספים' };
  return { en: `ד"ה ${p.label_he ?? sid}`, he: `ד"ה ${p.label_he ?? sid}` };
}

function split<K>(rows: RecordingDetail[], key: (r: RecordingDetail) => K): Map<K, RecordingDetail[]> {
  const m = new Map<K, RecordingDetail[]>();
  for (const r of rows) {
    const k = key(r);
    const l = m.get(k);
    if (l) l.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/** Bands with rows, in band order. */
const bandsOf = (rows: RecordingDetail[]): [Band, RecordingDetail[]][] => {
  const m = split(rows, bandOf);
  return BANDS.filter((b) => m.has(b)).map((b) => [b, m.get(b) as RecordingDetail[]]);
};
/** Seforim, largest first; rows with no work last. */
const seforimOf = (rows: RecordingDetail[]): [string, RecordingDetail[]][] =>
  [...split(rows, seferOf)].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
/** Maamarim, the most-taught first; unnamed last. */
const piecesOf = (rows: RecordingDetail[]): [string, RecordingDetail[]][] =>
  [...split(rows, (r) => r.piece_sid ?? '')].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length || a[0].localeCompare(b[0]));
/** Bands whose rows go by year when they are too many for one page. */
const byYearWhenBig = (b: Band) => b !== 'maamar';

function tree(ctx: SiteCtx, o: Occ, rootPath: string): ONode[] {
  const home: Crumb = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
  const month: Crumb[] = o.month ? [{ href: `${ctx.base}/month/${o.month}/`, label: ctx.b(monthLabel(ctx, o.month)) }] : [];
  const root: ONode = { kind: 'root', o, rows: o.rows, path: rootPath, title: o.label, label: ctx.b(o.label), trail: [home, ...month], kids: new Map(), parent: null };
  const out: ONode[] = [root];
  const kid = (p: ONode, key: string, n: Omit<ONode, 'o' | 'trail' | 'kids' | 'parent'>): ONode => {
    const c: ONode = { ...n, o, trail: [...p.trail, { href: ctx.base + p.path, label: p.label }], kids: new Map(), parent: p };
    p.kids.set(key, c);
    out.push(c);
    return c;
  };
  const titled = (a: Bilingual, b: Bilingual): Bilingual => ({ en: `${a.en} · ${b.en}`, he: `${a.he} · ${b.he}` });
  if (o.rows.length <= BIG) return out;
  for (const [b, rs] of bandsOf(o.rows)) {
    if (rs.length < MIN) continue;
    const bn = { en: BAND_NAME[b][0], he: BAND_NAME[b][1] };
    const band = kid(root, b, { kind: 'band', band: b, rows: rs, path: `${rootPath}${b}/`, title: titled(o.label, bn), label: bandLabel(b, false) });
    if (b === 'maamar') {
      for (const [s, ss] of seforimOf(rs)) {
        if (ss.length < MIN) continue;
        const sl = seferLabel(ctx, s);
        const sefer = kid(band, s, { kind: 'sefer', band: b, sefer: s, rows: ss, path: `${band.path}${seferSlug(s)}/`, title: titled(o.label, sl), label: ctx.b(sl) });
        for (const [pc, ps] of piecesOf(ss)) {
          if (ps.length < MIN) continue;
          kid(sefer, pc, { kind: 'maamar', band: b, sefer: s, piece: pc, rows: ps, path: `${sefer.path}${pc ? pieceKey(pc) : 'other'}/`, title: titled(o.label, pieceTitle(ctx, pc)), label: pieceLabel(ctx, pc) });
        }
      }
    } else if (rs.length > BIG && byYearWhenBig(b)) {
      for (const [y, ys] of byYear(rs)) {
        if (!y || ys.length < MIN) continue;
        kid(band, String(y), { kind: 'year', band: b, year: y, rows: ys, path: `${band.path}${y}/`, title: titled(titled(o.label, bn), { en: String(y), he: hebYear(y) }), label: yearHtml(y) });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Bodies
// ---------------------------------------------------------------------------

const maamarX: XFn = (r) => yearX(r);

/** Maamarim as groups (one per ד"ה), with their rows. */
function pieceSecs(ctx: SiteCtx, rows: RecordingDetail[], level: 2 | 3, pages?: Map<string, ONode>): Sec[] {
  return piecesOf(rows).map(([pc, ps]): Sec => {
    const id = `m-${pc ? pieceKey(pc) : 'other'}`;
    const page = pages?.get(pc);
    const base = { id, label: pieceLabel(ctx, pc), count: ps.length, hours: ctx.stats(ps).h, level };
    return page ? { ...base, href: ctx.base + page.path } : { ...base, body: rowList(ctx, ps, maamarX) };
  });
}

/** A band's name; the ד"ה isolated so it does not reorder the English around it. */
function bandLabel(b: Band, full = true): string {
  if (b === 'maamar' && full) return `<span class="ui-en">Maamarim, by <bdi lang="he" dir="rtl">ד"ה</bdi></span><span class="ui-he" lang="he" dir="rtl">מאמרים לפי ד"ה</span>`;
  return t2(...(full ? BAND_T[b] : BAND_NAME[b]));
}

/** The sections of a band, inline (h3 groups inside the band's group) or on its own page (h2). */
function bandSecs(ctx: SiteCtx, b: Band, rows: RecordingDetail[], node: ONode | null): { top: string; secs: Sec[] } {
  const lv: 2 | 3 = node ? 2 : 3;
  if (b === 'rebbe') {
    const { grid, secs } = yearSecs(ctx, rows, { level: lv, ...(node ? {} : { prefix: `${b}-` }) });
    return { top: grid, secs };
  }
  if (b === 'maamar') {
    if (!node) return { top: '', secs: pieceSecs(ctx, rows, 3) };
    // Band page: seforim; a sefer with its own page is a link, the others list their maamarim inside.
    const secs = seforimOf(rows).map(([s, ss]): Sec => {
      const page = node.kids.get(s);
      const base = { id: `g-${seferSlug(s)}`, label: ctx.b(seferLabel(ctx, s)), count: ss.length, hours: ctx.stats(ss).h, level: 2 as const };
      return page ? { ...base, href: ctx.base + page.path } : { ...base, body: secsHtml(ctx, pieceSecs(ctx, ss, 3), { level: 3 }) };
    });
    return { top: '', secs };
  }
  if (b === 'farbrengen' || b === 'chazara') {
    // Year (lib.rowYear: `taught_year`), then farbrengen (`event.key`; for a chazara `farbrengen.key`), its parts in order.
    const pages = node ? new Map([...node.kids.values()].map((k) => [k.year as number, ctx.base + k.path])) : undefined;
    const { grid, secs } = yearSecs(ctx, rows, { level: lv, ...(pages ? { pages } : { prefix: `${b}-` }), body: (rs, _y, h) => eventList(ctx, rs, h) });
    return { top: grid, secs };
  }
  if (node && node.kids.size) {
    const pages = new Map([...node.kids.values()].map((k) => [k.year as number, ctx.base + k.path]));
    const { grid, secs } = yearSecs(ctx, rows, { level: 2, pages });
    return { top: grid, secs };
  }
  if (b === 'halacha') {
    // Teacher first (who-table), the series as subheadings (`series_id` → `Series.name`).
    const prefix = node ? 't-' : 'halacha-t-';
    const deep = !!teacherSecs(ctx, rows, { prefix }).table;
    const h = lv === 2 ? (deep ? 'h4' : 'h3') : deep ? 'h5' : 'h4';
    return { top: teacherBlock(ctx, rows, { level: lv, prefix, body: (rs) => seriesList(ctx, rs, h) }), secs: [] };
  }
  // Stories: the archive's by teacher, then Rabbi Seligson's zichronos.app stories under their own heading.
  const tb = (rs: RecordingDetail[]) => teacherBlock(ctx, rs, { x: yearX, level: lv, ...(node ? {} : { prefix: `${b}-t-` }) });
  return { top: b === 'story' ? sourceSplit(ctx, rows, tb, { h: lv === 2 ? 'h3' : 'h4' }) : tb(rows), secs: [] };
}

function bandBody(ctx: SiteCtx, b: Band, rows: RecordingDetail[], node: ONode | null): string {
  const { top, secs } = bandSecs(ctx, b, rows, node);
  return top + secsHtml(ctx, secs, { level: node ? 2 : 3, index: !top });
}

/** The rows block: language chips and "Play all" only when some rows are in view. */
function rowsWrap(ctx: SiteCtx, rows: RecordingDetail[], inner: string, inView: boolean): string {
  const playAll = inView && rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  return `${inView ? langChips(ctx, rows) : ''}<div class="mo-bands" data-ms-queue data-ms-filterable>${playAll}${inner}</div>`;
}

/** prev / next among a parent's child pages of one kind, with the position. */
function sibsOf(ctx: SiteCtx, n: ONode, label: string): string {
  if (!n.parent) return '';
  const sibs = [...n.parent.kids.values()].filter((k) => k.kind === n.kind);
  if (sibs.length < 2) return '';
  const i = sibs.indexOf(n);
  const link = (k: ONode | undefined) => (k ? { href: ctx.base + k.path, label: k.label } : null);
  return siblings(ctx, { label, prev: link(sibs[i - 1]), next: link(sibs[i + 1]), at: [i + 1, sibs.length] });
}

function renderNode(ctx: SiteCtx, n: ONode, farb: string): string {
  const o = n.o;
  const farbLink = `<a class="mo-band-more" href="${esc(farb)}">${t2('More in the Farbrengen collection →', 'עוד באוסף ההתוועדויות ←')}</a>`;
  if (n.kind === 'root') {
    const secs = bandsOf(o.rows).map(([b, rs]): Sec => {
      const page = n.kids.get(b);
      const base = { id: `band-${b}`, label: bandLabel(b), count: rs.length, hours: ctx.stats(rs).h, level: 2 as const };
      if (page) return { ...base, href: ctx.base + page.path };
      return { ...base, body: bandBody(ctx, b, rs, null), ...(b === 'farbrengen' ? { links: farbLink } : {}) };
    });
    const inline = o.rows.filter((r) => !n.kids.has(bandOf(r)));
    // Under the top block every band starts closed.
    return rowsWrap(ctx, inline, secsHtml(ctx, secs, { index: false, openMax: 0 }), false);
  }
  if (n.kind === 'band') {
    const b = n.band as Band;
    const more = b === 'farbrengen' ? `<p class="ms-sec-links">${farbLink}</p>` : '';
    const { top, secs } = bandSecs(ctx, b, n.rows, n);
    return `${more}${rowsWrap(ctx, n.rows, top + secsHtml(ctx, secs, { index: !top }), secs.length > 0 && !allClosed(secs))}${sibsOf(ctx, n, 'Bands')}`;
  }
  if (n.kind === 'sefer') {
    const pcs = piecesOf(n.rows);
    // At most TABLE_MAX rows: past that, the smallest maamarim share one last row linking to their group.
    const keep = pcs.length > TABLE_MAX ? pcs.slice(0, TABLE_MAX - 1) : pcs;
    const fold = pcs.slice(keep.length);
    const rowOf = ([pc, ps]: [string, RecordingDetail[]]): PieceRow => {
      const page = n.kids.get(pc);
      const href = page ? ctx.base + page.path : `#m-${pc ? pieceKey(pc) : 'other'}`;
      const year = pc ? ctx.model.pieces.get(pc)?.year : undefined;
      const teachers = bySpeaker(ps).map(([sp, xs]) => ({ sp, parts: xs.length, href: page ? `${href}#t-${xs.length > 1 ? (sp ?? 'x') : 'one'}` : href }));
      // (one-recording teachers share `#t-one` on the maamar page: groups.ts teacherSecs)
      return { label: pc ? `<bdi lang="he" dir="rtl">${esc(ctx.model.pieces.get(pc)?.label_he ?? pc)}</bdi>` : t2('Other maamarim', 'מאמרים נוספים'), href, parts: ps.length, hours: ctx.stats(ps).h, teachers, ...(year ? { year } : {}) };
    };
    const foldRows = fold.flatMap(([, ps]) => ps);
    const rest: PieceRow[] = fold.length
      ? [{ label: t2(`${fold.length} more maamarim`, `עוד ${fold.length} מאמרים`), href: '#g-small', parts: foldRows.length, hours: ctx.stats(foldRows).h, teachers: bySpeaker(foldRows).map(([sp, xs]) => ({ sp, parts: xs.length, href: '#g-small' })) }]
      : [];
    const table = pieceTable(ctx, [...keep.map(rowOf), ...rest]);
    // Maamarim without a page of their own: one closed group, each maamar under its own heading.
    const small = pieceSecs(ctx, n.rows, 3, n.kids).filter((s) => s.body);
    const smallRows = n.rows.filter((r) => !n.kids.has(r.piece_sid ?? ''));
    const inner = small.map((s) => `<h3 class="ms-subhead" id="${esc(s.id)}">${s.label} <span class="ms-n">${s.count}</span></h3>${s.body}`).join('');
    const label = n.kids.size ? t2('Maamarim with fewer than 10 recordings', 'מאמרים עם פחות מ־10 הקלטות') : t2('Recordings', 'הקלטות');
    const grp = small.length ? group(`${label} <span class="ms-q">(${small.length})</span>`, inner, { id: 'g-small', count: smallRows.length, hours: ctx.stats(smallRows).h, level: 2, open: smallRows.length <= OPEN_MAX && !n.kids.size }) : '';
    return `${table}${grp ? rowsWrap(ctx, smallRows, grp, false) : ''}${sibsOf(ctx, n, 'Seforim')}`;
  }
  if (n.kind === 'maamar') {
    const pc = n.piece ?? '';
    const p = pc ? ctx.model.pieces.get(pc) : undefined;
    const rel = p && onMaamarimSite(ctx, pc) ? related(ctx, [{ href: `/maamarim/m/${pieceKey(pc)}/`, label: t2('This maamar in the Maamarim collection', 'המאמר באוסף המאמרים') }]) : '';
    return `${rowsWrap(ctx, n.rows, teacherBlock(ctx, n.rows, { x: maamarX }), n.rows.length <= OPEN_MAX)}${sibsOf(ctx, n, 'Maamarim')}${rel}`;
  }
  // year: a farbrengen year by farbrengen, any other band by teacher
  if (n.band === 'farbrengen' || n.band === 'chazara') {
    const flat = eventFlat(ctx, n.rows);
    if (flat) return `${rowsWrap(ctx, n.rows, flat, true)}${sibsOf(ctx, n, 'Years')}`;
    const secs = eventSecs(ctx, n.rows);
    return `${rowsWrap(ctx, n.rows, secsHtml(ctx, secs), !allClosed(secs))}${sibsOf(ctx, n, 'Years')}`;
  }
  return `${rowsWrap(ctx, n.rows, teacherBlock(ctx, n.rows, { x: yearX }), n.rows.length <= OPEN_MAX)}${sibsOf(ctx, n, 'Years')}`;
}

const occasion: ModuleDef = {
  name: 'site:occasion',
  pages(route, ctx) {
    const itself = route.path.includes(':month');
    if (!route.path.includes(':occ') && !itself) throw new Error('site:occasion: the path needs :occ or :month');
    const out: PageSpec[] = [];
    for (const o of itself ? itselfPages(ctx) : occPages(ctx)) {
      const rootPath = itself ? route.path.replace(':month', o.month as string) : route.path.replace(':occ', o.key);
      for (const n of tree(ctx, o, rootPath)) {
        if (n.rows.length > BIG && n.kind !== 'root' && n.kind !== 'band' && n.kind !== 'sefer') console.warn(`moadim: ${n.path} holds ${n.rows.length} rows`);
        out.push({ path: n.path, vars: itself ? { month: o.month as string } : { occ: o.key }, title: n.title, data: n, trail: n.trail, crumb: n.label });
      }
    }
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const farb = str(p, 'farbrengen') ?? '/farbrengen/';
    const iso = todayIso(ctx);
    const n = page.data as ONode;
    const o = n.o;
    const mm = o.month;
    const itself = o.key.startsWith('month/');
    const kind = isDaySid(o.sid) ? '' : itself ? t2('The month itself', 'החודש עצמו') : t2('A season', 'תקופה');
    const eyebrow = mm ? `<p class="mo-eyebrow"><a href="${esc(`${ctx.base}/month/${mm}/`)}">${ctx.b(monthLabel(ctx, mm))}</a>${kind ? ` <span class="ms-sep" aria-hidden="true">·</span> ${kind}` : ''}</p>` : `<p class="mo-eyebrow"><a href="${esc(`${ctx.base}/months/`)}">${t2('Through the year', 'במשך השנה')}</a></p>`;
    const wrap = (inner: string) => `<div class="mo-occ" data-ms-month="${esc(mm ?? '')}"${monthStyle(mm)}>${inner}</div>`;
    const root = n.kind === 'root';
    const h1 = root ? ctx.b(o.label) : n.label;
    const head = `<header class="mo-occ-head ms-pagehead">${root ? eyebrow : ''}<h1>${h1}</h1>${root ? '' : `<p class="ms-sub">${ctx.statsHtml(n.rows, true)}</p>`}</header>`;
    const crumb = crumbs(ctx, n.trail, n.label);
    if (!root) return wrap(`${crumb}${head}${renderNode(ctx, n, farb)}`);
    // Same season: the occasion pages before and after this one in the calendar.
    const all = itself ? itselfPages(ctx) : occPages(ctx);
    const i = all.findIndex((x) => x.sid === o.sid);
    const nb = (x: Occ | undefined) => (x ? { href: `${ctx.base}/${x.key}/`, label: ctx.b(x.label) } : null);
    const season = siblings(ctx, { label: itself ? 'Months' : 'Occasions', prev: nb(all[i - 1] ?? all[all.length - 1]), next: nb(all[i + 1] ?? all[0]) });
    // A day's daily study (Tanya, Hayom Yom) is on yomi, not here: its day page.
    const dm = /^cal:(\d\d-\d\d)$/.exec(o.sid);
    const yomi = dm ? `<p class="mo-yomi"><a href="${esc(`/yomi/d/${dm[1]}/`)}">${t2("The day's Tanya and Hayom Yom", 'התניא וה״היום יום״ של היום')} →</a> <span class="ms-q">${t2('in Yomi', 'ביומי')}</span></p>` : '';
    // 10 Shevat: the maamarim said on it have a page of their own, by chapter (the day is the data's, basi-legani.json).
    const basi = ctx.model.basiLegani?.cal === o.sid ? `<p class="mo-yomi"><a href="/maamarim/basi-legani/">${t2('Basi LeGani, chapter by chapter', 'באתי לגני, פרק אחר פרק')} →</a> <span class="ms-q">${t2('in Maamarim', 'במאמרים')}</span></p>` : '';
    return wrap(`${crumb}${head}${heroHtml(ctx, o, iso)}${basi}${yomi}<h2 class="mo-all-h">${t2('All recordings', 'כל ההקלטות')}</h2>${renderNode(ctx, n, farb)}<div class="mo-season">${season}</div>`);
  },
};
export default occasion;
