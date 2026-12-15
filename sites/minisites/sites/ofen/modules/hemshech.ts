/**
 * The hemshechim he taught, against the whole hemshech (`hemshechim.json`, draft order for owner
 * review): which maamarim he taught and which he did not.
 * `/hemshechim/`: both hemshechim, each as a coverage strip and "N of M maamarim".
 * `/hemshechim/:key/`: the strip, then every maamar of the hemshech in order: a taught one links
 * to its class (`/m/<uid>/`) with parts and hours, the others are greyed and link to the maamar
 * in the `hemshechim` collection when it has recordings there; then his classes, each a block of
 * its parts. Rows are placed by `RecordingDetail.hemshech.maamar` (pipeline; never a title).
 * params: none.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Hemshech, type RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { hebYear } from '../../../framework/modules/course/index';
import { sections } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { classes, classHref, groupSec, inClassOrder, maamarGroups, oneTeacher, SEP } from './lib';

function order(ctx: SiteCtx): Hemshech[] {
  return ctx.cache('of:hemshechim', () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]) : [];
  });
}

interface Taught { rows: RecordingDetail[]; uid: number | null }

/** His rows on each maamar of the hemshech (by key), in class order. */
function taught(ctx: SiteCtx, h: Hemshech): Map<string, Taught> {
  return ctx.cache(`of:taught:${h.key}`, () => {
    const m = new Map<string, Taught>();
    for (const r of ctx.rows) {
      if (r.hemshech?.hemshech !== h.key || !r.hemshech.maamar) continue;
      const t = m.get(r.hemshech.maamar) ?? { rows: [], uid: null };
      t.rows.push(r);
      m.set(r.hemshech.maamar, t);
    }
    for (const t of m.values()) {
      const us = new Set(t.rows.map((r) => classes(ctx).of.get(r.id)));
      const u = us.size === 1 ? [...us][0] : undefined;
      t.uid = u ?? null;
      t.rows = inClassOrder(t.rows, t.uid);
    }
    return m;
  });
}

/** Maamarim of the hemshech that have recordings in the whole archive (their page in the `hemshechim` collection). */
function inArchive(ctx: SiteCtx, h: Hemshech): Set<string> {
  return ctx.cache(`of:inArchive:${h.key}`, () => new Set(ctx.model.rows.filter((r) => r.hemshech?.hemshech === h.key && r.hemshech.maamar).map((r) => r.hemshech?.maamar as string)));
}

function rowsOf(ctx: SiteCtx, h: Hemshech): RecordingDetail[] {
  return ctx.rows.filter((r) => r.hemshech?.hemshech === h.key);
}

/** The strip: one cell per maamar in order, filled where he taught it. */
function strip(ctx: SiteCtx, h: Hemshech, link: boolean): string {
  const t = taught(ctx, h);
  const cells = h.maamarim.map((m, i) => {
    const x = t.get(m.key);
    const label = `${i + 1}. ${m.he}`;
    const href = x && link && x.uid !== null ? classHref(ctx, x.uid) : null;
    const no = `<span class="of-cov-no" aria-hidden="true">${i + 1}</span><span class="of-vh">${esc(label)}</span>`;
    return `<li class="${x ? 'is-taught on' : 'is-not'}" title="${esc(label)}">${href ? `<a href="${esc(href)}">${no}</a>` : no}</li>`;
  });
  return `<ol class="ms-ticks of-cov" aria-label="${esc(h.name.en)}">${cells.join('')}</ol>`;
}

function coverageLine(ctx: SiteCtx, h: Hemshech): string {
  const n = taught(ctx, h).size;
  const m = h.maamarim.length;
  return `<span class="of-cov-n">${bi(`He taught ${num(n)} of its ${num(m)} maamarim`, `לימד ${num(n)} מתוך ${num(m)} המאמרים שבו`)}</span>`;
}

