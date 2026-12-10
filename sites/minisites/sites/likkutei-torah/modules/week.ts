/**
 * likkutei-torah's "this week in the sefer": one page per weekly parsha that has a section in
 * Torah Or or Likkutei Torah, with that section's maamarim and counts and a link to the
 * sibling `parsha` site. site.json `today` points here, so /likkutei-torah/today (the Worker)
 * lands on the week's page.
 * path: /week/:parsha/
 */
import { esc, pageHead, prevNext, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { allSefarim, parshaSiteHref, pieceHref, pieceName, sectionHref, type SectionAt, type SeferAt } from './sefer';

interface Data { parsha: string; hits: [SeferAt, SectionAt][] }

function weeks(ctx: Parameters<ModuleDef['pages']>[1]): Data[] {
  return ctx.cache('lt:weeks', () => {
    const m = new Map<string, [SeferAt, SectionAt][]>();
    for (const sf of allSefarim(ctx)) for (const at of sf.sections) if (at.def.parsha) m.set(at.def.parsha, [...(m.get(at.def.parsha) ?? []), [sf, at]]);
    const ord = (sid: string) => {
      const s = ctx.subject(sid);
      const ch = s && s.parent !== null ? (ctx.model.subjects[s.parent]?.ord ?? 0) : 0;
      return ch * 100 + (s?.ord ?? 0);
    };
    return [...m.entries()].sort((a, b) => ord(a[0]) - ord(b[0])).map(([parsha, hits]) => ({ parsha, hits }));
  });
}

const week: ModuleDef = {
  name: 'site:week',
  pages(route, ctx) {
    return weeks(ctx).map((w) => {
      const s = ctx.subject(w.parsha);
      const he = s?.label_he ?? w.parsha;
      return { path: route.path.replace(':parsha', ctx.sectionKey(w.parsha)), vars: { parsha: ctx.sectionKey(w.parsha) }, title: { he: `פרשת ${he}`, en: `Parshas ${s?.label_en ?? he}` }, data: w };
    });
  },
  render(page, route, ctx) {
    const w = page.data as Data;
    const s = ctx.subject(w.parsha);
    const blocks = w.hits.map(([sf, at]) => {
      const items = at.pieces.filter((p) => p.rows.length).map((p) => {
        const sp = new Set(p.rows.map((r) => r.speaker_id).filter((x) => x !== null)).size;
        return `<li class="lt-m"><a href="${esc(pieceHref(ctx, sf.def.key, at.def, p))}"><span class="lt-t">${pieceName(p)}</span><span class="lt-n">${num(p.rows.length)}${sp > 1 ? ` <span class="lt-sp-n">· ${num(sp)} ${ctx.t('speakers')}</span>` : ''}</span></a></li>`;
      }).join('');
      const body = at.rows.length
        ? `<ul class="toc lt-week-toc">${items}</ul><p><a href="${esc(sectionHref(ctx, sf.def.key, at.def))}">${ctx.statsHtml(at.rows, true)} →</a></p>`
        : `<p class="lt-none">${ctx.t('missing')}</p>`;
      return `<section class="lt-week-sefer"><h2>${ctx.b(sf.def.name)}</h2>${body}</section>`;
    }).join('');
    const label = s ? ctx.subjectHtml(w.parsha) : esc(w.parsha);
    const all = weeks(ctx);
    const i = all.findIndex((x) => x.parsha === w.parsha);
    const nav = (j: number) => {
      const x = all[j];
      return x ? { href: `${ctx.base}${route.path.replace(':parsha', ctx.sectionKey(x.parsha))}`, label: ctx.subjectHtml(x.parsha) } : null;
    };
    const head = `<span class="ui-en">This week in the sefer</span><span class="ui-he" lang="he" dir="rtl">השבוע בספר</span>`;
    const parsha = `<p class="lt-parsha"><a href="${esc(parshaSiteHref(ctx, w.parsha))}"><span class="ui-en">The whole parsha in the weekly parsha site</span><span class="ui-he" lang="he" dir="rtl">כל הפרשה באתר פרשת השבוע</span> →</a></p>`;
    return `${pageHead(ctx, label, head)}<div class="lt-week">${blocks}</div>${parsha}${prevNext(ctx, nav(i - 1), nav(i + 1))}`;
  },
};
export default week;
