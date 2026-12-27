/**
 * His sefarim (the maamarim shiur and the other sefarim he taught through), Tanya and Tehillim aside.
 *
 *   /sefarim/            the board: each work (`work`) of the program's rows, most classes first; a work that prints
 *                        the same maamarim as another (`Subject.also_in`) or is a part of one sits under it; then
 *                        `extra` entries (Tanya, the maamarim, the avoda path)
 *   /sefarim/:key/       one sefer. Where most of its rows are in a pass (`pass`: a course through the sefer in one
 *                        year, owner decision 2), by pass year. Else by its sections (the child of the work each row's
 *                        `section` lies under, `Subject.parent`), rows on no section by year. A sefer of more than 200
 *                        rows lists its sections as links to their own pages and only the rows on no section itself.
 *   /sefarim/:key/:n/    one section of such a sefer: by its own child sections where most rows have one, else by year.
 *   /tefila/             (params.path) a path of works, each linking to its sefer page with that page's count.
 *
 * params (board): program: key; skip?: [sid…] (trailing * = prefix); extra?: [{href, label, sub?}]; intro?
 *        (/sefarim/:key/): own?: {<work>: {href, label}} the sefer's own mini-site
 *        (/tefila/): path: [work sid…]; intro?; more?: [{href, label}]
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, pageHead, type Crumb, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { secId } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { coursesOnHtml, ordCmp, ordPath } from './lib';
import { routeRowsAt } from './rows';
import { byYear } from './section';
import { chron, doorRows, gbody, gpages, grp, home, intro, linkLine, nOf, params, passOrder, programs, topUnder, yearSpan, type GPage, type Group, type Params, type R } from './rcs';

const SPLIT_AT = 200;

function boardRoute(ctx: SiteCtx) {
  const r = ctx.routes.find((x) => x.module === 'site:sefarim' && x.path === '/sefarim/');
  if (!r) throw new Error('reb-chaim-shalom: no /sefarim/ route');
  return r;
}

function matches(sid: string, pats: string[]): boolean {
  return pats.some((x) => (x.endsWith('*') ? sid.startsWith(x.slice(0, -1)) : sid === x));
}

/** work sid → its rows (each row under every work it carries), after `skip`. */
function works(ctx: SiteCtx): Map<string, R[]> {
  return ctx.cache('rcs:works', () => {
    const p = params(boardRoute(ctx));
    const skip = (p['skip'] ?? []) as string[];
    const m = new Map<string, R[]>();
    for (const r of doorRows(ctx, String(p['program'] ?? 'sefarim'))) for (const w of r.work) {
      if (matches(w, skip)) continue;
      m.set(w, [...(m.get(w) ?? []), r]);
    }
    return m;
  });
}

interface Sefer { work: string; rows: R[]; mode: 'pass' | 'sections' | 'split'; tops: [string, R[]][]; loose: R[] }

export function sefer(ctx: SiteCtx, work: string): Sefer | null {
  return ctx.cache(`rcs:sefer:${work}`, () => {
    const rows = works(ctx).get(work);
    if (!rows) return null;
    if (rows.filter((r) => r.pass).length >= rows.length / 2) return { work, rows: passOrder(rows), mode: 'pass', tops: [], loose: [] };
    const by = new Map<string, R[]>();
    const loose: R[] = [];
    for (const r of rows) {
      const tops = [...new Set(r.section.map((s) => topUnder(ctx, s, work)).filter((x): x is string => x !== null))]
        .sort((a, b) => ordCmp(ordPath(ctx, a), ordPath(ctx, b)));
      if (tops[0]) by.set(tops[0], [...(by.get(tops[0]) ?? []), r]);
      else loose.push(r);
    }
    const tops = [...by].sort((a, b) => ordCmp(ordPath(ctx, a[0]), ordPath(ctx, b[0]))).map(([k, rs]) => [k, chron(rs)] as [string, R[]]);
    return { work, rows, mode: rows.length > SPLIT_AT ? 'split' : 'sections', tops, loose: chron(loose) };
  });
}