const hemshech: ModuleDef = {
  name: 'site:hemshech',
  pages(route, ctx) {
    if (!route.path.includes(':key')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'המשכים', en: 'Hemshechim' } }];
    return order(ctx).filter((h) => rowsOf(ctx, h).length).map((h) => ({ path: route.path.replace(':key', h.key), vars: { key: h.key }, title: h.name, data: h.key }));
  },
  render(page, route, ctx) {
    if (!route.path.includes(':key')) {
      const hs = order(ctx).filter((h) => rowsOf(ctx, h).length);
      const items = hs.map((h) => {
        const href = ctx.href('site:hemshech', () => true, { key: h.key }) as string;
        const rs = rowsOf(ctx, h);
        return `<li class="of-hcard"><h2><a href="${esc(href)}">${ctx.b(h.name)}</a></h2><p class="of-hcard-y">${ctx.b(h.years)}</p>${strip(ctx, h, false)}<p>${coverageLine(ctx, h)}${SEP}<a href="${esc(href)}">${oneTeacher(ctx, ctx.statsHtml(rs))}</a></p></li>`;
      });
      const intro = bi('Two of the Rebbe Rashab’s long series of maamarim. He taught some of their maamarim, each over several hours; the strip shows which, in the order of the hemshech.', 'שניים מהמשכי המאמרים של הרבי הרש"ב. הוא לימד חלק מהמאמרים שבהם, כל אחד במשך כמה שעות; הפס מראה אילו, לפי סדר ההמשך.');
      return `${pageHead(ctx, ctx.b(page.title))}<p class="of-intro">${intro}</p><ul class="of-hcards">${items.join('')}</ul>`;
    }
    const h = order(ctx).find((x) => x.key === page.data) as Hemshech;
    const t = taught(ctx, h);
    const rs = rowsOf(ctx, h);
    const arch = inArchive(ctx, h);
    const items = h.maamarim.map((m, i) => {
      const x = t.get(m.key);
      const when = [m.year ? `<span lang="he">${esc(hebYear(m.year))}</span>` : '', m.when ? ctx.b(m.when) : ''].filter(Boolean).join(' ');
      const name = `<span class="of-hm-he" lang="he" dir="rtl">${esc(m.he)}</span>`;
      if (x) {
        const href = x.uid !== null ? classHref(ctx, x.uid) : null;
        const st = ctx.stats(x.rows);
        const meta = `${bi(`${num(x.rows.length)} parts`, `${num(x.rows.length)} חלקים`)}${SEP}${num(st.h)} ${ctx.t('hours')}`;
        return `<li class="is-taught" id="c-${esc(m.key)}"><span class="of-hm-no">${num(i + 1)}</span>${href ? `<a href="${esc(href)}">${name}</a>` : `<a href="#m-${x.uid ?? ''}">${name}</a>`}<span class="of-hm-meta"><span class="of-hm-when">${when}</span><span>${meta}</span></span></li>`;
      }
      const other = arch.has(m.key) ? `<a class="of-hm-out" href="/hemshechim/${esc(h.key)}/m/${encodeURIComponent(m.key)}/">${bi('other teachers', 'מגידי שיעור אחרים')} <span aria-hidden="true">→</span></a>` : '';
      return `<li class="is-not"><span class="of-hm-no">${num(i + 1)}</span>${name}<span class="of-hm-meta"><span class="of-hm-when">${when}</span><span>${bi('not taught', 'לא נלמד')}</span>${other}</span></li>`;
    });
    // His classes in his series' order (`series_pos`: the hemshech's maamarim in `Subject.ord`, then class,
    // then part; one series per hemshech, 1004287 and 1010822).
    const groups = maamarGroups(ctx, [...rs].sort((a, b) => (a.series_id ?? '').localeCompare(b.series_id ?? '') || (a.series_pos ?? 1e9) - (b.series_pos ?? 1e9) || a.o - b.o));
    const sub = `${ctx.b(h.years)}${SEP}${oneTeacher(ctx, ctx.statsHtml(rs))}`;
    const note = `<p class="ms-note">${bi('The order of the hemshech is a draft for owner review (hemshechim.json). These are the maamarim he taught, not a complete course.', 'סדר ההמשך הוא טיוטה לבדיקה (hemshechim.json). אלה המאמרים שלימד, לא קורס שלם.')}</p>`;
    // Head each class with its maamar's number and name in the hemshech (hemshechim.json), not the
    // unit title, which repeats the hemshech's name before every ד"ה.
    const classesHtml = sections(ctx, groups.map((g) => {
      const s = groupSec(ctx, g);
      const keys = [...new Set(g.rows.map((r) => r.hemshech?.maamar))];
      const i = keys.length === 1 ? h.maamarim.findIndex((m) => m.key === keys[0]) : -1;
      const m = h.maamarim[i];
      return m ? { ...s, label: bi(`${num(i + 1)}. ${m.en}`, `${num(i + 1)}. ${m.he}`) } : s;
    }), { closed: true });
    return `${pageHead(ctx, ctx.b(h.name), sub)}<div class="of-cov-wrap">${strip(ctx, h, true)}<p>${coverageLine(ctx, h)}</p></div>${note}<h2>${bi('His classes', 'השיעורים שלו')}</h2>${classesHtml}<details class="of-hm-all"><summary><h2>${bi(`All ${h.maamarim.length} maamarim of the hemshech, in order`, `כל ${h.maamarim.length} מאמרי ההמשך, לפי הסדר`)}</h2></summary><ol class="of-hm">${items.join('')}</ol></details>`;
  },
};
export default hemshech;
