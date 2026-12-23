/**
 * sippurim's home (sippurim.md "Pages" and "Distinctive features"):
 *  - "Tell me a story": one big button that shuffles a hat of stories and plays them one after
 *    another, a numbered series right through (`data-ms-run`); the language chips choose which
 *    stories are in the hat (the choice is remembered).
 *  - the chain of the Rebbeim, Baal Shem Tov to the Rebbe, each link with its story count;
 *  - the tellers; doors to the short stories, the English stories and the Rebbe's own stories.
 * params:
 *   chain: [{sid, years: {he,en}, note: {he,en}}]   lineage order (hand-made text: owner review)
 *   hat?: {per_lang?: 20, max_s?: 2400, where?: expr}   stories in the hat, per language, each part under max_s; never a memory
 *   doors?: [{href, label: {he,en}, sub?: {he,en}, where?: expr, max_s?: number, memories?: true}]
 *   tellers?: {href: "/tellers/", notes?: {"<speaker id | null>": {he,en}}, rebbe_href?: "/rebbe/"}
 *   others_min?: 3                                   other persons with a page of their own
 */
import { readStudyAids, STUDY_PARTS } from '@tlt/data/aids';
import type { Bilingual } from '@tlt/data/types';
import { bi, esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { langChips, numParam, type Params } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { MORE, persons } from './about';
import { CHAIN, collectionLabel, memoryOf, memStats, rand, rowHtml, storyPart, storyStats, tellers as tellerRows, type Row } from './lib';
import { scopeLabel } from '../../_lib/headline';
import { zStories } from './zichronos';
import { tellerName } from '../../_lib/stories';

interface Link { sid: string; years?: Bilingual; note?: Bilingual }
interface Door { href: string; label: Bilingual; sub?: Bilingual; where?: unknown; max_s?: number; memories?: boolean }

const T = {
  tell: { en: 'Tell me a story', he: 'ספרו לי סיפור' },
  tellNote: {
    en: 'A story picked at random. When it ends, the next one starts by itself. For bedtime, the player has a sleep timer.',
    he: 'סיפור שנבחר באקראי. כשהוא נגמר, הבא מתחיל מעצמו; בנגן יש טיימר שינה.',
  },
  hat: { en: 'What is in the hat', he: 'מה יש בכובע' },
  chain: { en: 'The chain', he: 'שלשלת הדורות' },
  chainSub: {
    en: 'From the Baal Shem Tov to the Rebbe, teacher to student. Choose a link to hear stories about him.',
    he: 'מהבעל שם טוב ועד הרבי, רב ותלמיד. בחרו חוליה ושמעו סיפורים עליו.',
  },
  also: { en: 'Also: chassidim and tzaddikim', he: 'ועוד: חסידים וצדיקים' },
  more: { en: 'More stories', he: 'עוד סיפורים' },
  tellers: { en: 'The storytellers', he: 'המספרים' },
  allTellers: { en: 'All storytellers', he: 'כל המספרים' },
  ways: { en: 'Other ways in', he: 'דרכים נוספות' },
  told: { en: 'Told in the middle of a class, found by AI', he: 'סופרו באמצע שיעור, ואותרו בבינה מלאכותית' },
};

/**
 * The hat: up to `per` stories per language, picked by a stable hash. A story is a stand-alone
 * recording or a story told in parts (`title_part`: #1, #2 … or Part 1, Part 2 … of one HM class, in order); it goes in as
 * one run (`data-ms-run`), so "Tell me a story" plays its parts through before the next story.
 */
function hat(ctx: SiteCtx, per: number, maxS: number, where: unknown): { rows: Row[]; run: Map<string, string> } {
  const stories: Row[][] = [];
  const from = ctx.filter(ctx.rows, where).filter((r) => !memoryOf(ctx, r));
  for (const l of ['yi', 'en', 'he'] as const) {
    const ok = (r: Row) => r.l === l && !!r.play && (r.duration_s ?? 0) > 60 && (r.duration_s ?? 1e9) < maxS;
    const by = new Map<string, Row[]>();
    for (const r of from) {
      if (r.l !== l) continue;
      const sp = storyPart(r);
      const k = sp ? `${r.units[0]?.uid ?? r.speaker_id ?? ''}|${sp.stem}` : r.id;
      by.set(k, [...(by.get(k) ?? []), r]);
    }
    const cand: Row[][] = [];
    for (const rows of by.values()) {
      const parts = [...rows].sort((a, b) => (storyPart(a)?.n ?? 0) - (storyPart(b)?.n ?? 0) || a.o - b.o);
      const first = parts[0] as Row;
      // A story starts at part 1: a later part without its part 1 here is left out.
      if ((storyPart(first)?.n ?? 1) !== 1) continue;
      if (!parts.every(ok)) continue;
      cand.push(parts);
    }
    stories.push(...cand.sort((a, b) => rand((a[0] as Row).id) - rand((b[0] as Row).id)).slice(0, per));
  }
  stories.sort((a, b) => rand(`h${(a[0] as Row).id}`) - rand(`h${(b[0] as Row).id}`));
  const run = new Map<string, string>();
  for (const st of stories) if (st.length > 1) for (const r of st) run.set(r.id, `s${(st[0] as Row).id}`);
  return { rows: stories.flat(), run };
}

/** A link of the chain drawn as an oval ring (inline SVG; the stroke follows --ms-chain). */
const RING = '<svg class="sp-ring" viewBox="0 0 40 64" aria-hidden="true" focusable="false"><path d="M20 4c9 0 14 6 14 14v28c0 9-5 14-14 14S6 55 6 46V18C6 9 11 4 20 4z" /></svg>';

const FIRE = `<svg class="sp-fire" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
<path class="f3" d="M60 12c6 18 30 30 30 58a30 30 0 0 1-60 0c0-14 8-22 12-30 2 10 8 14 12 14-4-14 0-30 6-42z"/>
<path class="f2" d="M60 46c4 10 18 18 18 34a18 18 0 0 1-36 0c0-8 5-13 7-17 2 6 5 8 8 8-2-9 0-18 3-25z"/>
<path class="f1" d="M60 72c2 6 9 10 9 18a9 9 0 0 1-18 0c0-5 4-9 9-18z"/>
<path class="logs" d="M22 104l76-14M98 104L22 90" /></svg>`;

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const out: string[] = [];
    const h = (p['hat'] ?? {}) as { per_lang?: number; max_s?: number; where?: unknown };
    const { rows: pool, run } = hat(ctx, h.per_lang ?? 20, h.max_s ?? 2400, h.where);
    const nStories = new Set(pool.map((r) => run.get(r.id) ?? r.id)).size;
    const hatList = pool.length ? `<ul class="ms-list" data-ms-list>${pool.map((r) => { const k = run.get(r.id); const li = rowHtml(ctx, r); return k ? li.replace(/^<li /, `<li data-ms-run="${esc(k)}" `) : li; }).join('')}</ul>` : '';

    // Hero: the fire, the name, and the one big button.
    out.push(`<header class="ms-hero sp-hero">${FIRE}<h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p>
<div class="sp-now" data-ms-queue data-ms-filterable>
<button type="button" class="ms-btn story-now" data-ms-shuffle><svg class="ms-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg> ${ctx.b(T.tell)}</button>
${langChips(ctx, ctx.rows)}
<p class="sp-now-note">${ctx.b(T.tellNote)}</p>
<details class="sp-hat"><summary>${ctx.b(T.hat)} <span class="ms-n">${nStories}</span></summary>${hatList}</details>
</div>
<p class="sp-total">${scopeLabel(ctx)}${storyStats(ctx, ctx.rows)}</p></header>`);

    if (p['continue'] !== false) out.push(`<section class="ms-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`);

    // The chain.
    const min = numParam(p, 'others_min', 3);
    const { main, more } = persons(ctx, min);
    const counts = new Map(main.map((w) => [w.sid, w.rows.length]));
    const aboutHref = (sid: string) => ctx.href('site:about', () => true, { person: ctx.sectionKey(sid) });
    const links = ((p['chain'] ?? []) as Link[]).map((l, i) => {
      const n = counts.get(l.sid) ?? 0;
      const href = n ? aboutHref(l.sid) : null;
      const inner = `<span class="sp-link-i" aria-hidden="true">${i + 1}</span><span class="sp-link-body"><span class="sp-link-name">${ctx.subjectHtml(l.sid)}</span>${l.years ? `<span class="sp-link-years">${ctx.b(l.years)}</span>` : ''}${l.note ? `<span class="sp-link-note">${ctx.b(l.note)}</span>` : ''}</span><span class="sp-link-n"><b>${n}</b> <span class="ui-en">stories</span><span class="ui-he" lang="he" dir="rtl">סיפורים</span></span>`;
      return `<li class="sp-link">${RING}${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
    });
    if (links.length) out.push(`<section class="sp-chain-wrap"><h2>${ctx.b(T.chain)}</h2><p class="ms-sub">${ctx.b(T.chainSub)}</p><ol class="sp-chain">${links.join('')}</ol></section>`);

    // Persons off the chain with a page of their own, then "more".
    const chainSids = new Set(((p['chain'] ?? []) as Link[]).map((l) => l.sid));
    const others = main.filter((w) => w.sid && !chainSids.has(w.sid) && !CHAIN.includes(w.sid));
    const moreHref = ctx.href('site:about', () => true, { person: MORE });
    if (others.length || more.length) {
      const items = others.map((w) => `<li><a class="sp-chip" href="${esc(aboutHref(w.sid as string) ?? '#')}">${ctx.subjectHtml(w.sid as string)} <span class="ms-n">${w.rows.length}</span></a></li>`);
      if (more.length && moreHref) items.push(`<li><a class="sp-chip sp-chip-more" href="${esc(moreHref)}">${ctx.b(T.more)} <span class="ms-n">${more.length}</span></a></li>`);
      out.push(`<section class="sp-also"><h2>${ctx.b(T.also)}</h2><ul class="sp-chips">${items.join('')}</ul></section>`);
    }

    // The tellers.
    const tp = (p['tellers'] ?? {}) as { href?: string; notes?: Record<string, Bilingual>; rebbe_href?: string; min?: number };
    const tellers = tellerRows(ctx.rows).filter(([k, rs]) => k !== 'none' && rs.length >= (tp.min ?? 10)).map(([k, rs]) => {
      const id = k === 'rebbe' ? null : (k as number);
      const href = id === null ? (tp.rebbe_href ? ctx.base + tp.rebbe_href : null) : ctx.href('site:tellers', () => true, { speaker: String(id) });
      const name = id === null ? ctx.b({ en: 'The Rebbe, in his own voice', he: 'הרבי, בקולו' }) : ctx.speakerHtml(id);
      const sub = id === null ? `<span class="sp-card-sub" dir="auto">${esc(collectionLabel(ctx, rs[0] as Row) ?? '')}</span>` : '';
      const note = tp.notes?.[String(id)] ? `<span class="sp-card-note">${ctx.b(tp.notes[String(id)])}</span>` : '';
      const inner = `<span class="sp-card-t">${name}</span>${sub}${note}<span class="sp-card-n">${storyStats(ctx, rs)}</span>`;
      return `<li class="sp-card">${href ? `<a href="${esc(href)}">${inner}</a>` : `<span>${inner}</span>`}</li>`;
    });
    if (tellers.length) {
      const all = tp.href ? ` <a class="ms-more" href="${esc(ctx.base + tp.href)}">${ctx.b(T.allTellers)} →</a>` : '';
      out.push(`<section class="sp-tellers"><h2>${ctx.b(T.tellers)}${all}</h2><ul class="sp-cards">${tellers.join('')}</ul></section>`);
    }

    // Zichronos of the Rebbe: a source of its own, under its own heading (modules/zichronos.ts).
    const z = zStories(ctx);
    const zHref = ctx.href('site:zichronos', () => true, {});
    if (z.length && zHref) {
      out.push(`<div class="sp-source-ways"><section class="sp-source"><h2>${ctx.b({ en: 'Zichronos of the Rebbe', he: 'זכרונות פון רבי׳ן' })}</h2><ul class="sp-cards"><li class="sp-card"><a href="${esc(zHref)}"><span class="sp-card-t">${ctx.b(tellerName(ctx))}</span><span class="sp-card-note">${ctx.b({ en: 'Stories of the Rebbe he saw and heard, through the year (from zichronos.app)', he: 'סיפורים על הרבי שראה ושמע, לאורך השנה (מתוך zichronos.app)' })}</span><span class="sp-card-n">${storyStats(ctx, z)}</span></a></li></ul></section>`);
    }

    // Doors.
    const doors = ((p['doors'] ?? []) as Door[]).map((d) => {
      let rows = ctx.filter(ctx.rows, d.where);
      if (d.max_s) rows = rows.filter((r) => r.duration_s !== null && r.duration_s < (d.max_s as number) && !memoryOf(ctx, r));
      if (d.memories) rows = rows.filter((r) => memoryOf(ctx, r));
      return `<li><a class="ms-door" href="${esc(ctx.base + d.href)}"><span class="ms-door-t">${ctx.b(d.label)}</span>${d.sub ? `<span class="ms-door-sub">${ctx.b(d.sub)}</span>` : ''}<span class="ms-door-n">${d.memories ? memStats(ctx, rows) : storyStats(ctx, rows)}</span></a></li>`;
    });
    // The stories AI found in the middle of classes are explore's, not recordings of this site.
    const { stories } = readStudyAids(ctx.model.dir);
    if (stories.told) {
      doors.push(`<li><a class="ms-door" href="https://${esc(ctx.model.site.sites.explore.host)}/stories/told"><span class="ms-door-t">${bi(...STUDY_PARTS.stories)}</span><span class="ms-door-sub">${ctx.b(T.told)}</span><span class="ms-door-n">${bi(`${num(stories.told)} stories · ${stories.tellers} teachers`, `${num(stories.told)} סיפורים · ${stories.tellers} מגידי שיעור`)}</span></a></li>`);
    }
    if (doors.length) out.push(`<section class="sp-ways"><h2>${ctx.b(T.ways)}</h2><nav class="ms-doors"><ul>${doors.join('')}</ul></nav></section>`);
    // The Zichronos card beside the doors (one row on a wide screen).
    if (z.length && zHref) out.push('</div>');
    return out.join('\n');
  },
};
export default home;
