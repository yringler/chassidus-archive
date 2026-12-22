/**
 * sippurim's "stories about …" pages: one page per person with at least `min` stories, in
 * lineage order with prev/next along the chain; every other story (minor persons, stories
 * about no one in particular) shares one "more" page. Groups are the tellers, stories in
 * series order (#1, #2, #3).
 * People's memories are on /memories/ instead (lib.memoryOf).
 * path: /about/:person/   params: min?: 3; more_playlists?: [the channel's playlist numbers that get a group of their own on "more"]
 */
import { esc, pageHead, prevNext, type ModuleDef, type SiteCtx } from '../../../build/context';
import { langChips, numParam, PAGE_SIZE, type Params } from '../../../framework/modules/util';
import { byPerson, byTeller, chainIndex, memoryOf, OTHER, pageGroups, renderGroups, shardName, storyStats, textFilter, type GroupPage, type Row } from './lib';

export const MORE = 'more';

interface Who { sid: string | null; rows: Row[] }

/** The persons with a page of their own, in chain order then by size, and the rest. */
export function persons(ctx: SiteCtx, min: number): { main: Who[]; more: Row[] } {
  return ctx.cache(`sp-persons:${min}`, () => {
    const m = new Map<string, Row[]>();
    for (const r of ctx.rows) for (const p of r.persons) m.set(p, [...(m.get(p) ?? []), r]);
    const main = [...m.entries()]
      .filter(([, rs]) => rs.length >= min)
      .sort((a, b) => chainIndex(a[0]) - chainIndex(b[0]) || b[1].length - a[1].length)
      .map(([sid, rows]) => ({ sid, rows }));
    const has = new Set(main.flatMap((w) => w.rows.map((r) => r.id)));
    const more = ctx.rows.filter((r) => !has.has(r.id) && !memoryOf(ctx, r));
    return { main, more };
  });
}

const about: ModuleDef = {
  name: 'site:about',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const { main, more } = persons(ctx, numParam(p, 'min', 3));
    const size = PAGE_SIZE;
    const out = main.flatMap((w) => {
      const s = ctx.subject(w.sid as string);
      const key = ctx.sectionKey(w.sid as string);
      const title = { he: s?.label_he ?? key, en: s?.label_en ?? s?.label_he ?? key };
      return pageGroups(ctx, route.path.replace(':person', key), title, { person: key }, byTeller(ctx, w.rows), size);
    });
    if (more.length) out.push(...pageGroups(ctx, route.path.replace(':person', MORE), OTHER, { person: MORE }, byPerson(ctx, more, true, (p['more_playlists'] ?? []) as number[]), size));
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const d = page.data as GroupPage;
    const key = page.vars['person'] as string;
    const { main } = persons(ctx, numParam(p, 'min', 3));
    const i = main.findIndex((w) => w.sid !== null && ctx.sectionKey(w.sid) === key);
    const title = i >= 0 ? ctx.subjectHtml(main[i]?.sid as string) : ctx.b(OTHER);
    const intro = key === MORE
      ? `<p class="sp-intro">${ctx.b({ en: 'Stories about other chassidim and tzaddikim, and stories about no one person.', he: 'סיפורים על חסידים וצדיקים נוספים, וסיפורים שאינם על אדם אחד.' })}</p>`
      : '';
    const link = (j: number) => {
      const w = j >= 0 ? main[j] : undefined;
      return w?.sid ? { href: `${ctx.base}${route.path.replace(':person', ctx.sectionKey(w.sid))}`, label: ctx.subjectHtml(w.sid) } : null;
    };
    const pn = i >= 0 && d.paging.page === 1 ? prevNext(ctx, link(i - 1), link(i + 1) ?? { href: `${ctx.base}${route.path.replace(':person', MORE)}`, label: ctx.b(OTHER) }) : '';
    const tools = `<div class="ms-tools-row">${langChips(ctx, d.all)}${d.all.length > 10 ? textFilter(ctx) : ''}</div>`;
    return `${pageHead(ctx, `<span class="sp-about-k">${ctx.b({ en: 'Stories about', he: 'סיפורים על' })}</span> ${title}`, storyStats(ctx, d.all))}${intro}${tools}${renderGroups(ctx, d, { shard: shardName(`${route.path}${esc(key)}`), headings: true })}${pn}`;
  },
};
export default about;
