/**
 * likkutei-torah's teachers. Without `:speaker`: every teacher on the two sefarim with counts
 * per sefer. With it: one teacher's run through the sefarim in the printed order (Torah Or,
 * then Likkutei Torah, parsha by parsha, maamar by maamar), with the framework's progress bar.
 * path: /teachers/ and /teachers/:speaker/ ; params: { min?: 1 } (200 a page)
 *
 * Pagination (AGENTS.md "Pagination and counts"): a teacher with at most 400 classes is listed
 * in full (one or two pages). A longer run is outlined by sefer: the teacher's page lists Torah
 * Or and Likkutei Torah with their counts, each linking `/teachers/:speaker/<sefer>/`, which
 * holds exactly that teacher's classes on that sefer (a sefer under 10 classes stays inline).
 * Inside a section, classes from two or more of the teacher's series get series subheadings.
 * A teacher with a site of his own in the collection (`ownSite`: a `voices` site whose select names
 * him) gets a link to it under the heading (owner decision 5 of the 2026-12 replan).
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type Crumb, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { bySeries, chunkGroups, LIST_MAX, numParam, group, runSections, secId, sections, seriesTitle, pagePath, pagerHtml, PAGE_SIZE, pageTitle, partLabel, type Chunk, type Paging, type Sec } from '../../../framework/modules/util';
import { GROUP_MIN } from '../../../framework/modules/outline';
import { allSefarim, LOOSE_MAX, ownSite, secName, sectionHref, seferPosition, teacherHref } from './sefer';

interface Data {
  speaker: number;
  /** Every row this page counts (the teacher's, or the teacher's on one sefer). */
  rows: RecordingDetail[];
  chunks: Chunk<string>[];
  paging: Paging;
  /** Index into allSefarim() when this is a teacher's sefer page. */
  sefer?: number;
  /** On an outlined teacher's page: sefarim with pages of their own. */
  entries?: { s: number; count: number; href: string }[];
  /** On an outlined teacher's page: all the teacher's rows. */
  every?: RecordingDetail[];
}

function plain(html: string, lang: 'en' | 'he'): string {
  const drop = lang === 'en' ? /<span class="ui-he"[^>]*>.*?<\/span>/g : /<span class="ui-en"[^>]*>.*?<\/span>/g;
  return html.replace(drop, '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
}

/** More than 12 groups: runs of consecutive groups (about 8 each) under "first – last" headings, the groups nested inside. */
function bucketed(secs: Sec[], pre: string): Sec[] {
  if (secs.length <= 12) return secs;
  const k = Math.ceil(secs.length / 8);
  const size = Math.ceil(secs.length / k);
  const strip = (h: string) => h.replace(/ <span class="ms-cont">.*?<\/span>/, '');
  const out: Sec[] = [];
  for (let i = 0; i < secs.length; i += size) {
    const run = secs.slice(i, i + size);
    const a = run[0] as Sec;
    const b = run[run.length - 1] as Sec;
    const body = run.map((x) => group(x.label, `${x.links ?? ''}${x.body ?? ''}`, { id: x.id, count: x.count, hours: x.hours, level: 3, open: false })).join('');
    out.push({ id: `${pre}${i / size + 1}`, label: run.length > 1 ? `${strip(a.label)} – ${strip(b.label)}` : a.label, count: run.reduce((n, x) => n + x.count, 0), hours: a.hours !== undefined ? run.reduce((n, x) => n + (x.hours ?? 0), 0) : undefined, body });
  }
  return out;
}

/** Site › Teachers (› the teacher, on a teacher's sefer page). */
function trailOf(ctx: SiteCtx, sp: number, sefer: boolean): Crumb[] {
  const out: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }, { href: `${ctx.base}/teachers/`, label: ctx.t('teachers') }];
  if (sefer) out.push({ href: teacherHref(ctx, sp), label: ctx.speakerHtml(sp) });
  return out;
}

