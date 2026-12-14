/**
 * Tanya across both tracks.
 *   `/tanya/`             per part of Tanya he taught, the grid of all its sections (`Subject` children
 *                         of the part's work, in book order): a Yiddish and a Hebrew cell per chapter
 *                         (parts, hours), empty cells left as gaps; rows of the part on no chapter
 *                         listed below, by class.
 *   `/tanya/:book/:n/`    one chapter: the Yiddish classes and the Hebrew classes side by side, prev /
 *                         next taught chapter, a link to the chapter on the tanya site (other teachers).
 * A row's chapter is a `section` sid that is a child of the part's work (no title is read).
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { byClass, chapterHtml, columnsHtml, courseOrder, hoursOf, LANGS, langChip, SEP, sectionsOf } from './lib';

const PARTS = ['likkutei_amarim', 'shaar_hayichud', 'igeres_hateshuva', 'igeres_hakodesh', 'kuntres_acharon'];

export interface Ch { sid: string; n: number | null; key: string; rows: RecordingDetail[] }
export interface Part { key: string; slug: string; work: string; chapters: Ch[]; rows: RecordingDetail[]; loose: RecordingDetail[] }

export function tanyaParts(ctx: SiteCtx): Part[] {
  return ctx.cache('gp:tanya', () => {
    const out: Part[] = [];
    for (const key of PARTS) {
      const work = `work:tanya/${key}`;
      const rows = ctx.rows.filter((r) => r.work.includes(work));
      if (!rows.length) continue;
      const secs = sectionsOf(ctx, work);
      const at = new Set(secs.map((s) => s.sid));
      const chapters: Ch[] = secs.map((s) => ({ sid: s.sid, n: s.n, key: s.n !== null ? String(s.n) : ctx.sectionKey(s.sid), rows: rows.filter((r) => r.section.includes(s.sid)) }));
      const loose = rows.filter((r) => !r.section.some((x) => at.has(x)));
      out.push({ key, slug: key.replace(/_/g, '-'), work, chapters, rows, loose });
    }
    return out;
  });
}

export function chapterHref(ctx: SiteCtx, p: Part, c: Ch): string {
  return `${ctx.base}/tanya/${p.slug}/${encodeURIComponent(c.key)}/`;
}

function partName(ctx: SiteCtx, p: Part): string {
  return ctx.subjectHtml(p.work);
}

function chTitle(ctx: SiteCtx, c: Ch): string {
  if (c.n !== null) return bi(`Chapter ${c.n}`, `פרק ${hebNum(c.n)}`);
  return chapterHtml(ctx, c.sid);
}

function chPlain(ctx: SiteCtx, p: Part, c: Ch): Bilingual {
  const w = ctx.subject(p.work);
  const s = ctx.subject(c.sid);
  const he = `${w?.label_he ?? ''} ${c.n !== null ? `פרק ${hebNum(c.n)}` : (s?.label_he ?? c.key)}`.trim();
  const en = `${w?.label_en ?? w?.label_he ?? ''} ${c.n !== null ? `ch. ${c.n}` : (s?.label_en ?? s?.label_he ?? c.key)}`.trim();
  return { he, en };
}

/** One cell of the coverage grid: the chapter number and a Yiddish and a Hebrew mark. */
function cell(ctx: SiteCtx, p: Part, c: Ch): string {
  const marks = LANGS.map((l) => {
    const rs = c.rows.filter((r) => r.l === l);
    const t = rs.length ? `${num(rs.length)}` : '';
    const lab = rs.length ? `${ctx.t(l)}: ${num(rs.length)} ${ctx.b({ en: 'parts', he: 'חלקים' })}, ${num(hoursOf(rs))} ${ctx.t('hours')}` : '';
    return rs.length ? `<span class="gp-m" data-l="${l}"><span class="gp-m-n">${t}</span><span class="gp-vh">${lab}</span></span>` : `<span class="gp-m gp-m-empty" data-l="${l}" aria-hidden="true"></span>`;
  }).join('');
  const label = c.n !== null ? bi(String(c.n), hebNum(c.n)) : chapterHtml(ctx, c.sid);
  const inner = `<span class="gp-cell-n">${label}</span><span class="gp-marks">${marks}</span>`;
  return c.rows.length
    ? `<li class="gp-cell"><a href="${esc(chapterHref(ctx, p, c))}">${inner}</a></li>`
    : `<li class="gp-cell gp-cell-empty"><span>${inner}<span class="gp-vh">${bi('not taught', 'לא נלמד')}</span></span></li>`;
}

export function legend(ctx: SiteCtx, of: [string, string] = ['chapter', 'פרק']): string {
  return `<p class="gp-legend">${LANGS.map((l) => `<span class="gp-key" data-l="${l}"><span class="gp-m" data-l="${l}" aria-hidden="true"></span> ${ctx.t(l)}</span>`).join(' ')} <span class="gp-key"><span class="gp-m gp-m-empty" aria-hidden="true"></span> ${bi('not taught', 'לא נלמד')}</span> <span class="gp-legend-t">${bi(`The number in a cell is the parts (recordings) of that ${of[0]}.`, `המספר בכל משבצת הוא מספר החלקים (ההקלטות) של אותו ${of[1]}.`)}</span></p>`;
}

