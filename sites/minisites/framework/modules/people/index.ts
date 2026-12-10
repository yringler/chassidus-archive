/**
 * people: the selection's teachers (or persons spoken about) as a grid with counts.
 * params:
 *   kind?: "speakers" (default) | "persons"
 *   cover?: [sid, …]   for each teacher, which of these works/sections he has recordings in
 *   min?: 1            leave out teachers with fewer recordings
 * A teacher links to the `course` route with params.by = "speaker"; a person to the
 * `shelf` route with params.by = "person", when the site has one.
 */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num, hours } from '../../shared/format';
import { bySpeaker, numParam, rowsUnder, str } from '../util';

const people: ModuleDef = {
  name: 'people',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? { he: 'מגידי שיעור', en: 'Teachers' } }];
  },
  render(page, route, ctx) {
    const p = route.params ?? {};
    const min = numParam(p, 'min', 1);
    const head = pageHead(ctx, ctx.b(page.title), ctx.statsHtml(ctx.rows, true));
    if (str(p, 'kind') === 'persons') {
      const m = new Map<string, number>();
      for (const r of ctx.rows) for (const s of r.persons) m.set(s, (m.get(s) ?? 0) + 1);
      const items = [...m.entries()].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).map(([sid, n]) => {
        const href = ctx.href('shelf', (q) => q['by'] === 'person', { key: ctx.sectionKey(sid) });
        const inner = `<span class="ms-person-n">${ctx.subjectHtml(sid)}</span><span class="ms-person-meta"><span class="ms-n">${num(n)}</span> ${ctx.t('recordings')}</span>`;
        return `<li class="ms-person">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
      });
      return head + (items.length ? `<ul class="ms-people">${items.join('')}</ul>` : '');
    }
    const cover = (Array.isArray(p['cover']) ? p['cover'] : []) as string[];
    const items = bySpeaker(ctx.rows).filter(([, rs]) => rs.length >= min).map(([id, rs]) => {
      const href = id === null ? null : ctx.href('course', (q) => q['by'] === 'speaker', { speaker: String(id) });
      const secs = rs.reduce((a, r) => a + (r.duration_s ?? 0), 0);
      const tags = cover.filter((sid) => rowsUnder(ctx, rs, sid).length > 0).map((sid) => `<li>${ctx.subjectHtml(sid)}</li>`).join('');
      const h = hours(secs);
      const inner = `<span class="ms-person-n">${ctx.speakerHtml(id)}</span><span class="ms-person-meta"><span class="ms-n">${num(rs.length)}</span> ${ctx.t('recordings')}${h > 0 ? ` · ${num(h)} ${ctx.t('hours')}` : ''}</span>${tags ? `<ul class="ms-tags">${tags}</ul>` : ''}`;
      return `<li class="ms-person">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
    });
    return head + (items.length ? `<ul class="ms-people">${items.join('')}</ul>` : '');
  },
};
export default people;
