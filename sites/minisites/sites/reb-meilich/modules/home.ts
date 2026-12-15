/**
 * reb-meilich's home: a typographic title page. His archive-wide total (`Speaker.total`) and this
 * collection's count; "continue listening"; "start here" (three short complete courses chosen in
 * site.json, each with a one-line reason); the four doors with their counts (each count is what
 * its page lists); "then go deep"; and a small line to everything else.
 * params:
 *   doors: [{href, label:{he,en}, sub?:{he,en}}]   counts come from the route at `href` (its `where`)
 *   start?: [{piece?: sid, series?: id, why: {he,en}}]
 *   deep?: {text: {he,en}, pieces: [sid…]}
 *   more?: {href, label: {he,en}}
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { archiveHtml, speakerTotal } from '../../_lib/headline';
import { params, parentSid, pieceHref, pieceRows, pieceTitleHtml, shiurim, t2 } from './lib';
import { courseName } from './tanya';

interface Door { href: string; label: Bilingual; sub?: Bilingual }
interface Start { piece?: string; series?: string; why: Bilingual }

function rowsAt(ctx: SiteCtx, href: string) {
  const r = ctx.routes.find((x) => x.path === href);
  if (!r) throw new Error(`reb-meilich home: no route ${href}`);
  return ctx.filter(ctx.rows, r.params?.['where']);
}

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = params(route);
    const out: string[] = [];
    const sp = ctx.rows[0]?.speaker_id ?? null;
    const archive = sp !== null ? archiveHtml(ctx, ctx.speakerHtml(sp), speakerTotal(ctx, sp), false) : '';
    out.push(`<header class="ms-hero rm-hero"><p class="rm-kicker">${t2('Shiurim in Chassidus, in Yiddish', 'שיעורים בחסידות, באידיש')}</p><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>${archive ? `<p class="ms-headline">${archive}</p>` : ''}<p class="rm-dup">${t2('Many of his maamar courses are held in both Heichal Menachem and Otzer HaChassidus. Copies the data pairs are counted once; those it has not confirmed yet are counted twice.', 'רבים מקורסי המאמרים שלו שמורים גם בהיכל מנחם וגם באוצר החסידות. עותקים שהנתונים מצמידים נספרים פעם אחת; אלה שעוד לא אומתו נספרים פעמיים.')}</p></header>`);
    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    const start = (Array.isArray(p['start']) ? p['start'] : []) as Start[];
    if (start.length) {
      const tanya = ctx.routes.find((r) => r.module === 'site:tanya' && r.path.includes(':series'));
      const items = start.map((s) => {
        let href: string | null = null;
        let title = '';
        let rows = s.piece ? pieceRows(ctx).get(s.piece) ?? [] : [];
        if (s.piece) {
          href = pieceHref(ctx, s.piece);
          title = pieceTitleHtml(ctx, s.piece);
        } else if (s.series) {
          rows = ctx.rows.filter((r) => r.series_id === s.series);
          const w = rows[0]?.work.find((x) => (rows[0]?.work ?? []).includes(parentSid(ctx, x) ?? '')); // the part of a work (its parent work is also on the row)
          href = tanya ? ctx.base + tanya.path.replace(':series', s.series) : null;
          title = `${w ? ctx.subjectHtml(w) : ''} <span class="rm-year">${courseName(ctx, s.series)}</span>`;
        }
        if (!rows.length) throw new Error(`reb-meilich home: start entry ${s.piece ?? s.series} has no rows`);
        return `<li>${href ? `<a class="rm-start-t" href="${esc(href)}">${title}</a>` : title} <span class="rm-cat-n">${shiurim(ctx, rows)}</span><span class="rm-why">${ctx.b(s.why)}</span></li>`;
      });
      out.push(`<section class="rm-start"><h2>${t2('Start here', 'התחילו כאן')}</h2><ol>${items.join('')}</ol></section>`);
    }

    const doors = (Array.isArray(p['doors']) ? p['doors'] : []) as Door[];
    if (doors.length) {
      const cells = doors.map((d) => {
        const rows = rowsAt(ctx, d.href);
        return `<li><a class="ms-door rm-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}<span class="ms-door-n">${shiurim(ctx, rows)}</span></a></li>`;
      });
      out.push(`<nav class="ms-doors rm-doors" aria-label="Sefarim"><ul>${cells.join('')}</ul></nav>`);
    }

    const deep = p['deep'] as { text: Bilingual; pieces: string[] } | undefined;
    if (deep?.pieces?.length) {
      const links = deep.pieces.map((sid) => {
        const h = pieceHref(ctx, sid);
        const rows = pieceRows(ctx).get(sid) ?? [];
        return `${h ? `<a href="${esc(h)}">${pieceTitleHtml(ctx, sid)}</a>` : pieceTitleHtml(ctx, sid)} <span class="rm-cat-n">${shiurim(ctx, rows)}</span>`;
      });
      out.push(`<p class="rm-deep">${ctx.b(deep.text)} ${links.join(' <span class="rm-or">·</span> ')}</p>`);
    }

    const more = p['more'] as { href: string; label: Bilingual } | undefined;
    if (more) out.push(`<p class="rm-more"><a href="${esc(ctx.base + more.href)}">${ctx.b(more.label)}</a> <span class="rm-cat-n">${shiurim(ctx, rowsAt(ctx, more.href))}</span></p>`);
    return out.join('');
  },
};
export default home;
