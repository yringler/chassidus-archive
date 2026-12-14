/**
 * One story recording, `/r/:id/` (`id` = zichronos.app's own id, `ZichronosFields.site_id`), for
 * each counted recording (493; pieces open their full recording at their part, `#i<n>`):
 * - the recording as a playable row; Rabbi Seligson's number, shelf (full / short / Hebrew), length;
 * - its parts (`installments`: title, start, end) as a list whose buttons play from that point
 *   (`data-ms-seek`); a part also posted on its own says so;
 * - the description (`desc`, as given; line breaks kept by CSS);
 * - where it is filed: its places in the year (`cal`) and its subjects in Rabbi Seligson's index,
 *   with the index's note; years named in its title (`title_heb_years`, read from the title upstream);
 * - links: its page on zichronos.app (`link`), Spotify (`spotify_url`), the archive's page.
 */
import { esc, type Crumb, type ModuleDef } from '../../../build/context';
import { clock, num } from '../../../framework/shared/format';
import { group, hebYear } from '../../../framework/modules/util';
import { KIND_T, SEP, calHref, calLabel, counted, kindOf, listHtml, recPathOf, rowById, subjectByKey, subjectPath, t2, zf, type Row } from './lib';

interface Data { r: Row }

const rec: ModuleDef = {
  name: 'site:rec',
  pages(route, ctx) {
    if (!route.path.includes(':id')) throw new Error('seligson site:rec: the path needs :id');
    const home: Crumb = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
    return counted(ctx).map((r) => {
      const z = zf(r);
      const k = kindOf(r);
      return {
        path: route.path.replace(':id', z.site_id), vars: { id: z.site_id },
        title: { en: r.title, he: r.title }, data: { r } satisfies Data,
        trail: [home, { href: `${ctx.base}/${k}/`, label: ctx.b(KIND_T[k]) }],
        crumb: `<span dir="auto">${esc(r.title)}</span>`,
      };
    });
  },
  render(page, _route, ctx) {
    const { r } = page.data as Data;
    const z = zf(r);
    const meta: string[] = [];
    if (z.n) meta.push(t2(`No. ${z.n}`, `מס׳ ${z.n}`));
    meta.push(ctx.b(KIND_T[kindOf(r)]));
    if (r.duration_s) meta.push(clock(r.duration_s));
    if (r.speaker_id !== null && r.speaker_id !== 98) meta.push(ctx.speakerHtml(r.speaker_id));
    const head = `<header class="ms-pagehead zk-rec-head"><h1 dir="auto">${esc(r.title)}</h1><p class="ms-sub">${meta.join(SEP)}</p></header>`;
    const player = `<div class="zk-rec-play" data-ms-queue>${listHtml(ctx, [r], () => null)}</div>`;

    let parts = '';
    if (z.installments.length) {
      const items = z.installments.map((p) => {
        const own = p.pieces.length ? ` <span class="zk-own">${t2('also posted on its own', 'פורסם גם בנפרד')}</span>` : '';
        const btn = r.play
          ? `<button type="button" class="zk-seek" data-ms-seek="${p.at_sec}" data-ms-for="${esc(r.id)}" aria-label="${esc(`Play from ${clock(p.at_sec)}`)}" data-he-label="${esc(`נגן מ־${clock(p.at_sec)}`)}"><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span class="zk-at">${clock(p.at_sec)}</span></button>`
          : `<span class="zk-at">${clock(p.at_sec)}</span>`;
        return `<li id="i${p.i}" class="zk-part-i">${btn}<span class="zk-part-t"><span class="zk-part-n">${num(p.i)}.</span> <span dir="auto">${esc(p.title)}</span>${own}</span><span class="zk-part-d">${clock(p.end_sec - p.at_sec)}</span></li>`;
      }).join('');
      // More than 12 parts (two screens and more) are a closed group, so the page opens on the
      // player, the description and where it is filed (check:heights); a part's #i link opens it.
      parts = group(t2('Parts', 'חלקים'), `<ol class="zk-parts-l">${items}</ol>`, { count: z.installments.length, open: z.installments.length <= 12, level: 2, id: 'parts', cls: 'zk-parts' });
    }

    const desc = z.desc ? `<section class="zk-desc"><h2>${t2('About this recording', 'על ההקלטה')}</h2><p dir="auto">${esc(z.desc)}</p></section>` : '';

    const filed: string[] = [];
    const cal = r.cal.map((c) => {
      const h = calHref(ctx, c);
      return h ? `<a href="${esc(h)}">${calLabel(ctx, c)}</a>` : calLabel(ctx, c);
    });
    if (cal.length) filed.push(`<dt>${t2('In the year', 'בשנה')}</dt><dd>${cal.join(', ')}</dd>`);
    const byKey = subjectByKey(ctx);
    const subs = z.subjects.map((k) => byKey.get(k)).filter((s) => s !== undefined).map((s) => {
      const ref = s.refs.find((x) => x.id === r.id);
      return `<li><a href="${esc(subjectPath(ctx, s))}" dir="auto">${esc(s.name)}</a>${ref?.label ? ` <span class="zk-note" dir="auto">“${esc(ref.label)}”</span>` : ''}</li>`;
    });
    if (subs.length) filed.push(`<dt>${t2('In Rabbi Seligson’s index', 'במפתח של הרב זליגסון')}</dt><dd><ul>${subs.join('')}</ul></dd>`);
    if (z.title_heb_years.length) filed.push(`<dt>${t2('Years named in the title', 'שנים שבכותרת')}</dt><dd>${z.title_heb_years.map((y) => t2(String(y), hebYear(y))).join(', ')}</dd>`);
    const where = filed.length ? `<section class="zk-filed"><h2>${t2('Where it is filed', 'איפה זה מתויק')}</h2><dl>${filed.join('')}</dl></section>` : '';

    const links: string[] = [];
    if (r.link?.url) links.push(`<li><a href="${esc(r.link.url)}" rel="noopener">${t2('On zichronos.app', 'ב־zichronos.app')}</a></li>`);
    if (z.spotify_url) links.push(`<li><a href="${esc(z.spotify_url)}" rel="noopener">${t2('On Spotify', 'בספוטיפיי')}</a></li>`);
    links.push(`<li><a href="${esc(ctx.archiveUrl(r.id))}">${t2('In the archive', 'בארכיון')}</a></li>`);
    // Copies posted again under another number (`same_as` points here).
    const copies = ctx.model.rows.filter((x) => x.zichronos?.same_as === r.id && x.id !== r.id).map((x) => x.zichronos?.n).filter((n): n is string => !!n);
    const copyNote = copies.length ? `<p class="ms-note">${t2(`Also posted as No. ${copies.join(', ')}.`, `פורסם גם כמס׳ ${copies.join(', ')}.`)}</p>` : '';
    const full = z.same_as ? rowById(ctx, z.same_as)?.zichronos : null;
    const sameNote = full ? `<p class="ms-note">${t2('The same content is also posted as', 'אותו תוכן פורסם גם כ')} <a href="${esc(recPathOf(ctx, full.site_id))}">${t2(`No. ${full.n ?? ''}`, `מס׳ ${full.n ?? ''}`)}</a>.</p>` : '';
    return `${head}${player}${parts}${desc}${where}${copyNote}${sameNote}<nav class="ms-related zk-links" aria-label="Links"><ul>${links.join('')}</ul></nav>`;
  },
};
export default rec;
