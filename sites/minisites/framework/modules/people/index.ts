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
import { apart, group, numParam, rebbeBlock, rowsUnder, str } from '../util';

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
    // The Rebbe stands above the teachers, not among them.
    const { rebbe, teachers } = apart(ctx.rows);
    const all = teachers.filter(([, rs]) => rs.length >= min);
    const his = rebbeBlock(ctx, rebbe, (id) => ctx.href('course', (q) => q['by'] === 'speaker', { speaker: String(id) }));
    // Many teachers: cards for the TOP with most recordings, the rest as closed bands of names (a ranked
    // index, so count bands are the natural split).
    // Cards that list what each teacher covers are tall: 6 of them, else 12.
    const TOP = cover.length ? 6 : 12;
    const many = all.length > TOP;
    const top = new Set(all.filter(([id]) => id !== null).slice(0, TOP).map(([id]) => id));
    const band = (lo: number, hi: number) => all.filter(([id, rs]) => id !== null && !top.has(id) && rs.length >= lo && rs.length <= hi);
    const bandHtml = (lo: number, hi: number, en: string, he: string) => {
      const b = band(lo, hi);
      if (!b.length) return '';
      const li = b.map(([id, rs]) => {
        const href = ctx.href('course', (q) => q['by'] === 'speaker', { speaker: String(id) });
        const inner = `${ctx.speakerHtml(id)} <span class="ms-n">${num(rs.length)}</span>`;
        return `<li>${href ? `<a href="${esc(href)}">${inner}</a>` : inner}</li>`;
      }).join('');
      return group(`<span class="ui-en">${en}</span><span class="ui-he" lang="he" dir="rtl">${he}</span>`, `<ul class="ms-index">${li}</ul>`, { open: false, count: b.length, id: `g-n${lo}` });
    };
    const items = all.filter(([id]) => !many || id === null || top.has(id)).map(([id, rs]) => {
      const href = id === null ? null : ctx.href('course', (q) => q['by'] === 'speaker', { speaker: String(id) });
      const secs = rs.reduce((a, r) => a + (r.duration_s ?? 0), 0);
      const tags = cover.filter((sid) => rowsUnder(ctx, rs, sid).length > 0).map((sid) => `<li>${ctx.subjectHtml(sid)}</li>`).join('');
      const h = hours(secs);
      const inner = `<span class="ms-person-n">${ctx.speakerHtml(id)}</span><span class="ms-person-meta"><span class="ms-n">${num(rs.length)}</span> ${ctx.t('recordings')}${h > 0 ? ` · ${num(h)} ${ctx.t('hours')}` : ''}</span>${tags ? `<ul class="ms-tags">${tags}</ul>` : ''}`;
      return `<li class="ms-person">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
    });
    const bands = many ? bandHtml(10, 1e9, 'More teachers, 10 recordings or more', 'עוד מגידי שיעור, 10 שיעורים ומעלה') + bandHtml(2, 9, 'Teachers with 2–9 recordings', 'מגידי שיעור עם 2–9 שיעורים') + bandHtml(1, 1, 'Teachers with one recording', 'מגידי שיעור עם שיעור אחד') : '';
    return head + his + (his && items.length ? `<h2>${ctx.t('teachers')}</h2>` : '') + (items.length ? `<ul class="ms-people">${items.join('')}</ul>` : '') + bands;
  },
};
export default people;
