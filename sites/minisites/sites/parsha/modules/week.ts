/**
 * parsha's home (`/parsha/`) and Yom Tov page (`/parsha/yom-tov/`).
 *
 * Home (`params.kind` absent): the "this week" box (the framework client reads
 * `/parsha/_/data/today.json`, written by site:reading, and brings in that week's issue,
 * so the whole page takes the week's chumash colour), the five books, and the Shabbosos of the
 * luach by Hebrew year: the diaspora reading, with Israel's where it differs.
 *
 * Yom Tov (`params.kind: "yom-tov"`): the Shabbosos on which a Yom Tov reading displaces the
 * parsha in either schedule, pointing to the `moadim` collection and to the next parsha.
 */
import type { Bilingual, Sid } from '@tlt/data/types';
import { esc, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/course/index';
import { CHUMASHIM, chumashLabel, civil, parshiyos, readingLink, rowsOf, weeks, type Week } from './_lib';

const T = {
  thisWeek: { en: 'This week', he: 'השבוע' },
  finding: { en: 'Finding this week’s parsha…', he: 'מחפש את פרשת השבוע…' },
  open: { en: 'Open this week’s parsha', he: 'לפרשת השבוע' },
  books: { en: 'The five books', he: 'חמשה חומשי תורה' },
  schedule: { en: 'Shabbos by Shabbos', he: 'משבת לשבת' },
  scheduleSub: { en: 'The reading outside Israel; where Israel reads differently, both are shown.', he: 'הקריאה בחוץ לארץ; כשבארץ ישראל קוראים פרשה אחרת, שתיהן מופיעות.' },
  israel: { en: 'Israel', he: 'ארץ ישראל' },
  yomTov: { en: 'Yom Tov', he: 'יום טוב' },
  all54: { en: 'All 54 parshiyos', he: 'כל נ״ד הפרשיות' },
  english: { en: 'Classes in English', he: 'שיעורים באנגלית' },
  parshiyos: { en: 'parshiyos', he: 'פרשיות' },
  ytTitle: { en: 'Yom Tov this Shabbos', he: 'שבת זו יום טוב' },
  ytSub: { en: 'When Yom Tov falls on Shabbos, the Torah reading is the festival’s and the weekly parsha waits a week. The festival’s maamarim and sichos are in the Moadim collection.', he: 'כשיום טוב חל בשבת קוראים בענין המועד, ופרשת השבוע נדחית לשבוע הבא. המאמרים והשיחות על המועד נמצאים באוסף המועדים.' },
  toMoadim: { en: 'Go to Moadim', he: 'לאוסף המועדים' },
  ytDates: { en: 'Yom Tov Shabbosos in this calendar', he: 'שבתות של יום טוב בלוח זה' },
  outside: { en: 'Outside Israel', he: 'בחוץ לארץ' },
  inIsrael: { en: 'In Israel', he: 'בארץ ישראל' },
  then: { en: 'Next week', he: 'בשבוע הבא' },
} satisfies Record<string, Bilingual>;

function reading(ctx: SiteCtx, l: Sid[]): string {
  return l.length ? readingLink(ctx, l) : `<span class="pl-yt">${ctx.b(T.yomTov)}</span>`;
}

function weekRow(ctx: SiteCtx, w: Week): string {
  const differs = w.dia.join('|') !== w.il.join('|');
  const il = differs ? `<span class="pl-il">${ctx.b(T.israel)}: ${reading(ctx, w.il)}</span>` : '';
  return `<li id="w${esc(w.d)}"${differs ? ' class="pl-differs"' : ''}><span class="pl-date"><span class="pl-hd" dir="auto">${ctx.b(w.hd)}</span> <span class="pl-civil" dir="ltr">${esc(civil(w.d))}</span></span><span class="pl-r">${reading(ctx, w.dia)}${il}</span></li>`;
}

function schedule(ctx: SiteCtx): string {
  const byYear = new Map<number, Week[]>();
  for (const w of weeks(ctx)) byYear.set(w.hy, [...(byYear.get(w.hy) ?? []), w]);
  // Every year closed, two to a row (this week's reading is in the box above; check:heights).
  const years = [...byYear.entries()].map(([hy, ws]) =>
    `<details class="ms-group pl-year"><summary><span class="ms-group-t"><span class="ui-en">${hy}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(hy)}</span></span><span class="ms-n">${num(ws.length)}</span></summary><ol class="pl-weeks">${ws.map((w) => weekRow(ctx, w)).join('')}</ol></details>`).join('');
  return `<section class="pl-schedule"><h2>${ctx.b(T.schedule)}</h2><p class="pl-band-sub">${ctx.b(T.scheduleSub)}</p><div class="ms-secs-grid">${years}</div></section>`;
}

function books(ctx: SiteCtx): string {
  const items = CHUMASHIM.map((c) => {
    const ps = parshiyos(ctx).filter((p) => p.chumash === c);
    const seen = new Set<string>();
    for (const p of ps) for (const r of rowsOf(ctx, p.sid)) seen.add(r.id);
    return `<li data-ch="${c}"><a href="${esc(`${ctx.base}/sefer/${c}/`)}"><span class="pl-book-h">${chumashLabel(ctx, c)}</span><span class="pl-book-n">${num(ps.length)} ${ctx.b(T.parshiyos)} · ${num(seen.size)} ${ctx.t('recordings')}</span></a></li>`;
  }).join('');
  return `<section class="pl-books"><h2>${ctx.b(T.books)}</h2><ul class="pl-book-list">${items}</ul><p class="pl-more"><a class="ms-btn" href="${esc(`${ctx.base}/all/`)}">${ctx.b(T.all54)}</a> <a class="ms-btn" href="${esc(`${ctx.base}/english/`)}">${ctx.b(T.english)}</a></p></section>`;
}

function home(ctx: SiteCtx): string {
  const box = `<section class="pl-thisweek" aria-label="${esc(T.thisWeek.en)}"><p class="pl-eyebrow pl-eyebrow-week">${ctx.b(T.thisWeek)}</p><div class="ms-today" data-ms-today="${esc(`${ctx.base}/_/data/today.json`)}"><p class="ms-today-wait">${ctx.b(T.finding)}</p><p><a class="ms-btn ms-btn-big" href="${esc(`${ctx.base}/today`)}">${ctx.b(T.open)}</a></p></div></section>`;
  return `${box}${books(ctx)}${schedule(ctx)}`;
}

function yomTov(ctx: SiteCtx): string {
  const ws = weeks(ctx);
  const rows = ws.map((w, i) => ({ w, i })).filter(({ w }) => !w.dia.length || !w.il.length).map(({ w, i }) => {
    const nx = ws[i + 1];
    const next = nx ? `<span class="pl-next">${ctx.b(T.then)}: ${reading(ctx, nx.dia)}</span>` : '';
    return `<tr id="w${esc(w.d)}"><th scope="row"><span class="pl-hd" dir="auto">${ctx.b(w.hd)}</span><span class="pl-civil" dir="ltr">${esc(civil(w.d))}</span></th><td><span class="pl-sched">${ctx.b(T.outside)}: ${reading(ctx, w.dia)}</span><span class="pl-sched">${ctx.b(T.inIsrael)}: ${reading(ctx, w.il)}</span>${next}</td></tr>`;
  }).join('');
  return `<div class="pl-issue pl-issue-yt" data-ms-today-content>
<header class="pl-mast"><p class="pl-eyebrow">${ctx.b({ en: 'Parshas HaShavua', he: 'פרשת השבוע' })}</p><h1 class="masthead" lang="he" dir="rtl">יום טוב</h1><p class="pl-translit">${ctx.b(T.ytTitle)}</p></header>
<p class="pl-yt-text">${ctx.b(T.ytSub)}</p>
<p><a class="ms-btn ms-btn-big" href="/moadim/">${ctx.b(T.toMoadim)} <span aria-hidden="true">→</span></a></p>
<aside class="pl-when"><h2 class="pl-when-h">${ctx.b(T.ytDates)}</h2><table class="pl-when-t"><tbody>${rows}</tbody></table></aside>
</div>`;
}

const week: ModuleDef = {
  name: 'site:week',
  pages(route) {
    const yt = route.params?.['kind'] === 'yom-tov';
    return [{ path: route.path, vars: {}, title: route.title ?? (yt ? { en: 'Yom Tov', he: 'יום טוב' } : { en: 'This week', he: 'השבוע' }), data: yt }];
  },
  render(page, _route, ctx) {
    if (page.data === true) return yomTov(ctx);
    return home(ctx);
  },
};
export default week;
