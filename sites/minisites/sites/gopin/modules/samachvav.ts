/**
 * Hemshech Samach-Vav as a depth gauge.
 *   `/samach-vav/`           the hemshech's maamarim in the data's order (`hemshechim.json`), a row of
 *                            cells per course (lib.ts `runs`: a course, a chasidut.net series, or a
 *                            track's other classes): filled where he taught the maamar (parts, hours,
 *                            the years its rows state); then the maamarim as a list, and the rows no
 *                            maamar holds.
 *   `/samach-vav/:maamar/`   one maamar: the Yiddish and the Hebrew classes side by side, a subheading
 *                            per course in a column, with links to the maamar across teachers on the
 *                            hemshechim site.
 * A row's maamar is `RecordingDetail.hemshech.maamar` (the data places it; nothing is read from titles). A row the data
 * gives no `hemshech` (the @chassidus channel's) but a maamar's `section` is at the maamar every other row of the archive
 * on that section names (`sectionMaamar`).
 * params: hemshech: "samach-vav"
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_FILES, type Hemshech, type RecordingDetail } from '@tlt/data/types';
import { bi, esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { columnsHtml, hoursOf, LANGS, langChip, langOf, langsLine, noLangChip, params, runLabel, runs, runsHtml, SEP, yearsSpan, type Lang } from './lib';
import { legend } from './tanya';

interface Placed { h: Hemshech; by: RecordingDetail[][]; other: RecordingDetail[]; rows: RecordingDetail[] }

/** Section sid → maamar key, from the rows that carry both; a section whose rows name two maamarim gives none. */
export function sectionMaamar(rows: RecordingDetail[], key: string): Map<string, string> {
  const m = new Map<string, string | null>();
  for (const r of rows) {
    const k = r.hemshech?.hemshech === key ? r.hemshech.maamar : null;
    if (k && r.section.length === 1) for (const s of r.section) m.set(s, m.has(s) && m.get(s) !== k ? null : k);
  }
  return new Map([...m].filter((x): x is [string, string] => x[1] !== null));
}

export function placed(ctx: SiteCtx, key: string): Placed | null {
  return ctx.cache(`gp:hm:${key}`, () => {
    const p = join(ctx.model.dir, DATA_FILES.hemshechim);
    const all = existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as Hemshech[]) : [];
    const h = all.find((x) => x.key === key);
    if (!h) return null;
    const rows = ctx.rows.filter((r) => r.work.includes(h.work));
    const at = new Map(h.maamarim.map((m, i) => [m.key, i]));
    const by: RecordingDetail[][] = h.maamarim.map(() => []);
    const other: RecordingDetail[] = [];
    const bySection = sectionMaamar(ctx.model.rows.filter((r) => r.work.includes(h.work)), key);
    for (const r of rows) {
      const k = r.hemshech?.hemshech === key && r.hemshech.maamar ? r.hemshech.maamar : r.section.map((s) => bySection.get(s)).find((x) => x);
      const i = k ? at.get(k) : undefined;
      if (i === undefined) other.push(r);
      else (by[i] as RecordingDetail[]).push(r);
    }
    return { h, by, other, rows };
  });
}

interface GaugeRun { label: string; l: Lang | null; rows: RecordingDetail[] }

/** The gauge's rows: each course and chasidut.net series (lib.ts `runs`), then each track's classes in neither; Yiddish first. */
export function gaugeRuns(ctx: SiteCtx, rows: RecordingDetail[]): GaugeRun[] {
  const out: GaugeRun[] = [];
  // Mayonei Yisroel's series are a folder a maamar: together they are one row, not a row of one cell each.
  const drive = new Map<string | null, RecordingDetail[]>();
  for (const run of runs(ctx, rows)) {
    if (run.series?.src === 'mayonei') {
      for (const r of run.rows) drive.set(langOf(r), [...(drive.get(langOf(r)) ?? []), r]);
      continue;
    }
    if (run.course || run.series) {
      const l = run.course ? run.course.lang : run.series?.lang === 'yi' || run.series?.lang === 'he' ? run.series.lang : null;
      out.push({ label: runLabel(ctx, run), l, rows: run.rows });
      continue;
    }
    for (const l of [...LANGS, null]) {
      const rs = run.rows.filter((r) => langOf(r) === l);
      if (rs.length) out.push({ label: bi('Other classes', 'שיעורים נוספים'), l, rows: rs });
    }
  }
  for (const [l, rs] of drive) out.push({ label: ctx.t('srcMayonei'), l: l as Lang | null, rows: rs });
  const lr = (g: GaugeRun) => (g.l === null ? 2 : LANGS.indexOf(g.l));
  return out.map((g, i) => ({ g, i })).sort((a, b) => lr(a.g) - lr(b.g) || a.i - b.i).map((x) => x.g);
}

