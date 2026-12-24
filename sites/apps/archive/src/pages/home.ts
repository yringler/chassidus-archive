/**
 * `/`: the six ways in with counts, today's date and parsha (filled by A3's today.js;
 * without JavaScript the block shows the two index links), the largest speakers and works.
 * A1 (concept-static.md#home-).
 */
import { sourceList } from '@tlt/data/sources';
import { isRebbe, type Sid } from '@tlt/data/types';
import { definePage, type Model } from '../build/contract';
import { jsonScript } from '../build/html';
import { S, TANYA_PART } from '../build/strings';
import { tot } from './a2/list';
import { rebbeBlock } from './speakers';

const TOP = 12;

/**
 * For A3's today.js: every sid the luach can name (dates, named days, parshiyos, daily-learning
 * sections) that has recordings, as `[path, label_he, label_en, recordings]` (`tot`: the count the
 * subject's page heads with, so a count next to the link counts what it opens). Every chapter a
 * Tanya portion covers (`learning.tanya.sids`: a portion can span two), not only the first.
 */
/** today.js's words for the Tanya rows, per interface language (`Words` there). */
function todayWords(): Record<'en' | 'he', Record<string, string>> {
  const w: Record<string, readonly [string, string]> = {
    p: ['Tanya Yomi, today’s portion', 'תניא יומי, השיעור של היום'],
    c: ['classes', 'שיעורים'],
    w: ['The whole chapter', 'הפרק כולו'],
    // Daily portion rows are not in the chapter's own count (data-layer.md "Tanya Yomi portions").
    a: ['classes on the whole chapter', 'שיעורים על הפרק כולו'],
    ...TANYA_PART,
  };
  const pick = (k: 0 | 1) => Object.fromEntries(Object.entries(w).map(([key, v]) => [key, v[k]]));
  return { en: pick(0), he: pick(1) };
}

function todaySids(model: Model): Record<Sid, [string, string | null, string | null, number]> {
  const want = new Set<Sid>();
  const tanya = new Set<Sid>();
  for (const d of model.luach.days) {
    for (const s of [d.cal, ...d.named, ...d.parsha, ...d.parsha_il]) want.add(s);
    for (const s of d.learning.tanya?.sids ?? []) want.add(s), tanya.add(s);
    // The Rambam rows link only the first chapter: the rest would only grow the page.
    for (const r of [d.learning.rambam1, d.learning.rambam3]) if (r?.sids[0]) want.add(r.sids[0]);
  }
  const out: Record<Sid, [string, string | null, string | null, number]> = {};
  for (const sid of [...want].sort()) {
    const s = model.subject(sid);
    if (!s || s.recordings <= 0) continue;
    // A Tanya chapter is named with its part of the book ("Likkutei Amarim · Chapter 4"): the
    // chapter's own label ("Chapter 4") does not say which part. Two labels joined, nothing parsed.
    const w = tanya.has(sid) ? model.subject(s.parent) : undefined;
    const pre = (l: string | null | undefined) => (w && w.facet === 'work' && w.sid !== 'work:tanya' && l ? `${l} · ` : '');
    out[sid] = [s.path, s.label_he && pre(w?.label_he) + s.label_he, s.label_en && pre(w?.label_en ?? w?.label_he) + s.label_en, tot(s)];
  }
  return out;
}

