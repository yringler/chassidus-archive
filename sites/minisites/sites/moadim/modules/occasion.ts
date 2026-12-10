/**
 * moadim's occasion page (`/:occ/`, moadim.md "Pages"): one page per occasion with
 * `occasion_min` (20) or more recordings, paged at `page_size` rows.
 *
 * The top block (`data-ms-today-content`) is what the home page's "Coming next" box loads for
 * the visitor's day through the Worker's today.json: the name, the coming date with every
 * named day on it, "Start with one" (one recording per language) and the two occasions after it.
 * Below it, five bands: the Rebbe's voice (by year, a year list on top), maamarim by ד"ה,
 * farbrengens of chassidim (with a link to the `farbrengen` site), classes and ideas (by
 * teacher), stories. Daily-cycle rows only on the day's own page (lib.occRows).
 *
 * params: { page_size?: 75, farbrengen?: "/farbrengen/" }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/course/index';
import { bySpeaker, chunkGroups, langChips, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, str, yearNum, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { REBBE, countdownHtml, isDaySid, monthLabel, monthStyle, namedHtml, namedOn, occurrence, pages as occPages, runningSpan, t2, todayIso, upcoming, whenHtml, type Occ } from './lib';

type Band = 'rebbe' | 'maamar' | 'farbrengen' | 'classes' | 'story';
const BANDS: Band[] = ['rebbe', 'maamar', 'farbrengen', 'classes', 'story'];
const BAND_T: Record<Band, [string, string]> = {
  rebbe: ["The Rebbe's voice", 'קול רבינו'],
  maamar: ['Maamarim, by ד"ה', 'מאמרים לפי ד"ה'],
  farbrengen: ['Farbrengens of chassidim', 'התוועדויות חסידים'],
  classes: ['Classes and ideas', 'שיעורים ורעיונות'],
  story: ['Stories', 'סיפורים'],
};

function bandOf(r: RecordingDetail): Band {
  if (r.speaker_id === REBBE) return 'rebbe';
  if (r.genre.includes('genre:story')) return 'story';
  if (r.genre.includes('genre:farbrengen')) return 'farbrengen';
  if (r.piece_sid || r.genre.includes('genre:maamar')) return 'maamar';
  return 'classes';
}

interface Seg { band: Band; key: string; head: string }
interface OccPage { o: Occ; chunks: Chunk<Seg>[]; paging: Paging; firstPage: Map<string, number> }

/** Bands and their sub-groups, in page order. */
function segments(ctx: SiteCtx, rows: RecordingDetail[]): { group: Seg; rows: RecordingDetail[] }[] {
  const by = new Map<Band, RecordingDetail[]>();
  for (const r of rows) {
    const b = bandOf(r);
    by.set(b, [...(by.get(b) ?? []), r]);
  }
  const out: { group: Seg; rows: RecordingDetail[] }[] = [];
  for (const band of BANDS) {
    const rs = by.get(band);
    if (!rs?.length) continue;
    if (band === 'rebbe') {
      // The same date across the years: one group per year, oldest first.
      const ys = new Map<number, RecordingDetail[]>();
      for (const r of rs) {
        const y = yearNum(r.year[0] ?? '') ?? 0;
        ys.set(y, [...(ys.get(y) ?? []), r]);
      }
      for (const y of [...ys.keys()].sort((a, b) => (a || 1e9) - (b || 1e9))) {
        out.push({ group: { band, key: `y${y || 'x'}`, head: y ? `<span class="ui-en">${y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(y)}</span>` : t2('Year unknown', 'שנה לא ידועה') }, rows: sortInClass(ys.get(y) as RecordingDetail[]) });
      }
    } else if (band === 'maamar') {
      // One group per maamar (ד"ה), the most-taught first; maamarim with no named piece last.
      const ps = new Map<string, RecordingDetail[]>();
      for (const r of rs) ps.set(r.piece_sid ?? '', [...(ps.get(r.piece_sid ?? '') ?? []), r]);
      const keys = [...ps.keys()].sort((a, b) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0) || (ps.get(b)?.length ?? 0) - (ps.get(a)?.length ?? 0) || a.localeCompare(b));
      keys.forEach((k, i) => {
        const p = k ? ctx.model.pieces.get(k) : undefined;
        const head = p
          ? `<span dir="rtl" lang="he">ד"ה <bdi>${esc(p.label_he ?? k)}</bdi></span>${p.year ? ` <span class="ms-n"><span class="ui-en">${p.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(p.year)}</span></span>` : ''}`
          : t2('Other maamarim', 'מאמרים נוספים');
        out.push({ group: { band, key: `p${i}`, head }, rows: sortInClass(ps.get(k) as RecordingDetail[]) });
      });
    } else {
      bySpeaker(rs).forEach(([sp, xs], i) => out.push({ group: { band, key: `s${sp ?? i}`, head: ctx.speakerHtml(sp) }, rows: sortInClass(xs) }));
    }
  }
  return out;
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

