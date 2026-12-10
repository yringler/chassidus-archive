/**
 * Pirkei Avos (`/pirkei-avos/`, moadim.md: six chapters, shown in the summer weeks): the six
 * chapters as round cells (the page's index), each chapter of 10+ recordings on its own page
 * (`/pirkei-avos/<n>/`: who teaches it, then its recordings by teacher in one closed group),
 * smaller chapters and rows whose section is not one of the six (single-row sections 7–21 in the
 * data, "Other") as closed groups on the page, by teacher inside.
 * params: { work?: "work:pirkei_avos" }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { hebNum, num } from '../../../framework/shared/format';
import { numericTail, rowsUnder, siblings, str, type Params, type Sec } from '../../../framework/modules/util';
import { t2 } from './lib';
import { secsHtml, teacherBlock, yearX } from './groups';

const MIN = 10;

interface Ch { n: number | null; title: { en: string; he: string }; head: string; rows: RecordingDetail[]; path: string | null }
interface AvosData { root: string; chapters: Ch[]; rows: RecordingDetail[]; ch: Ch | null }

function chapters(ctx: SiteCtx, work: string, base: string): { chapters: Ch[]; rows: RecordingDetail[] } {
  const w = ctx.subject(work);
  if (!w) throw new Error(`site:avos: ${work} is not in subjects.json`);
  const rows = rowsUnder(ctx, ctx.rows, work);
  const kids = (ctx.model.children.get(w.i) ?? []).filter((k) => {
    const n = numericTail(k.sid);
    return n !== null && n >= 1 && n <= 6;
  }).sort((a, b) => (numericTail(a.sid) ?? 0) - (numericTail(b.sid) ?? 0));
  const used = new Set<string>();
  const out: Ch[] = [];
  for (const k of kids) {
    const n = numericTail(k.sid) as number;
    const rs = rowsUnder(ctx, rows, k.sid).filter((r) => !used.has(r.id));
    rs.forEach((r) => used.add(r.id));
    out.push({ n, title: { en: k.label_en ?? `Chapter ${n}`, he: k.label_he ?? `פרק ${hebNum(n)}` }, head: ctx.subjectHtml(k.sid), rows: rs, path: rs.length >= MIN ? `${base}${n}/` : null });
  }
  const rest = rows.filter((r) => !used.has(r.id));
  if (rest.length) out.push({ n: null, title: { en: 'Other', he: 'אחר' }, head: ctx.t('other'), rows: rest, path: null });
  return { chapters: out, rows };
}

const avos: ModuleDef = {
  name: 'site:avos',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const work = str(p, 'work') ?? 'work:pirkei_avos';
    const { chapters: chs, rows } = chapters(ctx, work, route.path);
    const w = ctx.subject(work);
    const title = route.title ?? { he: w?.label_he ?? 'פרקי אבות', en: w?.label_en ?? 'Pirkei Avos' };
    const home = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
    const out: PageSpec[] = [{ path: route.path, vars: {}, title, data: { root: route.path, chapters: chs, rows, ch: null } satisfies AvosData }];
    for (const c of chs) {
      if (!c.path) continue;
      out.push({ path: c.path, vars: {}, title: { en: `${title.en} · ${c.title.en}`, he: `${title.he} · ${c.title.he}` }, crumb: c.head, trail: [home, { href: ctx.base + route.path, label: ctx.b(title) }], data: { root: route.path, chapters: chs, rows: c.rows, ch: c } satisfies AvosData });
    }
    return out;
  },
  render(page, _route, ctx) {
    const { root, chapters: chs, rows, ch } = page.data as AvosData;
    const cells = chs.filter((c) => c.n !== null).map((c) => {
      const href = c.path ? ctx.base + c.path : `${ctx.base}${root}#ch-${c.n}`;
      const cur = ch === c ? ' aria-current="page"' : '';
      return `<li><a href="${esc(href)}"${cur}><span class="mo-ch-n"><span class="ui-en">${c.n}</span><span class="ui-he" lang="he" dir="rtl">${hebNum(c.n as number)}</span></span><span class="ms-n">${num(c.rows.length)}</span></a></li>`;
    }).join('');
    const strip = `<nav data-sec-index aria-label="Chapters" data-he-label="פרקים"><ol class="mo-chapters">${cells}</ol></nav>`;
    if (ch) {
      const head = `<header class="ms-pagehead"><h1>${ch.head}</h1><p class="ms-sub">${ctx.statsHtml(rows, true)}</p></header>`;
      const own = chs.filter((c) => c.path);
      const i = own.indexOf(ch);
      const link = (c: Ch | undefined) => (c?.path ? { href: ctx.base + c.path, label: c.head } : null);
      const sib = siblings(ctx, { label: 'Chapters', prev: link(own[i - 1]), next: link(own[i + 1]), at: [i + 1, own.length] });
      return `<div class="mo-avos" data-ms-local>${head}${strip}<div class="mo-band" data-ms-queue data-ms-filterable>${teacherBlock(ctx, rows, { x: yearX })}</div>${sib}</div>`;
    }
    const head = `<header class="ms-pagehead"><h1>${ctx.b(page.title)}</h1><p class="ms-sub">${t2('Read on the Shabbos afternoons of the summer, a chapter a week, from after Pesach to Rosh Hashana.', 'נאמרים בשבתות הקיץ, פרק בכל שבת, מאחרי פסח ועד ראש השנה.')}</p><p class="ms-sub">${ctx.statsHtml(rows, true)}</p></header>`;
    const secs: Sec[] = chs.map((c) => {
      const base = { id: c.n !== null ? `ch-${c.n}` : 'ch-other', label: c.head, count: c.rows.length, hours: ctx.stats(c.rows).h, level: 2 as const };
      return c.path ? { ...base, href: ctx.base + c.path } : { ...base, body: teacherBlock(ctx, c.rows, { x: yearX, level: 3, title: t2('By teacher', 'לפי מגיד שיעור'), prefix: `${base.id}-t-` }) };
    });
    return `<div class="mo-avos" data-ms-local>${head}${strip}<div class="mo-band" data-ms-queue data-ms-filterable>${secsHtml(ctx, secs, { index: false })}</div></div>`;
  },
};
export default avos;
