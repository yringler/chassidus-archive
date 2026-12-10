/**
 * moadim's occasion page (`/:occ/`, moadim.md "Pages"): one page per occasion with
 * `occasion_min` (20) or more recordings, 200 rows a page and at most two pages.
 *
 * An occasion over 400 recordings (Yud-Tes Kislev, Rosh Hashanah, Pesach …) becomes an outline
 * (AGENTS.md "Pagination and counts"): the top block, then its genres (the five bands below), each
 * linking to `/:occ/<band>/` with exactly the rows it counts; bands under 10 rows stay inline. A
 * band over 400 is split again: maamarim by sefer, farbrengens (and the Rebbe's band) by decade,
 * then year (the `outline` param overrides the levels after the band).
 *
 * The top block (`data-ms-today-content`) is what the home page's "Coming next" box loads for
 * the visitor's day through the Worker's today.json: the name, the coming date with every
 * named day on it, "Start with one" (one recording per language) and the two occasions after it.
 * Below it, five bands: the Rebbe's voice (by year, a year list on top), maamarim by ד"ה,
 * farbrengens of chassidim (with a link to the `farbrengen` site), classes and ideas (by
 * teacher), stories. Daily-cycle rows only on the day's own page (lib.occRows).
 *
 * params: { farbrengen?: "/farbrengen/", outline?: levels after the band (default: the sefer's top-level work, "decade", "year") }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/course/index';
import { bySpeaker, chunkGroups, langChips, pagePath, pagerHtml, pageSize, pageTitle, sortInClass, str, yearNum, type Chunk, type Paging, type Params } from '../../../framework/modules/util';
import { isOutline, outlineHtml, outlineLevels, outlinePages, trailHtml, type Level, type OutlineAt } from '../../../framework/modules/outline';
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
/** Band names in page titles (`Yud-Tes Kislev · Farbrengens of chassidim`). */
const BAND_NAME: Record<Band, [string, string]> = { ...BAND_T, maamar: ['Maamarim', 'מאמרים'] };

function bandOf(r: RecordingDetail): Band {
  if (r.speaker_id === REBBE) return 'rebbe';
  if (r.genre.includes('genre:story')) return 'story';
  if (r.genre.includes('genre:farbrengen')) return 'farbrengen';
  if (r.piece_sid || r.genre.includes('genre:maamar')) return 'maamar';
  return 'classes';
}

interface Seg { band: Band; key: string; head: string }
interface OccPage {
  o: Occ;
  chunks: Chunk<Seg>[];
  paging: Paging;
  firstPage: Map<string, number>;
  /** On a narrower page of an outlined occasion (a band, then a decade or a sefer): where it sits and its rows. */
  sub?: { at: OutlineAt; rows: RecordingDetail[] };
}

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


/** Where a row group's first rows sit: `band` and `band:key` → page number. */
function firstPages(chunked: Chunk<Seg>[][]): Map<string, number> {
  const firstPage = new Map<string, number>();
  chunked.forEach((cs, i) => {
    for (const c of cs) {
      if (!firstPage.has(c.group.band)) firstPage.set(c.group.band, i + 1);
      if (!firstPage.has(`${c.group.band}:${c.group.key}`)) firstPage.set(`${c.group.band}:${c.group.key}`, i + 1);
    }
  });
  return firstPage;
}

/** The genre (band) level of the outline: one key per row, in band order. */
function bandLevel(): Level {
  return {
    name: 'genre',
    keys: (r) => [bandOf(r)],
    label: (k) => t2(...BAND_NAME[k as Band]),
    title: (k) => ({ en: BAND_NAME[k as Band][0], he: BAND_NAME[k as Band][1] }),
    slug: (k) => k,
    order: (a, b) => BANDS.indexOf(a as Band) - BANDS.indexOf(b as Band),
  };
}

/**
 * The sefer of a maamar: the top-level work (Sefer HaMaamarim, Likkutei Torah, Hemshech Samach
 * Vov …), not a volume of it, so a band of maamarim splits into a handful of seforim.
 */
function seferLevel(ctx: SiteCtx): Level {
  const top = (w: string) => `work:${w.slice(5).split('/')[0]}`;
  return {
    name: 'book',
    keys: (r) => [...new Set(r.work.map(top))],
    label: (k) => ctx.subjectHtml(k),
    title: (k) => {
      const s = ctx.subject(k);
      return { en: s?.label_en ?? s?.label_he ?? k, he: s?.label_he ?? s?.label_en ?? k };
    },
    slug: (k) => k.slice(5).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x',
  };
}

/** Contents: the bands with counts; under the Rebbe's band, the years (same date across the years). */
function contentsHtml(ctx: SiteCtx, label: string, rows: RecordingDetail[], firstPage: Map<string, number>, at: (n: number, anchor: string) => string): string {
  const counts = new Map<Band, number>();
  for (const r of rows) counts.set(bandOf(r), (counts.get(bandOf(r)) ?? 0) + 1);
  const years = [...new Set(rows.filter((r) => r.speaker_id === REBBE).map((r) => yearNum(r.year[0] ?? '') ?? 0))].filter(Boolean).sort((a, b) => a - b);
  return `<nav class="mo-contents" aria-label="${esc(label)}"><ol>${BANDS.filter((b) => counts.get(b)).map((b) => {
    const yl = b === 'rebbe' && years.length > 1
      ? `<span class="mo-years">${years.map((yy) => `<a href="${at(firstPage.get(`rebbe:y${yy}`) ?? 1, `y${yy}`)}"><span class="ui-en">${yy}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(yy)}</span></a>`).join('')}</span>`
      : '';
    return `<li><a href="${at(firstPage.get(b) ?? 1, `band-${b}`)}">${t2(...BAND_T[b])}</a> <span class="ms-n">${num(counts.get(b) ?? 0)}</span>${yl}</li>`;
  }).join('')}</ol></nav>`;
}

