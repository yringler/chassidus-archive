/**
 * baras `/talks/`: the talks, one per card with its title large (baras.md "Titles do the
 * selling"), grouped by folder; download on each card; a podcast feed of all of them.
 * params:
 *   groups: [{collection: "<catalog collection>" | null, label:{he,en}, sub?:{he,en}}]   in order
 *   where?: expr   (default: rows in none of the listed groups' collections are left out)
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, pageHead, type ModuleDef } from '../../../build/context';
import { bil, courseOrder, feedLine, oneTeacher, params, partX, writeFeed, withoutCopies } from '../../gurari/modules/lib';

interface Group { collection: string | null; label: Bilingual; sub?: Bilingual }

const talks: ModuleDef = {
  name: 'site:talks',
  pages: (route) => [{ path: route.path, vars: {}, title: route.title ?? { he: 'שיחות', en: 'Talks' } }],
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const groups = ((params(route)['groups'] as Group[] | undefined) ?? []);
    const rows = ctx.filter(ctx.rows, params(route)['where']);
    const parts = groups.map((g) => ({ g, rows: courseOrder(rows.filter((r) => (r.teacher?.collection ?? null) === g.collection)) })).filter((x) => x.rows.length);
    const all: RecordingDetail[] = parts.flatMap((x) => x.rows);
    const feed = ctx.cache('b:talksfeed', () => writeFeed(ctx, {
      path: `${page.path}feed.xml`, page: page.path, title: `${ctx.site.name.en}: talks`,
      description: `${ctx.site.name.en}'s talks: ${parts.map((x) => x.g.label.en).join(', ')}.`, rows: all, serial: false,
    }));
    const body = parts.map(({ g, rows: rs }) => {
      const sub = bil(g.sub);
      const items = rs.map((r) => ctx.row(r, partX(r))).join('');
      return `<section class="b-talks"><h2>${ctx.b(g.label)} <span class="ms-n">${rs.length}</span></h2>${sub ? `<p class="ms-sub">${ctx.b(sub)}</p>` : ''}<div class="ms-listwrap"><ul class="ms-list b-cards" data-ms-list>${items}</ul></div></section>`;
    }).join('');
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    return `${pageHead(ctx, ctx.b(route.title ?? { he: 'שיחות', en: 'Talks' }), oneTeacher(ctx, ctx.statsHtml(all)))}${feedLine(ctx, feed, `<span class="t-dlnote">${bi('Every talk can be downloaded', 'אפשר להוריד כל שיחה')}</span>`)}<div data-ms-queue>${playAll}${body}</div>`;
  },
};
export default talks;