function mHref(ctx: SiteCtx, route: string, k: string): string {
  return `${ctx.base}${route}${encodeURIComponent(k)}/`;
}

const mod: ModuleDef = {
  name: 'site:samachvav',
  pages(route, ctx) {
    const key = String(params(route)['hemshech'] ?? 'samach-vav');
    const pl = placed(ctx, key);
    if (!route.path.includes(':maamar')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'המשך תרס"ו', en: 'Hemshech Samach-Vav' }, data: null }];
    if (!pl) return [];
    return pl.h.maamarim.flatMap((m, i) => ((pl.by[i] ?? []).length
      ? [{ path: route.path.replace(':maamar', encodeURIComponent(m.key)), vars: { maamar: m.key }, title: { he: m.he, en: m.en }, data: i }]
      : []));
  },
  render(page, route, ctx) {
    const key = String(params(route)['hemshech'] ?? 'samach-vav');
    const pl = placed(ctx, key);
    const base = route.path.includes(':maamar') ? route.path.slice(0, route.path.indexOf(':maamar')) : route.path;
    if (!pl) return pageHead(ctx, ctx.b(page.title));
    const n = pl.h.maamarim.length;
    if (page.data === null) {
      // The gauge: one row of cells per run (course, chasidut.net series, or a track's other classes),
      // maamar 1 … n (replan 2026-12, decision 3: per course, so a maamar taught twice in one language shows twice).
      const gr = gaugeRuns(ctx, pl.rows);
      const rowsFor = (g: GaugeRun) => pl.h.maamarim.map((m, i) => {
        const at = new Set((pl.by[i] ?? []).map((r) => r.id));
        const rs = g.rows.filter((r) => at.has(r.id));
        const lab = `${i + 1}. <span lang="he" dir="rtl">${esc(m.he)}</span>`;
        if (!rs.length) return `<li class="gp-g gp-g-empty"><span class="gp-vh">${lab}</span></li>`;
        const ys = yearsSpan(rs);
        return `<li class="gp-g" data-l="${g.l ?? ''}" style="--h:${Math.min(1, hoursOf(rs) / 20).toFixed(2)}"><a href="${esc(mHref(ctx, base, m.key))}" title="${esc(`${i + 1}. ${m.he}: ${rs.length}`)}"><span class="gp-g-n">${num(rs.length)}</span><span class="gp-vh">${lab}, ${num(hoursOf(rs))} ${ctx.t('hours')}${ys ? `, ${ys}` : ''}</span></a></li>`;
      }).join('');
      const gauge = gr.map((g) => {
        const taught = pl.h.maamarim.filter((_m, i) => (pl.by[i] ?? []).some((r) => g.rows.includes(r))).length;
        // Classes placed at no maamar are listed below; a row of empty cells says nothing.
        if (!taught) return '';
        return `<div class="gp-gauge-row" data-l="${g.l ?? ''}"><p class="gp-gauge-h">${g.l ? langChip(ctx, g.l) : noLangChip()} ${g.label}${SEP}${num(taught)} ${bi(`of ${n} maamarim`, `מתוך ${n} מאמרים`)}${SEP}${ctx.statsHtml(g.rows)}</p><ol class="gp-gauge" data-sec-index data-grid style="--n:${n}">${rowsFor(g)}</ol></div>`;
      }).join('');
      const scale = `<p class="gp-gauge-scale" aria-hidden="true"><span>1</span><span>${n}</span></p>`;
      const list = pl.h.maamarim.map((m, i) => {
        const rs = pl.by[i] ?? [];
        if (!rs.length) return '';
        const per = langsLine(ctx, rs);
        return `<li><a href="${esc(mHref(ctx, base, m.key))}"><span class="gp-no">${i + 1}</span> <span lang="he" dir="rtl">${esc(m.he)}</span></a> <span class="ms-n">${per}${SEP}${num(hoursOf(rs))} ${ctx.t('hours')}</span>${m.when ? ` <span class="gp-when">${ctx.b(m.when)}</span>` : ''}</li>`;
      }).join('');
      const other = pl.other.length ? `<section class="gp-loose"><h2>${bi('Classes on the hemshech not yet placed at a maamar', 'שיעורים בהמשך שעוד לא שויכו למאמר')} <span class="ms-n">${num(pl.other.length)}</span></h2>${runsHtml(ctx, pl.other, { flat: true })}</section>` : '';
      const out = `<p class="gp-links"><a href="/hemshechim/${esc(key)}/">${bi('The hemshech with every teacher: the hemshechim collection', 'ההמשך אצל כל מגידי השיעור: אוסף ההמשכים')} →</a></p>`;
      const sub = `${ctx.b(pl.h.years)}${SEP}${ctx.statsHtml(pl.rows)}`;
      return `${pageHead(ctx, ctx.b(page.title), sub)}<p class="gp-intro">${bi(`The ${n} maamarim of the hemshech in order, as the data places them (a draft order, for owner review). One row per course he gave: a filled cell is a maamar he taught in it; its number is the parts. The chasidut.net classes are one row: the data does not yet divide them into his two Yiddish passes (5773–5778 and from 5779), so a cell names the years its classes state.`, `${n} מאמרי ההמשך לפי הסדר, כפי שהם מסודרים בנתונים (סדר טיוטה, לבדיקת הבעלים). שורה לכל קורס שנתן: משבצת מלאה היא מאמר שלימד בו; המספר בה הוא מספר החלקים. השיעורים מאתר chasidut.net הם שורה אחת: הנתונים עוד לא מחלקים אותם לשני המחזורים שלו באידיש (תשע"ג–תשע"ח ומתשע"ט), ולכן כל משבצת מציינת את השנים שבשיעוריה.`)}</p>${legend(ctx, ['maamar', 'מאמר'])}<div class="gp-gauges">${gauge}${scale}</div><h2>${bi('The maamarim he taught', 'המאמרים שלימד')}</h2><ol class="gp-mlist">${list}</ol>${other}${out}`;
    }
    const i = page.data as number;
    const m = pl.h.maamarim[i];
    if (!m) return '';
    const rs = pl.by[i] ?? [];
    const taught = pl.h.maamarim.map((x, j) => ({ x, j })).filter(({ j }) => (pl.by[j] ?? []).length);
    const at = taught.findIndex(({ j }) => j === i);
    const nav = (t: { x: { key: string; he: string }; j: number } | undefined) => (t ? { href: mHref(ctx, base, t.x.key), label: `${t.j + 1}. <span lang="he" dir="rtl">${esc(t.x.he)}</span>` } : null);
    const no = bi(`Maamar ${i + 1} of ${n}`, `מאמר ${i + 1} מתוך ${n}`);
    const sub = `${no}${m.when ? `${SEP}${ctx.b(m.when)}` : ''}${SEP}${ctx.statsHtml(rs)}`;
    const links = `<p class="gp-links"><a href="${esc(`${ctx.base}${base}`)}">${ctx.b(pl.h.name)}</a>${SEP}<a href="${esc(`/hemshechim/${key}/m/${encodeURIComponent(m.key)}/`)}">${bi('This maamar with every teacher', 'המאמר אצל כל מגידי השיעור')} →</a></p>`;
    return `${pageHead(ctx, `<span lang="he" dir="rtl">${esc(m.he)}</span>`, sub)}${links}${columnsHtml(ctx, rs, { gaps: true })}${prevNext(ctx, nav(taught[at - 1]), nav(taught[at + 1]))}`;
  },
};
export default mod;