/** The bands of one page: band headings, then each sub-group (year, maamar, teacher) with its rows. */
function bandsHtml(ctx: SiteCtx, chunks: Chunk<Seg>[], page: number, firstPage: Map<string, number>, farb: string): string {
  let body = '';
  let open: Band | null = null;
  for (const c of chunks) {
    if (c.group.band !== open) {
      if (open) body += '</section>';
      open = c.group.band;
      const first = firstPage.get(open) === page;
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
  return body;
}

const occasion: ModuleDef = {
  name: 'site:occasion',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    if (!route.path.includes(':occ')) throw new Error('site:occasion: the path needs :occ');
    const size = pageSize(p);
    const levels = [bandLevel(), ...outlineLevels(ctx, p, [seferLevel(ctx), 'decade', 'year'])];
    const out: PageSpec[] = [];
    for (const o of occPages(ctx)) {
      const base = route.path.replace(':occ', o.key);
      out.push(...outlinePages(ctx, o.rows, {
        path: base,
        title: o.label,
        vars: { occ: o.key },
        levels,
        extra: o,
        leaf: (rows, at) => {
          const whole = at.trail.length === 0;
          const chunked = chunkGroups(ctx, segments(ctx, rows), size);
          const firstPage = firstPages(chunked);
          const labels = chunked.map((cs) => (cs[0] ? t2(...BAND_T[cs[0].group.band]) : ''));
          return chunked.map((chunks, i): PageSpec => {
            const paging: Paging = { base: at.path, page: i + 1, pages: chunked.length, labels };
            const data: OccPage = whole ? { o, chunks, paging, firstPage } : { o, chunks, paging, firstPage, sub: { at, rows } };
            return { path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1), data };
          });
        },
      }));
    }
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const farb = str(p, 'farbrengen') ?? '/farbrengen/';
    const iso = todayIso(ctx);
    const o = (isOutline(page.data) ? page.data.extra : (page.data as OccPage).o) as Occ;
    const mm = o.month;
    const eyebrow = mm ? `<p class="mo-eyebrow"><a href="${esc(`${ctx.base}/month/${mm}/`)}">${ctx.b(monthLabel(ctx, mm))}</a>${isDaySid(o.sid) ? '' : ` <span class="ms-sep" aria-hidden="true">·</span> ${t2('A season', 'תקופה')}`}</p>` : '';
    const wrap = (inner: string) => `<div class="mo-occ" data-ms-month="${esc(mm ?? '')}"${monthStyle(mm)}>${inner}</div>`;

    // Same season: the occasion pages before and after this one in the calendar.
    const all = occPages(ctx);
    const i = all.findIndex((x) => x.sid === o.sid);
    const nb = (x: Occ | undefined) => (x ? { href: `${ctx.base}/${x.key}/`, label: ctx.b(x.label) } : null);
    const season = `<div class="mo-season">${prevNext(ctx, nb(all[i - 1] ?? all[all.length - 1]), nb(all[i + 1] ?? all[0]))}</div>`;

    if (isOutline(page.data)) {
      const d = page.data;
      const root = d.at.trail.length === 0;
      const head = `<header class="mo-occ-head ms-pagehead">${eyebrow}<h1>${ctx.b(root ? o.label : d.at.title)}</h1>${root ? '' : `<p class="ms-sub">${ctx.statsHtml(d.rows, true)}</p>`}</header>`;
      const hero = root && d.paging.page === 1 ? heroHtml(ctx, o, iso) : '';
      return wrap(`${head}${hero}${outlineHtml(ctx, d)}${root ? season : ''}`);
    }

    const { chunks, paging, firstPage, sub } = page.data as OccPage;
    const rows = sub ? sub.rows : o.rows;
    const at = (n: number, anchor: string) => `${esc(ctx.base + pagePath(paging.base, n))}#${anchor}`;
    const title = sub ? sub.at.title : o.label;
    const head = `<header class="mo-occ-head ms-pagehead">${eyebrow}<h1>${ctx.b(title)}</h1>${sub ? `<p class="ms-sub">${ctx.statsHtml(rows, true)}</p>` : ''}</header>`;
    const hero = !sub && paging.page === 1 ? heroHtml(ctx, o, iso) : '';
    const trail = sub ? trailHtml(ctx, sub.at.trail) : '';
    // A narrower page holds one band: contents only for the Rebbe's band (its years).
    const contents = !sub || rows.some((r) => r.speaker_id === REBBE) ? contentsHtml(ctx, title.en, rows, firstPage, at) : '';
    const body = bandsHtml(ctx, chunks, paging.page, firstPage, farb);
    const pageRows = chunks.flatMap((c) => c.rows);
    const allRows = segments(ctx, rows).flatMap((g) => g.rows);
    const shardName = `occ${paging.base.replace(/\/+$/, '').replace(/\//g, '-')}`;
    const shard = paging.pages > 1 ? ` data-ms-shard="${esc(ctx.shard(shardName, allRows.map((r) => ctx.rowData(r))))}"` : '';
    const playAll = pageRows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return wrap(`${head}${trail}${hero}${contents}${langChips(ctx, paging.pages > 1 ? rows : pageRows)}<div class="mo-bands" data-ms-queue data-ms-filterable${shard}>${playAll}${body}</div>${pagerHtml(ctx, paging)}${sub ? '' : season}`);
  },
};
export default occasion;