function coverLine(ctx: SiteCtx, p: Part): string {
  const by = LANGS.map((l) => {
    const n = p.chapters.filter((c) => c.rows.some((r) => r.l === l)).length;
    return n ? `${langChip(ctx, l)} ${num(n)} ${bi('chapters', 'פרקים')}` : '';
  }).filter(Boolean);
  const both = p.chapters.filter((c) => LANGS.every((l) => c.rows.some((r) => r.l === l))).length;
  if (both) by.push(`${num(both)} ${bi('in both', 'בשתיהן')}`);
  const none = p.chapters.filter((c) => !c.rows.length && c.n !== null).length;
  if (none) by.push(`${num(none)} ${bi('not taught', 'לא נלמדו')}`);
  return by.join(SEP);
}

function indexPage(ctx: SiteCtx, title: string): string {
  const parts = tanyaParts(ctx);
  const blocks = parts.map((p) => {
    const loose = p.loose.length ? `<div class="gp-loose"><h3>${bi('Not tied to one chapter', 'לא לפרק מסוים')} <span class="ms-n">${ctx.statsHtml(p.loose)}</span></h3>${ctx.list(byClass(ctx, courseOrder(ctx, p.loose)).flatMap((x) => x.rows), { cls: 'ms-list-c' })}</div>` : '';
    const numbered = p.chapters.filter((c) => c.n !== null);
    const named = p.chapters.filter((c) => c.n === null && c.rows.length);
    const front = named.length ? `<ul class="gp-front">${named.map((c) => `<li><a href="${esc(chapterHref(ctx, p, c))}">${chapterHtml(ctx, c.sid)} ${LANGS.map((l) => { const k = c.rows.filter((r) => r.l === l).length; return k ? `<span class="gp-m" data-l="${l}">${num(k)}</span>` : ''; }).join('')}</a></li>`).join('')}</ul>` : '';
    return `<section class="gp-tpart" id="${esc(p.slug)}"><h2>${partName(ctx, p)} <span class="ms-n">${ctx.statsHtml(p.rows)}</span></h2><p class="gp-cover">${coverLine(ctx, p)}</p><ol class="gp-grid" data-sec-index data-grid>${numbered.map((c) => cell(ctx, p, c)).join('')}</ol>${front}${loose}</section>`;
  });
  const rows = parts.flatMap((p) => p.rows);
  const other = `<p class="gp-links"><a href="/tanya/">${bi('Tanya with every teacher: the tanya collection', 'התניא אצל כל מגידי השיעור: אוסף התניא')} →</a></p>`;
  return `${pageHead(ctx, title, ctx.statsHtml(rows))}${legend(ctx)}${blocks.join('')}${other}`;
}

const mod: ModuleDef = {
  name: 'site:tanya',
  pages(route, ctx) {
    if (!route.path.includes(':n')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'תניא', en: 'Tanya' }, data: null }];
    const out = [];
    for (const p of tanyaParts(ctx)) {
      for (const c of p.chapters) {
        if (!c.rows.length) continue;
        out.push({ path: route.path.replace(':book', p.slug).replace(':n', encodeURIComponent(c.key)), vars: { book: p.slug, n: c.key }, title: chPlain(ctx, p, c), crumb: bi(chPlain(ctx, p, c).en, chPlain(ctx, p, c).he), data: { part: p.key, ch: c.sid } });
      }
    }
    return out;
  },
  render(page, _route, ctx) {
    if (!page.data) return indexPage(ctx, ctx.b(page.title));
    const d = page.data as { part: string; ch: string };
    const p = tanyaParts(ctx).find((x) => x.key === d.part) as Part;
    const taught = p.chapters.filter((c) => c.rows.length);
    const i = taught.findIndex((c) => c.sid === d.ch);
    const c = taught[i] as Ch;
    const nav = (x: Ch | undefined) => (x ? { href: chapterHref(ctx, p, x), label: chTitle(ctx, x) } : null);
    const outside = p.slug !== 'kuntres-acharon' ? `<a href="${esc(`/tanya/${p.slug}/${encodeURIComponent(c.key)}/`)}">${bi('This chapter with other teachers', 'הפרק אצל מגידי שיעור אחרים')} →</a>` : '';
    const links = `<p class="gp-links"><a href="${esc(`${ctx.base}/tanya/#${p.slug}`)}">${bi('All chapters', 'כל הפרקים')}</a>${outside ? `${SEP}${outside}` : ''}</p>`;
    return `${pageHead(ctx, `${partName(ctx, p)} <span class="gp-h-ch">${chTitle(ctx, c)}</span>`, ctx.statsHtml(c.rows))}${links}${columnsHtml(ctx, c.rows, { gaps: true })}${prevNext(ctx, nav(taught[i - 1]), nav(taught[i + 1]))}`;
  },
};
export default mod;