const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    const p = route.params ?? {};
    if (!route.path.includes(':speaker')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מגידי שיעור', en: 'Teachers' } }];
    const min = numParam(p, 'min', 1);
    const size = PAGE_SIZE;
    const pos = seferPosition(ctx);
    const by = new Map<number, RecordingDetail[]>();
    for (const r of ctx.rows) if (r.speaker_id !== null && pos.has(r.id)) by.set(r.speaker_id, [...(by.get(r.speaker_id) ?? []), r]);
    const out: PageSpec[] = [];
    for (const [sp, rs] of by) {
      if (rs.length < min) continue;
      const sorted = [...rs].sort((a, b) => {
        const x = pos.get(a.id) as { s: number; sec: number; p: number };
        const y = pos.get(b.id) as { s: number; sec: number; p: number };
        return x.s - y.s || x.sec - y.sec || x.p - y.p || a.o - b.o;
      });
      // Parts: one per section (sefer + section key).
      const groups: { group: string; rows: RecordingDetail[] }[] = [];
      for (const r of sorted) {
        const x = pos.get(r.id) as { s: number; sec: number };
        const g = `${x.s}:${x.sec}`;
        const last = groups[groups.length - 1];
        if (last && last.group === g) last.rows.push(r);
        else groups.push({ group: g, rows: [r] });
      }
      const base = route.path.replace(':speaker', String(sp));
      const t = ctx.speakerHtml(sp);
      const title = { en: plain(t, 'en'), he: plain(t, 'he') };
      const sfs = allSefarim(ctx);
      const make = (gs: typeof groups, at: string, ttl: typeof title, extra: Partial<Data>, rows: RecordingDetail[]) => {
        const pages = chunkGroups(ctx, gs, size);
        const labels = pages.map((ch) => {
          const [s, sec] = (ch[0]?.group ?? '0:0').split(':').map(Number) as [number, number];
          const x = sfs[s]?.sections[sec];
          return x ? secName(x.def) : '';
        });
        pages.forEach((chunks, n) => out.push({ path: pagePath(at, n + 1), vars: { speaker: String(sp) }, title: pageTitle(ttl, n + 1), trail: trailOf(ctx, sp, extra.sefer !== undefined), data: { ...extra, speaker: sp, rows, chunks, paging: { base: at, page: n + 1, pages: pages.length, labels } } satisfies Data }));
      };
      if (sorted.length <= LIST_MAX) {
        make(groups, base, title, {}, sorted);
        continue;
      }
      const entries: NonNullable<Data['entries']> = [];
      const here: typeof groups = [];
      sfs.forEach((sf, i) => {
        const gs = groups.filter((g) => g.group.startsWith(`${i}:`));
        const rows = gs.flatMap((g) => g.rows);
        if (!rows.length) return;
        if (rows.length < GROUP_MIN) { here.push(...gs); return; }
        const at = `${base}${sf.def.key}/`;
        entries.push({ s: i, count: rows.length, href: `${ctx.base}${at}` });
        make(gs, at, { en: `${title.en} · ${sf.def.name.en}`, he: `${title.he} · ${sf.def.name.he}` }, { sefer: i }, rows);
      });
      const n0 = out.length;
      make(here, base, title, { entries, every: sorted }, here.flatMap((g) => g.rows));
      if (out.length === n0) out.push({ path: base, vars: { speaker: String(sp) }, title, trail: trailOf(ctx, sp, false), data: { speaker: sp, rows: [], chunks: [], paging: { base, page: 1, pages: 1 }, entries, every: sorted } satisfies Data });
    }
    return out;
  },
  render(page, route, ctx) {
    const sfs = allSefarim(ctx);
    if (!route.path.includes(':speaker')) {
      const pos = seferPosition(ctx);
      const m = new Map<number, number[]>();
      for (const r of ctx.rows) {
        const x = pos.get(r.id);
        if (r.speaker_id === null || !x) continue;
        const c = m.get(r.speaker_id) ?? sfs.map(() => 0);
        c[x.s] = (c[x.s] ?? 0) + 1;
        m.set(r.speaker_id, c);
      }
      const head = `<tr><th scope="col">${ctx.t('teachers')}</th>${sfs.map((s) => `<th scope="col">${ctx.b(s.def.name)}</th>`).join('')}</tr>`;
      const body = [...m.entries()].sort((a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0)).map(([sp, c]) =>
        `<tr><th scope="row"><a href="${esc(teacherHref(ctx, sp))}">${ctx.speakerHtml(sp)}</a></th>${c.map((n) => `<td>${n ? num(n) : '–'}</td>`).join('')}</tr>`).join('');
      return `${pageHead(ctx, ctx.b(route.title ?? { he: 'מגידי שיעור', en: 'Teachers' }))}<table class="lt-teachers"><thead>${head}</thead><tbody>${body}</tbody></table>`;
    }
    const { speaker, rows, chunks, paging, sefer, entries, every } = page.data as Data;
    const sfHere = sefer !== undefined ? sfs[sefer] : undefined;
    const start = new Map<string, number>();
    rows.forEach((r, i) => start.set(r.id, i + 1));
    const pos = seferPosition(ctx);
    const secs: Sec[] = chunks.map((c): Sec | null => {
      const [s, sec] = c.group.split(':').map(Number) as [number, number];
      const sf = sfs[s];
      const at = sf?.sections[sec];
      if (!sf || !at) return null;
      const all = rows.filter((r) => { const x = pos.get(r.id); return x?.s === s && x.sec === sec; });
      const label = `${secName(at.def)}${sfHere ? '' : ` <span class="lt-sefer-tag">${ctx.b(sf.def.name)}</span>`}${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`;
      const link = `<p class="lt-part-link"><a href="${esc(sectionHref(ctx, sf.def.key, at.def))}"><span class="ui-en">Every teacher on ${secName(at.def)} →</span><span class="ui-he" lang="he" dir="rtl">כל המגידים על ${secName(at.def)} ←</span></a></p>`;
      const opts = { toolbar: false, cls: 'ms-course', x: (r: RecordingDetail) => partLabel(start.get(r.id) ?? 0) };
      const ser = bySeries(c.rows);
      // A long section from three or more of his series (R' Deitsch's Megillas Esther, one chasidut.net
      // series a year): the series are closed groups, so the section opens as a short list of them.
      // Not inside the runs of a long page (`bucketed`), which would nest groups three deep.
      const fold = ser.length >= 3 && c.rows.length > LOOSE_MAX && chunks.length <= 12;
      const list = ser.length > 1
        ? ser.map(([id, rs]) => {
          const se = id ? ctx.model.series.get(id) : undefined;
          const head = se ? seriesTitle(ctx, se) : ctx.t('other');
          return fold
            ? group(head, ctx.list(rs, opts), { id: secId(`s-${s}-${sec}-`, id ?? 'none'), count: rs.length, level: 3, open: false })
            : `<div class="ms-sub"><h3 class="ms-subhead">${head}</h3>${ctx.list(rs, opts)}</div>`;
        }).join('')
        : ctx.list(c.rows, opts);
      return { id: secId('s-', `${s}-${sec}`), label, count: all.length, body: list, links: link };
    }).filter((x): x is Sec => x !== null);
    // Mostly one class per section: headings would outnumber rows, so one plain list.
    const thin = secs.filter((x) => x.count <= 1).length * 2 > secs.length;
    // Thin: one group per sefer (Torah Or, Likkutei Torah …, from seferPosition), a long one in runs.
    const flat = chunks.flatMap((c) => c.rows);
    const listOf = (rs: RecordingDetail[]) => ctx.list(rs, { toolbar: false, cls: 'ms-course', x: (r: RecordingDetail) => partLabel(start.get(r.id) ?? 0) });
    const bySefer = sfs.map((sf, i) => ({ sf, rows: flat.filter((r) => pos.get(r.id)?.s === i) })).filter((x) => x.rows.length);
    const thinParts = () => bySefer.length > 1
      ? sections(ctx, bySefer.map((x): Sec => ({ id: `sf-${x.sf.def.key}`, label: ctx.b(x.sf.def.name), count: x.rows.length, body: runSections(ctx, x.rows, listOf, { id: `sf-${x.sf.def.key}-` }) })), { index: 'none' })
      : runSections(ctx, flat, listOf);
    const parts = thin ? thinParts() : sections(ctx, bucketed(secs, 'r-'), { index: 'auto' });
    const ids = paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(`teacher-${speaker}${sfHere ? `-${sfHere.def.key}` : ''}`, rows.map((r) => r.id)))}"` : '';
    const progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${rows.length} ${ctx.t('heard')}</span></div>`;
    const counted = every ?? rows;
    const per = sfs.map((sf, i) => {
      const n = counted.filter((r) => pos.get(r.id)?.s === i).length;
      return n ? `${ctx.b(sf.def.name)} ${num(n)}` : '';
    }).filter(Boolean).join(' · ');
    const sub = `${ctx.statsHtml(counted)} · ${per}`;
    const crumb = '';
    const h1 = sfHere ? `${ctx.speakerHtml(speaker)} · ${ctx.b(sfHere.def.name)}` : ctx.speakerHtml(speaker);
    let outline = '';
    if (entries?.length && paging.page === 1) {
      const li = entries.map((e) => `<li><a href="${esc(e.href)}"><span class="ms-idx-t">${ctx.b((sfs[e.s] as (typeof sfs)[number]).def.name)}</span> <span class="ms-n">${num(e.count)}</span></a></li>`).join('');
      outline = `<section class="ms-outline"><h2>${ctx.t('lvl_book')}</h2><ul class="ms-index ms-outline-list">${li}</ul></section>`;
    }
    const own = ownSite(ctx, speaker);
    const ownLink = own ? `<p class="lt-own"><a href="${esc(`/${own.slug}/`)}"><span class="ui-en">His own site</span><span class="ui-he" lang="he" dir="rtl">האתר שלו</span>: ${ctx.speakerHtml(speaker)} →</a></p>` : '';
    if (!rows.length) return `${crumb}${pageHead(ctx, h1, sub)}${ownLink}${outline}`;
    const playAll = rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    const why = paging.pages > 1 && paging.page === 1
      ? `<p class="ms-note" data-paged-why><span class="ui-en">${num(rows.length)} classes in the printed order, 200 a page; a section that crosses the page break is marked (continued).</span><span class="ui-he" lang="he" dir="rtl">${num(rows.length)} שיעורים בסדר הספר, 200 בעמוד; ענין שעובר לעמוד הבא מסומן (המשך).</span></p>`
      : '';
    return `${crumb}${pageHead(ctx, h1, sub)}${ownLink}${outline}${why}<div data-ms-queue data-ms-course>${progress}${playAll}${parts}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default teacher;
