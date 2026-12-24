/**
 * english `site:home` (english.md, "a friendly front door"): a plain welcome, three large
 * "start here" cards (start-here.json), "continue listening", a few words with pop-up
 * definitions, doors to the rest of the site, the teachers, and a map of the English pages on
 * the sister sites.
 * params:
 *   words?:  [glossary id …]                      terms shown with pop-ups
 *   browse?: [{href, label, sub?, where?}]        doors on this site (href site-relative)
 *   people?: 12                                    teachers in the strip
 *   map?:    [{href, label, sub?}]                 English pages of sister sites (absolute)
 */
import type { Bilingual } from '@tlt/data/types';
import { esc, type ModuleDef } from '../../../build/context';
import { hours, num } from '../../../framework/shared/format';
import { apart } from '../../../framework/modules/util';
import { pathRows, startPaths, term } from './lib';
import { scopeHtml } from '../../_lib/headline';

interface Door { href: string; label: Bilingual; sub?: Bilingual; where?: unknown }

const B = (en: string, he: string) => `<span class="ui-en">${en}</span><span class="ui-he" lang="he" dir="rtl">${he}</span>`;

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = route.params ?? {};
    const out: string[] = [];
    out.push(`<header class="ms-hero en-hero"><p class="en-kicker">${B('Welcome', 'ברוכים הבאים')}</p><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${B('Audio classes on Chassidus, the inner side of Torah, taught in plain English. You don\'t need any background. Pick a path below and press play.', 'שיעורים מוקלטים בחסידות, פנימיות התורה, באנגלית פשוטה. לא צריך רקע קודם: בחרו דרך ולחצו נגן.')}</p><p>${scopeHtml(ctx, ctx.rows)}</p></header>`);

    // Three start-here paths.
    const cards = startPaths().map((sp) => {
      const rows = pathRows(ctx, sp).flatMap((x) => x.rows);
      const h = hours(rows.reduce((a, r) => a + (r.duration_s ?? 0), 0));
      return `<li><a class="path-card" href="${esc(`${ctx.base}/start/${sp.slug}/`)}"><span class="path-title">${ctx.b(sp.title)}</span><span class="path-teacher">${ctx.b(sp.teacher)}</span><span class="path-blurb">${ctx.b(sp.blurb)}</span><span class="path-meta">${num(rows.length)} ${ctx.t('recordings')} · ${num(h)} ${ctx.t('hours')}</span><span class="path-go">${B('Start listening', 'להתחיל להאזין')} <span aria-hidden="true">→</span></span></a></li>`;
    });
    out.push(`<section class="paths" aria-labelledby="start-h"><h2 id="start-h">${B('Start here', 'מתחילים כאן')}</h2><p class="section-sub">${B('Three short paths, each a few weeks of listening. They play in order, and your place is kept.', 'שלוש דרכים קצרות, כל אחת לכמה שבועות. השיעורים מתנגנים לפי הסדר, והמקום נשמר.')}</p><ul class="path-cards">${cards.join('')}</ul></section>`);

    out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    const words = (Array.isArray(p['words']) ? p['words'] : []) as string[];
    if (words.length) {
      out.push(`<section class="words"><h2>${B('A few words you will hear', 'כמה מילים שתשמעו')}</h2><p>${B('Teachers use Hebrew and Yiddish words without stopping to explain them. Tap a word to see what it means:', 'המורים משתמשים במילים בעברית וביידיש בלי להסביר. לחצו על מילה:')}</p><p class="word-row">${words.map((w) => term(ctx, w)).join(' ')}</p><p><a href="${esc(`${ctx.base}/glossary/`)}">${B('All the words, explained', 'כל המונחים')} <span aria-hidden="true">→</span></a></p></section>`);
    }

    const browse = (Array.isArray(p['browse']) ? p['browse'] : []) as Door[];
    if (browse.length) {
      const cells = browse.map((d) => {
        const rows = d.where !== undefined ? ctx.filter(ctx.rows, d.where) : [];
        return `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}${rows.length ? `<span class="ms-door-n">${ctx.statsHtml(rows)}</span>` : ''}</a></li>`;
      });
      out.push(`<section><h2>${B('Or look around', 'או לעיין לבד')}</h2><nav class="ms-doors"><ul>${cells.join('')}</ul></nav></section>`);
    }

    const n = typeof p['people'] === 'number' ? p['people'] : 0;
    if (n > 0) {
      const top = apart(ctx.rows).teachers.filter(([id]) => id !== null).slice(0, n);
      const items = top.map(([id, rs]) => `<li><a href="${esc(`${ctx.base}/teachers/${id}/`)}"><span class="ms-person-n">${ctx.speakerHtml(id)}</span> <span class="ms-n">${num(rs.length)}</span></a></li>`);
      out.push(`<section class="ms-strip"><h2>${ctx.t('teachers')} <a class="ms-more" href="${esc(`${ctx.base}/teachers/`)}">${ctx.t('all')} →</a></h2><ul>${items.join('')}</ul></section>`);
    }

    const map = (Array.isArray(p['map']) ? p['map'] : []) as Door[];
    if (map.length) {
      const cells = map.map((d) => `<li><a href="${esc(d.href)}"><span class="map-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="map-sub">${ctx.b(d.sub)}</span>` : ''}</a></li>`);
      out.push(`<section class="site-map"><h2>${B('English classes on our other sites', 'שיעורים באנגלית באתרים האחרים')}</h2><p class="section-sub">${B('This collection has a small site for each subject. These pages show only their English classes.', 'לכל נושא באוסף יש אתר קטן משלו. העמודים האלה מציגים רק את השיעורים באנגלית.')}</p><ul class="map-list">${cells.join('')}</ul></section>`);
    }
    return out.join('');
  },
};
export default home;
