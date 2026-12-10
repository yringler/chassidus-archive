/**
 * A teacher archive's home (gurari, baras): the framework `home` (hero, continue listening,
 * doors), then
 *   collections?: true                      the Drive's collections as doors, one row per language
 *                                            (gurari.md "language switch")
 *   latest?: {title, limit?: 8, href?}      the newest dated classes
 *   feed?: {title:{he,en}, description}     writes /<slug>/feed.xml (ctx.file): dated classes newest
 *                                            first, then the rest in course order; linked here and
 *                                            in every page's head (ctx.alternate)
 *   also?: true                             "also on Heichal Menachem": the teacher's page in the archive
 * and the framework home's own params (doors, shelves, continue).
 */
import type { Bilingual, RecordingDetail } from '@tlt/data/types';
import { bi, esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import home from '../../../framework/modules/home/index';
import { archiveHtml, heroLines, speakerTotal, swapHeroStats } from '../../_lib/headline';
import { num } from '../../../framework/shared/format';
import { collectionHref, collectionTitle, collections } from './collections';
import { archiveSpeakerUrl, bil, courseOrder, feedLine, fmtDate, newestAdded, oneTeacher, params, partX, SEP, writeFeed, withoutCopies } from './lib';

interface Latest { title?: Bilingual; limit?: number; href?: string }

function collectionDoors(ctx: SiteCtx): string {
  const groups: [string, string, ReturnType<typeof collections>][] = [
    ['yi', ctx.t('yi'), []],
    ['en', ctx.t('en'), []],
    ['', ctx.t('other'), []],
  ];
  for (const c of collections(ctx)) (groups.find((g) => g[0] === (c.lang ?? '')) ?? groups[2])?.[2].push(c);
  const rows = groups
    .filter((g) => g[2].length)
    .map(([l, label, cs]) => {
      const cells = cs.map((c) => {
        const href = collectionHref(ctx, c);
        const sub = c.sub ? `<span class="ms-door-sub">${ctx.b(c.sub)}</span>` : '';
        const inner = `<span class="ms-door-t">${collectionTitle(ctx, c)}</span>${sub}<span class="ms-door-n">${ctx.statsHtml(c.rows)}</span>`;
        return `<li>${href ? `<a class="ms-door" href="${esc(href)}">${inner}</a>` : `<span class="ms-door">${inner}</span>`}</li>`;
      });
      return `<section class="g-lang" data-l="${l}"><h2>${label}</h2><nav class="ms-doors"><ul>${cells.join('')}</ul></nav></section>`;
    });
  return `<div class="g-langs">${rows.join('')}</div>`;
}

function latestBlock(ctx: SiteCtx, p: Latest): string {
  const items = newestAdded(ctx.rows).slice(0, p.limit ?? 8);
  if (!items.length) return '';
  const more = p.href ? ` <a class="ms-more" href="${esc(ctx.base + p.href)}">${ctx.t('all')} →</a>` : '';
  const list = ctx.list(items.map((x) => x.r), { x: (r) => {
    const x = items.find((y) => y.r === r);
    const d = x ? fmtDate(x.d, 'short') : null;
    const part = partX(r, { date: false });
    const a: [string, string] | null = d ? [`Added ${d[0]}`, `נוסף ${d[1]}`] : null;
    return a ? [part ? `${a[0]} · ${part[0]}` : a[0], part ? `${a[1]} · ${part[1]}` : a[1]] : part;
  } });
  return `<section class="ms-shelf-mini t-latest"><h2>${ctx.b(p.title ?? { en: 'Latest classes', he: 'השיעורים האחרונים' })}${more}</h2>${list}</section>`;
}

/** The site feed: rows with a Drive upload time newest first, then the rest in course order. */
function siteFeed(ctx: SiteCtx, f: Record<string, unknown>): string | null {
  const dated = newestAdded(ctx.rows).map((x) => x.r);
  const seen = new Set(dated.map((r) => r.id));
  const rest: RecordingDetail[] = courseOrder(ctx.rows.filter((r) => !seen.has(r.id)));
  const t = bil(f['title']) ?? ctx.site.name;
  return writeFeed(ctx, { path: '/feed.xml', page: '/', title: t.en === t.he ? t.en : `${t.en} · ${t.he}`, description: String(f['description'] ?? ctx.site.tagline.en), rows: [...dated, ...rest], serial: false });
}

const teacherHome: ModuleDef = {
  name: 'site:home',
  pages(route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const p = params(route);
    // The site feed: written once, and announced in every page's head.
    if (p['feed'] && typeof p['feed'] === 'object') {
      const href = ctx.cache('t:sitefeed', () => siteFeed(ctx, p['feed'] as Record<string, unknown>));
      if (href) ctx.alternate('/feed.xml', 'application/rss+xml', bil((p['feed'] as Record<string, unknown>)['title']) ?? ctx.site.name);
    }
    return home.pages(route, ctx);
  },
  render(page, route, ctx0) {
    const ctx = withoutCopies(ctx0);
    const p = params(route);
    // Hero: the teacher's archive-wide total (Speaker.total) and this collection's files, labelled.
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    let html = oneTeacher(ctx, swapHeroStats(ctx, home.render(page, route, ctx), heroLines(ctx, archive, ctx.rows, false)));
    const extra: string[] = [];
    const tools: string[] = [];
    if (p['feed'] && typeof p['feed'] === 'object') {
      const href = ctx.cache('t:sitefeed', () => siteFeed(ctx, p['feed'] as Record<string, unknown>));
      if (href) tools.push(feedLine(ctx, href));
    }
    if (p['also'] === true) {
      const sp = ctx.rows[0]?.speaker_id;
      const s = sp !== undefined && sp !== null ? ctx.model.speakers.get(sp) : undefined;
      const url = sp !== undefined && sp !== null ? archiveSpeakerUrl(ctx, sp) : null;
      if (s && url && (s.by_src.hm || s.by_src.otzer)) {
        const n = s.by_src.hm + s.by_src.otzer;
        tools.push(`<p class="t-also">${bi(`Also on Heichal Menachem: ${num(n)} recordings of his, in the archive`, `גם בהיכל מנחם: ${num(n)} הקלטות שלו, בארכיון`)}${SEP}<a href="${esc(url)}">${bi('Open', 'לפתוח')} →</a></p>`);
      }
    }
    if (p['collections'] === true) extra.push(`<section class="g-collections"><h2 class="ms-vh">${bi('Collections', 'אוספים')}</h2>${collectionDoors(ctx)}</section>`);
    if (p['latest'] && typeof p['latest'] === 'object') extra.push(latestBlock(ctx, p['latest'] as Latest));
    // Tools under the hero; the collections and the latest classes after the doors.
    if (tools.length) {
      const at = html.indexOf('</header>');
      if (at >= 0) html = html.slice(0, at) + tools.join('') + html.slice(at);
    }
    return html + extra.join('');
  },
};
export default teacherHome;