export function seferHref(ctx: SiteCtx, work: string): string | null {
  return works(ctx).has(work) ? ctx.href('site:sefarim', () => true, { key: ctx.sectionKey(work) }) : null;
}

function trail(ctx: SiteCtx, work?: string): Crumb[] {
  const t: Crumb[] = [home(ctx), { href: `${ctx.base}/sefarim/`, label: ctx.b({ en: 'Sefarim', he: 'ספרים' }) }];
  if (work) t.push({ href: seferHref(ctx, work) as string, label: ctx.subjectHtml(work) });
  return t;
}

/** Groups of rows by a parent's child sections (`topUnder`), else by year when most rows have none. */
function bySection(ctx: SiteCtx, parent: string, rows: R[]): Group[] {
  const by = new Map<string, R[]>();
  const rest: R[] = [];
  for (const r of rows) {
    const k = r.section.map((s) => (s === parent ? null : topUnder(ctx, s, parent))).find((x): x is string => !!x);
    if (k) by.set(k, [...(by.get(k) ?? []), r]);
    else rest.push(r);
  }
  if (rest.length > rows.length / 2) return byYear(ctx, rows);
  const gs = [...by].sort((a, b) => ordCmp(ordPath(ctx, a[0]), ordPath(ctx, b[0]))).map(([k, rs]) => grp(secId('s-', ctx.sectionKey(k)), ctx.subjectHtml(k), chron(rs)));
  if (rest.length) gs.push(grp('s-other', ctx.b({ en: 'Other classes', he: 'שיעורים נוספים' }), chron(rest)));
  return gs;
}

/** Loose rows (on no section) as one group with year subheadings. */
function looseGroup(ctx: SiteCtx, rows: R[], label: Bilingual): Group {
  return { id: 's-none', label: ctx.b(label), subs: byYear(ctx, rows).map((g) => ({ label: g.label, rows: g.subs[0]?.rows ?? [] })) };
}