const occasion: ModuleDef = {
  name: 'site:occasion',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (!route.path.includes(':occ')) throw new Error('site:occasion: the path needs :occ');
    const size = pageSize(p);
    const out: PageSpec[] = [];
    for (const o of occPages(ctx)) {
      const base = route.path.replace(':occ', o.key);
      const segs = segments(ctx, o.rows);
      const chunked = chunkGroups(ctx, segs, size);
      const firstPage = new Map<string, number>();
      chunked.forEach((cs, i) => {
        for (const c of cs) {
          if (!firstPage.has(c.group.band)) firstPage.set(c.group.band, i + 1);
          if (!firstPage.has(`${c.group.band}:${c.group.key}`)) firstPage.set(`${c.group.band}:${c.group.key}`, i + 1);
        }
      });
      const labels = chunked.map((cs) => (cs[0] ? t2(...BAND_T[cs[0].group.band]) : ''));
      chunked.forEach((chunks, i) => {
        const data: OccPage = { o, chunks, paging: { base, page: i + 1, pages: chunked.length, labels }, firstPage };
        out.push({ path: pagePath(base, i + 1), vars: { occ: o.key }, title: pageTitle(o.label, i + 1), data });
      });
    }
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const { o, chunks, paging, firstPage } = page.data as OccPage;
    const iso = todayIso(ctx);
    const at = (n: number, anchor: string) => `${esc(ctx.base + pagePath(paging.base, n))}#${anchor}`;
    const mm = o.month;
    const eyebrow = mm ? `<p class="mo-eyebrow"><a href="${esc(`${ctx.base}/month/${mm}/`)}">${ctx.b(monthLabel(ctx, mm))}</a>${isDaySid(o.sid) ? '' : ` <span class="ms-sep" aria-hidden="true">·</span> ${t2('A season', 'תקופה')}`}</p>` : '';
    const head = `<header class="mo-occ-head ms-pagehead">${eyebrow}<h1>${ctx.b(o.label)}</h1></header>`;
    const hero = paging.page === 1 ? heroHtml(ctx, o, iso) : '';

    // Contents: the bands with counts; under the Rebbe's band, the years (same date across the years).
    const counts = new Map<Band, number>();
    for (const r of o.rows) counts.set(bandOf(r), (counts.get(bandOf(r)) ?? 0) + 1);
    const years = [...new Set(o.rows.filter((r) => r.speaker_id === REBBE).map((r) => yearNum(r.year[0] ?? '') ?? 0))].filter(Boolean).sort((a, b) => a - b);
    const contents = `<nav class="mo-contents" aria-label="${esc(o.label.en)}"><ol>${BANDS.filter((b) => counts.get(b)).map((b) => {
      const yl = b === 'rebbe' && years.length > 1
        ? `<span class="mo-years">${years.map((yy) => `<a href="${at(firstPage.get(`rebbe:y${yy}`) ?? 1, `y${yy}`)}"><span class="ui-en">${yy}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(yy)}</span></a>`).join('')}</span>`
        : '';
      return `<li><a href="${at(firstPage.get(b) ?? 1, `band-${b}`)}">${t2(...BAND_T[b])}</a> <span class="ms-n">${num(counts.get(b) ?? 0)}</span>${yl}</li>`;
    }).join('')}</ol></nav>`;

    // The bands on this page.
    const farb = str(p, 'farbrengen') ?? '/farbrengen/';
    let body = '';
    let open: Band | null = null;
    for (const c of chunks) {
      if (c.group.band !== open) {
        if (open) body += '</section>';
        open = c.group.band;
        const first = firstPage.get(open) === paging.page;
        const more = open === 'farbrengen' ? ` <a class="mo-band-more" href="${esc(farb)}">${t2('More in the Farbrengen collection →', 'עוד באוסף ההתוועדויות ←')}</a>` : '';
        const cont = first ? '' : ` <span class="ms-cont">(${ctx.t('continued')})</span>`;
        body += `<section class="mo-band" data-band="${open}"><h2${first ? ` id="band-${open}"` : ''}>${t2(...BAND_T[open])}${cont}${more}</h2>`;
      }
      const id = c.start === 0 && c.group.band === 'rebbe' ? ` id="${esc(c.group.key)}"` : '';
      const cont = c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
      const x = (r: RecordingDetail): [string, string] | null => {
        if (c.group.band === 'rebbe') return null;
        const yy = yearNum(r.year[0] ?? '');
        return yy ? [String(yy), hebYear(yy)] : null;
      };
      body += `<div class="ms-sub"${id}><h3 class="ms-subhead">${c.group.head}${cont}</h3>${ctx.list(c.rows, { toolbar: false, x })}</div>`;
    }
    if (open) body += '</section>';

    const pageRows = chunks.flatMap((c) => c.rows);
    const allRows = segments(ctx, o.rows).flatMap((g) => g.rows);
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard(`occ-${o.key}`, allRows.map((r) => ctx.rowData(r))))}"` : '';
    const playAll = pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';

    // Same season: the occasion pages before and after this one in the calendar.
    const all = occPages(ctx);
    const i = all.findIndex((x) => x.sid === o.sid);
    const nb = (x: Occ | undefined) => (x ? { href: `${ctx.base}/${x.key}/`, label: ctx.b(x.label) } : null);
    const season = `<div class="mo-season">${prevNext(ctx, nb(all[i - 1] ?? all[all.length - 1]), nb(all[i + 1] ?? all[0]))}</div>`;
    return `<div class="mo-occ" data-ms-month="${esc(mm ?? '')}"${monthStyle(mm)}>${head}${hero}${contents}${langChips(ctx, paging.pages > 1 ? o.rows : pageRows)}<div class="mo-bands" data-ms-queue data-ms-filterable${shard}>${playAll}${body}</div>${pagerHtml(ctx, paging)}${season}</div>`;
  },
};
export default occasion;