export default definePage<null>({
  routes: () => [{ path: '/', data: null }],
  render: (route, model, ctx) => {
    const c = model.manifest.counts;
    const f = c.by_facet;
    // Maamarim and sichos only: HM leaf categories and mis-parsed labels are pieces in the data too.
    const pieces = model.facetSubjects('piece').filter((i) => {
      const k = model.piece(model.subjects[i]!.sid)?.kind;
      return k === undefined || k === 'maamar' || k === 'sicha';
    }).length;
    const entry = (key: keyof typeof S, href: string, n: string, he: string, en: string) =>
      `<li class="tlt-card"><h2><a href="${href}">${ctx.ui(...S[key])}</a></h2><p>${ctx.ui(en, he)}</p></li>`;
    const speakers = model.speakers.filter((s) => !isRebbe(s)).sort((a, b) => tot(b) - tot(a) || a.id - b.id).slice(0, TOP);
    const works = model
      .facetSubjects('work')
      .map((i) => model.subjects[i]!)
      .sort((a, b) => tot(b) - tot(a) || a.i - b.i)
      .slice(0, TOP);
    const name = model.site.sites.home.name;
    const main =
      `<h1>${ctx.ui(ctx.esc(name.en), ctx.esc(name.he))}</h1>` +
      `<p class="lede">${ctx.ui(
        `${ctx.count(c.headline?.recordings ?? c.recordings)} recorded shiurim in Chassidus from ${ctx.esc(sourceList(c.by_src).en)}, ${ctx.count(Math.round(c.headline?.hours ?? c.hours))} hours in all.`,
        `${ctx.count(c.headline?.recordings ?? c.recordings)} שיעורים מוקלטים בחסידות ${ctx.esc(sourceList(c.by_src, { hePrefix: 'מ' }).he)}, ${ctx.count(Math.round(c.headline?.hours ?? c.hours))} שעות בסך הכל.`,
      )}</p>` +
      `<section id="today" class="today" aria-labelledby="today-h"><h2 id="today-h">${ctx.ui('Today', 'היום')}</h2>` +
      `<div data-today><p data-today-body><a href="/calendar">${ctx.ui('The calendar', 'לוח השנה')}</a> · <a href="/parsha">${ctx.ui('The parshiyos', 'הפרשיות')}</a></p></div>` +
      `<script type="application/json" id="today-sids">${jsonScript(todaySids(model))}</script>` +
      `<script type="application/json" id="today-l">${jsonScript(todayWords())}</script></section>` +
      `<ul class="entry">` +
      entry('speakers', '/speakers', '', `${ctx.count(c.speakers)} מגידי שיעור`, `${ctx.count(c.speakers)} speakers`) +
      entry('seforim', '/seforim', '', `${f.rebbe} רבותינו, ${ctx.count(f.work)} ספרים, ${ctx.count(f.section)} פרקים, ${ctx.count(pieces)} מאמרים ושיחות`, `${f.rebbe} rebbes, ${ctx.count(f.work)} works, ${ctx.count(f.section)} sections, ${ctx.count(pieces)} maamarim and sichos`) +
      entry('calendar', '/calendar', '', `${ctx.count(f.calendar)} ימים ומועדים, ${f.parsha} פרשיות`, `${ctx.count(f.calendar)} dates and days, ${f.parsha} parshiyos`) +
      entry('topics', '/topics', '', `${ctx.count(f.topic + f.tag)} נושאים, ${f.person} אישים, ${f.genre} סוגים, ${f.year} שנים`, `${ctx.count(f.topic + f.tag)} topics, ${f.person} people, ${f.genre} genres, ${f.year} years`) +
      entry('series', '/series', '', `${ctx.count(c.series)} סדרות, ${c.teacher_folders} תיקיות בארכיוני המגידים`, `${ctx.count(c.series)} series, ${c.teacher_folders} teacher-archive folders`) +
      entry('sources', '/sources', '', 'העצים של היכל מנחם ואוצר החסידות, ושאר המקורות', 'The Heichal Menachem and Otzer HaChassidus trees, and the other sources') +
      `</ul>` +
      rebbeBlock(ctx, model) +
      `<div class="cols">` +
      `<section><h2 id="top-sp">${ctx.ui('Speakers with the most recordings', 'מגידי השיעור עם הכי הרבה הקלטות')}</h2><ol class="ranked">` +
      speakers.map((s) => `<li>${ctx.link(s)} <span class="count">${ctx.count(tot(s))}</span></li>`).join('') +
      `</ol><p class="more"><a href="/speakers">${ctx.ui('All speakers', 'כל מגידי השיעור')}</a></p></section>` +
      `<section><h2 id="top-w">${ctx.ui('Works with the most recordings', 'הספרים עם הכי הרבה הקלטות')}</h2><ol class="ranked">` +
      works.map((s) => `<li>${ctx.link(s)} <span class="count">${ctx.count(tot(s))}</span></li>`).join('') +
      `</ol><p class="more"><a href="/seforim">${ctx.ui('All seforim', 'כל הספרים')}</a></p></section>` +
      `</div>`;
    return ctx.layout({ title: name.en, path: route.path, main, description: `${name.en}: ${c.recordings} recordings`, bodyClass: 'page-home' });
  },
});