const sefarim: ModuleDef = {
  name: 'site:sefarim',
  pages(route, ctx) {
    if (route.path.includes(':n')) {
      const out: PageSpec[] = [];
      for (const w of works(ctx).keys()) {
        const s = sefer(ctx, w);
        if (!s || s.mode !== 'split') continue;
        const key = ctx.sectionKey(w);
        for (const [t, rs] of s.tops) {
          const n = ctx.sectionKey(t);
          const ws = ctx.subject(w);
          const ts = ctx.subject(t);
          const title = { en: `${ws?.label_en ?? ws?.label_he ?? key} · ${ts?.label_en ?? ts?.label_he ?? n}`, he: `${ws?.label_he ?? key} · ${ts?.label_he ?? ts?.label_en ?? n}` };
          out.push(...gpages(ctx, route.path.replace(':key', key).replace(':n', n), { key, n }, title, bySection(ctx, t, rs), { work: w, sec: t }, { trail: trail(ctx, w), crumb: ctx.subjectHtml(t) }));
        }
      }
      return out;
    }
    if (route.path.includes(':key')) {
      const out: PageSpec[] = [];
      for (const w of works(ctx).keys()) {
        const s = sefer(ctx, w) as Sefer;
        const key = ctx.sectionKey(w);
        const ws = ctx.subject(w);
        const title = { en: ws?.label_en ?? ws?.label_he ?? key, he: ws?.label_he ?? ws?.label_en ?? key };
        let groups: Group[];
        if (s.mode === 'pass') groups = byYear(ctx, s.rows).map((g) => ({ ...g, subs: g.subs.map((x) => ({ ...x, rows: passOrder(x.rows) })) }));
        else if (s.mode === 'sections') {
          groups = s.tops.map(([t, rs]) => grp(secId('s-', ctx.sectionKey(t)), ctx.subjectHtml(t), rs));
          if (s.loose.length) groups.push(s.tops.length ? looseGroup(ctx, s.loose, { en: 'On no section of the sefer', he: 'בלי סימן בספר' }) : grp('s-none', '', s.loose));
          if (!s.tops.length) groups = byYear(ctx, s.loose);
        } else groups = s.loose.length ? byYear(ctx, s.loose) : [];
        out.push(...gpages(ctx, route.path.replace(':key', key), { key }, title, groups, { work: w }, { trail: trail(ctx) }));
      }
      return out;
    }
    return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Sefarim', he: 'ספרים' } }];
  },
  render(page, route, ctx) {
    const p = params(route);
    if (route.path.includes(':n')) {
      const d = page.data as GPage & { work: string; sec: string };
      const s = sefer(ctx, d.work) as Sefer;
      const i = s.tops.findIndex(([t]) => t === d.sec);
      const lk = (x: [string, R[]] | undefined) => (x ? { href: ctx.href('site:sefarim', () => true, { key: ctx.sectionKey(d.work), n: ctx.sectionKey(x[0]) }) as string, label: ctx.subjectHtml(x[0]) } : null);
      const nav = `<nav class="ms-prevnext">${[lk(s.tops[i - 1]), lk(s.tops[i + 1])].map((x, j) => (x ? `<a class="${j ? 'ms-next' : 'ms-prev'}" href="${esc(x.href)}">${x.label}</a>` : '<span aria-hidden="true"></span>')).join('')}</nav>`;
      return `${pageHead(ctx, `${ctx.subjectHtml(d.sec)} <span class="rcs-sep">·</span> <span class="rcs-of">${ctx.subjectHtml(d.work)}</span>`, `${ctx.statsHtml(d.all)} ${yearSpan(ctx, d.all)}`)}${linkLine(ctx, [{ href: seferHref(ctx, d.work), label: ctx.b({ en: 'The whole sefer', he: 'כל הספר' }) }])}${gbody(ctx, d)}${nav}`;
    }
    if (route.path.includes(':key')) {
      const d = page.data as GPage & { work: string };
      const s = sefer(ctx, d.work) as Sefer;
      const how = s.mode === 'pass'
        ? { en: 'By the year of each pass through the sefer (a course: start to end in one year), each in the order he taught it.', he: 'לפי שנת כל מחזור על הספר (קורס: מתחילתו ועד סופו בשנה אחת), כל מחזור לפי סדר הלימוד.' }
        : s.mode === 'split'
          ? { en: 'Its sections, each on its own page; below them the classes on no section, by year.', he: 'סימני הספר, כל אחד בעמוד משלו; למטה השיעורים שאינם על סימן, לפי שנה.' }
          : { en: 'By the sections of the sefer; the classes on no section by year.', he: 'לפי סימני הספר; השיעורים שאינם על סימן לפי שנה.' };
      let toc = '';
      if (s.mode === 'split' && d.paging.page === 1) {
        const items = s.tops.map(([t, rs]) => {
          const h = ctx.href('site:sefarim', () => true, { key: ctx.sectionKey(d.work), n: ctx.sectionKey(t) });
          return `<li><a href="${esc(h ?? '#')}">${ctx.subjectHtml(t)}</a> ${nOf(ctx, rs)} ${yearSpan(ctx, rs)}</li>`;
        }).join('');
        const loose = s.loose.length ? `<h2 class="rcs-h2">${ctx.b({ en: 'On no section of the sefer', he: 'בלי סימן בספר' })} <span class="ms-n" data-n="${s.loose.length}">${ctx.statsHtml(s.loose)}</span></h2>` : '';
        toc = `<h2 class="rcs-h2">${ctx.b({ en: 'Sections', he: 'סימנים' })} <span class="ms-n">${num(s.tops.length)}</span></h2><ol class="rcs-toc">${items}</ol>${loose}`;
      }
      const also = ctx.subject(d.work)?.also_in?.sid;
      const own = (p['own'] as Record<string, { href: string; label: Bilingual }> | undefined)?.[d.work];
      const links = linkLine(ctx, [
        { href: `${ctx.base}/sefarim/`, label: ctx.b({ en: 'All sefarim', he: 'כל הספרים' }) },
        ...(also ? [{ href: seferHref(ctx, also), label: ctx.subjectHtml(also) }] : []),
        ...(own ? [{ href: own.href, label: ctx.b(own.label) }] : []),
      ]);
      const courses = d.paging.page === 1 ? coursesOnHtml(ctx, d.work).replace('As a course, in order', 'Older courses, in order').replace('כקורס, לפי הסדר', 'קורסים קודמים, לפי הסדר') : '';
      return `${pageHead(ctx, ctx.subjectHtml(d.work), `${ctx.statsHtml(s.rows)} ${yearSpan(ctx, s.rows)}`)}${links}<p class="rcs-note">${ctx.b(how)}</p>${toc}${gbody(ctx, d)}${courses}`;
    }
    if (Array.isArray(p['path'])) {
      // The avoda path: works in a hand-made order (site.json), each its sefer page's count.
      const items = (p['path'] as string[]).map((w, i) => {
        const s = sefer(ctx, w);
        const h = seferHref(ctx, w);
        if (!s || !h) return '';
        return `<li><a class="rcs-step" href="${esc(h)}"><span class="rcs-step-n" aria-hidden="true">${i + 1}</span><span class="rcs-step-t">${ctx.subjectHtml(w)}</span>${nOf(ctx, s.rows)} ${yearSpan(ctx, s.rows)}</a></li>`;
      }).join('');
      const more = ((p['more'] ?? []) as { href: string; label: Bilingual }[]).map((m) => ({ href: ctx.base + m.href, label: ctx.b(m.label) }));
      const all = (p['path'] as string[]).flatMap((w) => sefer(ctx, w)?.rows ?? []);
      return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml([...new Set(all)]))}${intro(ctx, p)}<ol class="rcs-steps">${items}</ol>${linkLine(ctx, more)}`;
    }
    // The board.
    const m = works(ctx);
    const keys = [...m.keys()].sort((a, b) => (m.get(b)?.length ?? 0) - (m.get(a)?.length ?? 0) || a.localeCompare(b));
    const parentOf = (k: string): string | null => {
      const n = ctx.subject(k)?.also_in?.sid;
      if (n && m.has(n)) return n;
      const cut = k.lastIndexOf('/');
      return cut > 0 && m.has(k.slice(0, cut)) ? k.slice(0, cut) : null;
    };
    const entry = (href: string | null, label: string, rows: R[] | null, sub = '') => {
      const inner = `<span class="ry-board-t">${label}</span>${rows ? `<span class="ry-board-n">${ctx.statsHtml(rows)} ${yearSpan(ctx, rows)}</span>` : ''}`;
      return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}${sub}</li>`;
    };
    const items = keys.filter((k) => parentOf(k) === null).map((k) => {
      const kids = keys.filter((x) => x !== k && parentOf(x) === k);
      const sub = kids.length ? `<ul class="ry-board-sub">${kids.map((x) => entry(seferHref(ctx, x), ctx.subjectHtml(x), m.get(x) ?? [])).join('')}</ul>` : '';
      return entry(seferHref(ctx, k), ctx.subjectHtml(k), m.get(k) ?? [], sub);
    }).join('');
    const extra = ((p['extra'] ?? []) as { href: string; label: Bilingual; sub?: Bilingual }[]).map((x) => {
      const rows = routeRowsAt(ctx, x.href);
      return entry(ctx.base + x.href, `${ctx.b(x.label)}${x.sub ? ` <span class="ry-board-sub-t">${ctx.b(x.sub)}</span>` : ''}`, rows);
    }).join('');
    const prog = programs(ctx).find((x) => x.key === String(p['program'] ?? 'sefarim'));
    const all = doorRows(ctx, String(p['program'] ?? 'sefarim'));
    const note = `<p class="rcs-note">${ctx.b({ en: `A class on two sefarim (Sefer HaMaamarim and its Melukat) is counted under each. ${prog ? 'The total above is the program\'s classes.' : ''}`, he: 'שיעור על שני ספרים (ספר המאמרים והמלוקט) נמנה בכל אחד מהם.' })}</p>`;
    return `${pageHead(ctx, ctx.b(page.title), ctx.statsHtml(all))}${intro(ctx, p)}<ol class="ry-board">${items}</ol>${note}${extra ? `<h2 class="rcs-h2">${ctx.b({ en: 'More', he: 'עוד' })}</h2><ul class="ry-board ry-board-more">${extra}</ul>` : ''}`;
  },
};
export default sefarim;

export type { Params };
