/**
 * ofen's home: the framework `home` (hero, continue listening, doors with counts) with "Start
 * here" after the doors: a few short courses, picked by hand (draft, for owner review).
 * params: those of `home`, and
 *   start?: { title: {he,en}, note?: {he,en}, items: [Item] }
 *   Item: { unit: uid, sub?: {he,en} }                 a class: its title, parts and hours from units.json
 *       | { latest: expr, sub?: {he,en}, title?: {he,en} }   the class of the latest row matching expr, by when it
 *         was given (`class_date.taught_year`, then `recorded_date`; stated dates only), then ordinal
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { classes, classHref, groupTitle, oneTeacher, params, partsHtml, pdfLink } from './lib';

interface Item { unit?: number; latest?: unknown; sub?: Bilingual; title?: Bilingual }
interface Start { title?: Bilingual; note?: Bilingual; items?: Item[] }

const ofHome: ModuleDef = {
  name: 'site:home',
  pages: (route, ctx) => home.pages(route, ctx),
  render(page, route, ctx) {
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    const html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, route, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const st = params(route)['start'] as Start | undefined;
    if (!st?.items?.length) return html;
    const cl = classes(ctx);
    const cards = st.items.map((it) => {
      let uid: number | undefined = it.unit;
      if (it.latest !== undefined) {
        const rows = ctx.filter(ctx.rows, it.latest).filter((r) => cl.of.has(r.id));
        const y = (r: RecordingDetail) => r.class_date?.taught_year ?? 0;
        const d = (r: RecordingDetail) => r.class_date?.recorded_date ?? '';
        const last = rows.sort((a: RecordingDetail, b: RecordingDetail) => y(b) - y(a) || d(b).localeCompare(d(a)) || b.o - a.o)[0];
        uid = last ? cl.of.get(last.id) : undefined;
      }
      const rows = uid !== undefined ? cl.byUid.get(uid) : undefined;
      const href = uid !== undefined ? classHref(ctx, uid) : null;
      if (!rows || !href || uid === undefined) {
        console.warn(`ofen: start-here item ${JSON.stringify(it)} has no class page`);
        return '';
      }
      const t = groupTitle(ctx, { id: '', kind: 'unit', uid, piece: null, rows });
      const kicker = it.title ? `<span class="of-start-k">${ctx.b(it.title)}</span>` : '';
      const lang = rows[0]?.l ? `<span class="of-start-lang">${ctx.t(rows[0].l)}</span>` : '';
      return `<li class="of-start-i"><a href="${esc(href)}">${kicker}<span class="of-start-t">${t}</span></a><span class="of-start-m">${partsHtml(ctx, rows)} ${lang}</span>${it.sub ? `<span class="of-start-sub">${ctx.b(it.sub)}</span>` : ''}${pdfLink(ctx, uid)}</li>`;
    }).join('');
    const note = st.note ? `<p class="of-start-note">${ctx.b(st.note)}</p>` : '';
    const block = `<section class="of-start"><h2>${ctx.b(st.title ?? { he: 'להתחיל כאן', en: 'Start here' })}</h2>${note}<ol class="of-start-l">${cards}</ol></section>`;
    const at = html.indexOf('</nav>', html.indexOf('class="ms-doors"'));
    return html.includes('class="ms-doors"') && at >= 0 ? html.slice(0, at + 6) + block + html.slice(at + 6) : html + block;
  },
};
export default ofHome;
