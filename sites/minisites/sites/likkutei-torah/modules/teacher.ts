/**
 * likkutei-torah's teachers. Without `:speaker`: every teacher on the two sefarim with counts
 * per sefer. With it: one teacher's run through the sefarim in the printed order (Torah Or,
 * then Likkutei Torah, parsha by parsha, maamar by maamar), with the framework's progress bar.
 * path: /teachers/ and /teachers/:speaker/ ; params: { page_size?, min?: 1 }
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { chunkGroups, numParam, pagePath, pagerHtml, pageSize, pageTitle, partLabel, type Chunk, type Paging } from '../../../framework/modules/util';
import { allSefarim, hrs, secName, sectionHref, secs, seferPosition, teacherHref } from './sefer';

interface Data { speaker: number; rows: RecordingDetail[]; chunks: Chunk<string>[]; paging: Paging }

function plain(html: string, lang: 'en' | 'he'): string {
  const drop = lang === 'en' ? /<span class="ui-he"[^>]*>.*?<\/span>/g : /<span class="ui-en"[^>]*>.*?<\/span>/g;
  return html.replace(drop, '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').trim();
}

const teacher: ModuleDef = {
  name: 'site:teacher',
  pages(route, ctx) {
    const p = route.params ?? {};
    if (!route.path.includes(':speaker')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מגידי שיעור', en: 'Teachers' } }];
    const min = numParam(p, 'min', 1);
    const size = pageSize(p);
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
      const pages = chunkGroups(ctx, groups, size);
      const t = ctx.speakerHtml(sp);
      const title = { en: plain(t, 'en'), he: plain(t, 'he') };
      const sfs = allSefarim(ctx);
      const labels = pages.map((ch) => {
        const [s, sec] = (ch[0]?.group ?? '0:0').split(':').map(Number) as [number, number];
        const at = sfs[s]?.sections[sec];
        return at ? secName(at.def) : '';
      });
      pages.forEach((chunks, n) => out.push({ path: pagePath(base, n + 1), vars: { speaker: String(sp) }, title: pageTitle(title, n + 1), data: { speaker: sp, rows: sorted, chunks, paging: { base, page: n + 1, pages: pages.length, labels } } satisfies Data }));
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
    const { speaker, rows, chunks, paging } = page.data as Data;
    const start = new Map<string, number>();
    rows.forEach((r, i) => start.set(r.id, i + 1));
    const pos = seferPosition(ctx);
    const parts = chunks.map((c) => {
      const [s, sec] = c.group.split(':').map(Number) as [number, number];
      const sf = sfs[s];
      const at = sf?.sections[sec];
      if (!sf || !at) return '';
      const all = rows.filter((r) => { const x = pos.get(r.id); return x?.s === s && x.sec === sec; });
      const h = `<h2 class="lt-part-h"><a href="${esc(sectionHref(ctx, sf.def.key, at.def))}">${secName(at.def)}</a> <span class="lt-sefer-tag">${ctx.b(sf.def.name)}</span>${c.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''} <span class="ms-n">${num(all.length)}</span></h2>`;
      const list = ctx.list(c.rows, {
        toolbar: false,
        cls: 'ms-course',
        x: (r) => partLabel(start.get(r.id) ?? 0),
      });
      return `<section class="lt-run-part">${h}${list}</section>`;
    }).join('');
    const ids = paging.pages > 1 ? ` data-ms-ids="${esc(ctx.shard(`teacher-${speaker}`, rows.map((r) => r.id)))}"` : '';
    const progress = `<div class="ms-progress" data-ms-progress${ids}><progress max="${rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${rows.length} ${ctx.t('heard')}</span></div>`;
    const per = sfs.map((sf, i) => {
      const n = rows.filter((r) => pos.get(r.id)?.s === i).length;
      return n ? `${ctx.b(sf.def.name)} ${num(n)}` : '';
    }).filter(Boolean).join(' · ');
    const sub = `${per} · <span class="ui-en">${hrs(secs(rows))} hours</span><span class="ui-he" lang="he" dir="rtl">${hrs(secs(rows))} שעות</span>`;
    const playAll = rows.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `<p class="lt-crumb"><a href="${esc(`${ctx.base}/teachers/`)}">${ctx.t('teachers')}</a></p>${pageHead(ctx, ctx.speakerHtml(speaker), sub)}<div data-ms-queue data-ms-course>${progress}${playAll}${parts}</div>${pagerHtml(ctx, paging)}`;
  },
};
export default teacher;
