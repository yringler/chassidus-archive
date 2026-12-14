/**
 * `/sources/zichronos/…`: the hub of zichronos.app, *Zichronos of the Rebbe* (stories and insights
 * of the Rebbe told by Rabbi Michoel A. Seligson; pipeline d1-11), in the source's own arrangement
 * (concept-static.md#zichronos). Helpers and the counting rules: `a2/zichronos.ts`.
 *
 * - `/sources/zichronos`: what the source is, its ways in with their counts, the Rebbe's voice.
 * - `/sources/zichronos/year`: Through the year, the site's months as a year grid of days.
 * - `/sources/zichronos/year/<month>`: one month, a group per day; a recording in parts shows its
 *   parts (and the pieces posted on their own) in a closed fold under its row; pieces placed on a
 *   day whose full recording is not there are listed under "Also inside a longer recording".
 * - `/sources/zichronos/{full,short,hebrew}`: the listed recordings with no place in the year, in
 *   the site's order, in closed runs of 25 (nothing in the data splits them further).
 * - `/sources/zichronos/subjects`: Rabbi Seligson's index (237 subjects) by kind;
 *   `/sources/zichronos/subjects/<key>`: one subject's references with the index's labels.
 */
import { SELIGSON_SPEAKER_ID, type Ordinal, type ZichronosSubject } from '@tlt/data/types';
import { definePage, type Crumb, type Ctx, type Model } from '../build/contract';
import { S } from '../build/strings';
import { lede, nRecordings, orderedChunks, section } from './a2/list';
import { dayText, type Entry, expandAll, monthGrid, type Sec, sectionIndex, secs, sibs, yearCalGrid } from './a2/secs';
import {
  dayHref,
  dayId,
  dayLabel,
  HUB,
  hubRow,
  KIND_NAMES,
  KIND_ORDER,
  LISTING_NAMES,
  LISTING_PAGES,
  type ListingPage,
  numberLead,
  refCount,
  SITE_URL,
  SUBJECTS,
  subjectPath,
  subjectsByKind,
  YEAR,
  waysIn,
  zichronos,
} from './a2/zichronos';

type Data =
  | { k: 'hub' }
  | { k: 'year' }
  | { k: 'month'; key: string }
  | { k: 'listing'; listing: ListingPage }
  | { k: 'subjects' }
  | { k: 'subject'; key: number };

const NAME: readonly [string, string] = ['Zichronos of the Rebbe', 'זכרונות פון רבי׳ן'];
const INDEX_NAME: readonly [string, string] = ['Rabbi Seligson’s index', 'המפתח של הרב זעליגסאן'];
const YEAR_NAME: readonly [string, string] = ['Through the year', 'במעגל השנה'];
const LISTING_ABOUT: Readonly<Record<ListingPage, readonly [string, string]>> = {
  full: ['The full-length recordings of zichronos.app (15 minutes or more, or in parts)', 'ההקלטות המלאות של zichronos.app (15 דקות ומעלה, או בחלקים)'],
  short: ['The short clips of zichronos.app', 'הקטעים הקצרים של zichronos.app'],
  hebrew: ['The recordings of zichronos.app’s Hebrew series', 'ההקלטות של הסדרה בעברית ב־zichronos.app'],
};

const crumbs = (ctx: Ctx, ...rest: Crumb[]): Crumb[] => [
  { label: ctx.ui(...S.sources), href: '/sources', name: S.sources[0] },
  ...(rest.length ? [{ label: ctx.ui(...NAME), href: HUB, name: NAME[0] }, ...rest] : [{ label: ctx.ui(...NAME), name: NAME[0] }]),
];

const rows = (ctx: Ctx, model: Model, list: readonly Ordinal[]): string => `<ol class="recs">${list.map((o) => hubRow(ctx, model, o)).join('')}</ol>`;

const seligson = (ctx: Ctx, model: Model): string => {
  const sp = model.speaker(SELIGSON_SPEAKER_ID);
  return sp ? ctx.link(sp) : ctx.ui('Rabbi Michoel A. Seligson', 'הרב מיכאל א. זעליגסאן');
};

function hub(model: Model, ctx: Ctx, path: string): string {
  const z = zichronos(model);
  const months = z.months.length
    ? `<ul class="chips">${z.months.map((m) => `<li><a class="chip" href="${m.path}">${ctx.text(m.name)} <span class="count">${ctx.count(m.n)}</span></a></li>`).join('')}</ul>`
    : '';
  const main =
    `<h1>${ctx.ui(...NAME)}</h1>` +
    lede(ctx, [ctx.ui('zichronos.app', 'zichronos.app'), seligson(ctx, model), nRecordings(ctx, z.counted.length), z.hours > 0 && ctx.hours(z.hours)]) +
    `<p class="intro">${ctx.ui(
      'Stories and insights of the Rebbe, told by Rabbi Michoel A. Seligson and arranged by him around the year. Here they are in his own arrangement: by the day of the year, by his index of subjects, and the rest by length. Each recording counts once; a story also posted on its own is shown inside its full recording.',
      'סיפורים ותובנות על הרבי, בסיפורו של הרב מיכאל א. זעליגסאן, מסודרים על ידו לפי מעגל השנה. כאן הם בסידור שלו: לפי היום בשנה, לפי מפתח הנושאים שלו, והשאר לפי אורך. כל הקלטה נספרת פעם אחת; סיפור שפורסם גם בנפרד מופיע בתוך ההקלטה המלאה שלו.',
    )} <a href="${SITE_URL}" rel="noopener external">${ctx.ui('The source site', 'אתר המקור')}</a></p>` +
    section(ctx.ui('Ways in', 'דרכי כניסה'), waysIn(ctx, model)) +
    section(`<a href="${YEAR}">${ctx.ui(...YEAR_NAME)}</a>`, months) +
    (z.voice.length
      ? `<section id="voice"><h2>${ctx.ui('The Rebbe’s own voice', 'קולו של הרבי')} <span class="count">${ctx.count(z.voice.length)}</span></h2>${rows(ctx, model, z.voice)}</section>`
      : '') +
    (z.unlisted.length
      ? `<section id="unlisted"><h2>${ctx.ui('Not listed on zichronos.app on its own', 'אינו מופיע בנפרד ב־zichronos.app')} <span class="count">${ctx.count(z.unlisted.length)}</span></h2>${rows(ctx, model, z.unlisted)}</section>`
      : '');
  return ctx.layout({
    title: NAME[0],
    path,
    main,
    crumbs: crumbs(ctx),
    description: 'Zichronos of the Rebbe (zichronos.app): stories of the Rebbe told by Rabbi Michoel A. Seligson, by the day of the year and by subject.',
    explore: '/browse?src=zichronos',
    bodyClass: 'page-zichronos',
  });
}

function yearPage(model: Model, ctx: Ctx, path: string): string {
  const z = zichronos(model);
  const grid = yearCalGrid(
    ctx,
    z.months.map((m) => ({
      label: ctx.text(m.name),
      n: m.n,
      href: m.path,
      days: new Map(m.days.filter((d) => d.day !== null && d.rows.length).map((d) => [d.day!, { n: d.rows.length, href: dayHref(m, d), name: dayLabel(ctx, model, d, m), text: dayText(ctx, d.day!) }])),
    })),
    { label: 'The year, by day' },
  );
  const main =
    `<h1>${ctx.ui(...YEAR_NAME)}</h1>` +
    lede(ctx, [ctx.ui(...NAME), nRecordings(ctx, z.inYear), ctx.ui(`${z.months.length} months`, `${z.months.length} חודשים`)]) +
    `<p class="intro">${ctx.ui(
      'The day of the Jewish year zichronos.app files each recording under. A month opens its days; a recording filed under the month as a whole is listed first on the month’s page. The number in a day is its recordings.',
      'היום בשנה שתחתיו zichronos.app מתייק כל הקלטה. חודש פותח את ימיו; הקלטה שתויקה תחת החודש כולו מופיעה ראשונה בדף החודש. המספר שביום הוא מספר ההקלטות.',
    )}</p>` +
    grid;
  return ctx.layout({ title: `${YEAR_NAME[0]} · ${NAME[0]}`, path, main, crumbs: crumbs(ctx, { label: ctx.ui(...YEAR_NAME), name: YEAR_NAME[0] }), explore: '/today', bodyClass: 'page-zichronos' });
}

function monthPage(model: Model, ctx: Ctx, path: string, key: string): string {
  const z = zichronos(model);
  const k = z.months.findIndex((m) => m.key === key);
  const m = z.months[k]!;
  const prev = z.months[k - 1];
  const next = z.months[k + 1];
  const groups: Sec[] = m.days.map((d) => {
    const inside = d.inside.length
      ? `<p class="sub-h">${ctx.ui('Also inside a longer recording', 'גם בתוך הקלטה ארוכה יותר')}</p><ul class="z-also">${d.inside
          .map((o) => {
            const p = model.rows[o]!;
            const po = p.zichronos!.piece_of!;
            const full = model.recording(po.id);
            return (
              `<li><a href="/r/${ctx.esc(p.id)}">${ctx.label(p)}</a>` +
              (full
                ? ` <span class="rec-meta">${ctx.ui('in', 'בתוך')} <a href="/r/${ctx.esc(full.id)}${po.at_sec ? `?t=${po.at_sec}` : ''}">${ctx.label(full)}</a>${po.at_sec !== null ? ` ${ctx.ui('at', 'בדקה')} <bdi dir="ltr">${ctx.duration(po.at_sec) || '0:00'}</bdi>` : ''}</span>`
                : '') +
              `</li>`
            );
          })
          .join('')}</ul>`
      : '';
    return {
      id: dayId(d.order),
      label: dayLabel(ctx, model, d, m),
      n: d.rows.length,
      ...(d.rows.length ? {} : { meta: ctx.ui(`${d.inside.length} inside longer recordings`, `${d.inside.length} בתוך הקלטות ארוכות`) }),
      body: (d.rows.length ? rows(ctx, model, d.rows) : '') + inside,
    };
  });
  const nRows = m.days.reduce((s, d) => s + d.rows.length + d.inside.length, 0);
  const closed = nRows * 33 + groups.length * 60 > 800 && nRows > 12;
  // On a closed page a day of one or two recordings stays open (a closed line would hide as much as it
  // shows), in order, while the page stays inside two screens (the check:consumable weight model).
  if (closed) {
    let budget = 1500 - (450 + 150 + 4 * 28 + groups.length * 44);
    m.days.forEach((d, k) => {
      const w = d.rows.length * 33 + d.inside.length * 24 + d.rows.filter((o) => model.rows[o]!.zichronos!.installments.length).length * 44 + (d.inside.length ? 40 : 0);
      if (d.rows.length + d.inside.length <= 2 && w <= budget) {
        groups[k]!.open = true;
        budget -= w;
      }
    });
  }
  const cells = new Map(m.days.filter((d) => d.day !== null).map((d) => [d.day!, { n: d.rows.length || d.inside.length, href: `#${dayId(d.order)}`, name: dayLabel(ctx, model, d, m), text: dayText(ctx, d.day!) }]));
  const other: Entry[] = m.days.filter((d) => d.day === null).map((d) => ({ href: `#${dayId(d.order)}`, label: dayLabel(ctx, model, d, m), n: d.rows.length || d.inside.length }));
  const cal = model.subject(m.cal ?? undefined);
  const main =
    `<h1>${ctx.text(m.name)}</h1>` +
    lede(ctx, [`<a href="${YEAR}">${ctx.ui(...YEAR_NAME)}</a>`, nRecordings(ctx, m.n), cal ? `${ctx.ui('In the calendar of every speaker', 'בלוח השנה של כל מגידי השיעור')}: ${ctx.link(cal)}` : '']) +
    sibs(ctx, {
      label: 'Months',
      prev: prev ? { href: prev.path, label: ctx.text(prev.name) } : null,
      next: next ? { href: next.path, label: ctx.text(next.name) } : null,
      at: [k + 1, z.months.length],
    }) +
    (cells.size ? monthGrid(ctx, { label: m.name, days: cells }) : '') +
    (other.length ? sectionIndex(ctx, other, { head: ctx.ui('Also', 'עוד'), id: 'secs-h2' }) : '') +
    (closed ? `<p class="sec-bar">${expandAll(ctx)}</p>` : '') + `<div class="groups">${secs(ctx, groups, { closed })}</div>`;
  return ctx.layout({
    title: `${m.name} · ${NAME[0]}`,
    path,
    main,
    crumbs: crumbs(ctx, { label: ctx.ui(...YEAR_NAME), href: YEAR, name: YEAR_NAME[0] }, { label: ctx.text(m.name), name: m.name }),
    explore: '/today',
    bodyClass: 'page-zichronos',
  });
}

function listingPage(model: Model, ctx: Ctx, path: string, listing: ListingPage): string {
  const z = zichronos(model);
  const list = z.rest[listing];
  const inYear = z.months.reduce((s, m) => s + m.days.reduce((t, d) => t + d.rows.filter((o) => model.rows[o]!.zichronos!.listing === listing).length, 0), 0);
  const main =
    `<h1>${ctx.ui(...LISTING_NAMES[listing])}</h1>` +
    lede(ctx, [ctx.ui(...NAME), nRecordings(ctx, list.length)]) +
    `<p class="intro">${ctx.ui(
      `${LISTING_ABOUT[listing][0]} not filed under a day of the year, in the site’s order (latest posted first). Nothing in the data divides them further, so they are shown in runs of 25.${inYear ? ` ${inYear} more are filed under a day:` : ''}`,
      `${LISTING_ABOUT[listing][1]} שאינם מתויקים תחת יום בשנה, בסדר האתר (האחרונים שפורסמו קודם). אין בנתונים חלוקה נוספת שלהם, ולכן הם מוצגים בקבוצות של 25.${inYear ? ` עוד ${inYear} מתויקים תחת יום:` : ''}`,
    )}${inYear ? ` <a href="${YEAR}">${ctx.ui(...YEAR_NAME)}</a>` : ''}</p>` +
    `<section><h2>${ctx.ui('Recordings', 'הקלטות')}</h2>${orderedChunks(ctx, model, list, { row: (o) => ({ lead: numberLead(ctx, model.rows[o]!), speaker: model.rows[o]!.speaker_id !== SELIGSON_SPEAKER_ID }) })}</section>`;
  return ctx.layout({
    title: `${LISTING_NAMES[listing][0]} · ${NAME[0]}`,
    path,
    main,
    crumbs: crumbs(ctx, { label: ctx.ui(...LISTING_NAMES[listing]), name: LISTING_NAMES[listing][0] }),
    explore: '/browse?src=zichronos',
    bodyClass: 'page-zichronos',
  });
}

const subjectChip = (ctx: Ctx, s: ZichronosSubject): string => `<li><a href="${subjectPath(s)}">${ctx.text(s.name, 'en')}</a> <span class="count">${ctx.count(refCount(s))}</span></li>`;

function subjectsPage(model: Model, ctx: Ctx, path: string): string {
  const by = subjectsByKind(model);
  const groups: Sec[] = KIND_ORDER.filter((k) => by.get(k)!.length).map((k) => {
    const l = by.get(k)!;
    return { id: `k-${k}`, label: ctx.ui(...KIND_NAMES[k]), n: l.length, meta: ctx.ui(`${l.length} subjects`, `${l.length} נושאים`), body: `<ul class="chips">${l.map((s) => subjectChip(ctx, s)).join('')}</ul>`, open: l.length <= 30 };
  });
  const main =
    `<h1>${ctx.ui(...INDEX_NAME)}</h1>` +
    lede(ctx, [ctx.ui(...NAME), ctx.ui(`${model.zichronosSubjects.length} subjects`, `${model.zichronosSubjects.length} נושאים`)]) +
    `<p class="intro">${ctx.ui(
      'The subject index of zichronos.app, as Rabbi Seligson made it. Each subject opens the recordings he filed under it, with his note on each. The number is its recordings. Dates, festivals and months are in the order of the year; the kinds are read from the subjects’ names by the data pipeline.',
      'מפתח הנושאים של zichronos.app, כפי שהרב זעליגסאן ערך אותו. כל נושא פותח את ההקלטות שתייק תחתיו, עם ההערה שלו על כל אחת. המספר הוא מספר ההקלטות. תאריכים, חגים וחודשים לפי סדר השנה; הסוגים נקראו משמות הנושאים בצנרת הנתונים.',
    )}</p>` +
    sectionIndex(ctx, groups.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { all: true }) +
    `<div class="groups">${secs(ctx, groups, { closed: true, level: 2 })}</div>`;
  return ctx.layout({ title: `${INDEX_NAME[0]} · ${NAME[0]}`, path, main, crumbs: crumbs(ctx, { label: ctx.ui(...INDEX_NAME), name: INDEX_NAME[0] }), explore: '/browse?src=zichronos', bodyClass: 'page-zichronos' });
}

function subjectPage(model: Model, ctx: Ctx, path: string, key: number): string {
  const z = zichronos(model);
  const s = z.subject.get(key)!;
  const kind = subjectsByKind(model).get(s.kind)!;
  const k = kind.indexOf(s);
  const prev = kind[k - 1];
  const next = kind[k + 1];
  const links = [...s.cal, ...s.year, ...(s.topics ?? [])].map((sid) => model.subject(sid)).filter((x): x is NonNullable<typeof x> => !!x && x.recordings > 0);
  const refs = s.refs
    .map((ref) => {
      const r = model.rows[ref.o];
      if (!r) return '';
      const lead = numberLead(ctx, r) + (ref.label ? ` <span class="z-label">${ctx.text(ref.label, 'en')}</span>` : '');
      return ctx.recordingRow(r, { lead, speaker: r.speaker_id !== SELIGSON_SPEAKER_ID });
    })
    .join('');
  const main =
    `<h1>${ctx.text(s.name, 'en')}</h1>` +
    lede(ctx, [`<a href="${SUBJECTS}">${ctx.ui(...INDEX_NAME)}</a>`, ctx.ui(...KIND_NAMES[s.kind]), nRecordings(ctx, refCount(s))]) +
    sibs(ctx, {
      label: 'Subjects',
      prev: prev ? { href: subjectPath(prev), label: ctx.text(prev.name, 'en') } : null,
      next: next ? { href: subjectPath(next), label: ctx.text(next.name, 'en') } : null,
      at: [k + 1, kind.length],
    }) +
    (links.length ? `<p>${ctx.ui('Every speaker in the archive on this', 'כל מגידי השיעור בארכיון על זה')}: ${links.map((x) => ctx.link(x)).join(', ')}</p>` : '') +
    `<section><h2>${ctx.ui('Recordings', 'הקלטות')} <span class="count">${ctx.count(s.refs.length)}</span></h2>` +
    `<p class="count">${ctx.ui('In the index’s order, each with the number and the note the index gives it.', 'לפי סדר המפתח, כל אחת עם המספר וההערה שבמפתח.')}</p>` +
    `<ol class="recs">${refs}</ol></section>`;
  return ctx.layout({
    title: `${s.name} · ${INDEX_NAME[0]}`,
    path,
    main,
    crumbs: crumbs(ctx, { label: ctx.ui(...INDEX_NAME), href: SUBJECTS, name: INDEX_NAME[0] }, { label: ctx.text(s.name, 'en'), name: s.name }),
    explore: '/browse?src=zichronos',
    bodyClass: 'page-zichronos',
  });
}

/** The routes of the hub (none when the build has no zichronos rows). */
export function zichronosRoutes(model: Model): { path: string; data: Data }[] {
  const z = zichronos(model);
  if (!z.all.length) return [];
  return [
    { path: HUB, data: { k: 'hub' } },
    ...(z.months.length ? [{ path: YEAR, data: { k: 'year' } as Data }] : []),
    ...z.months.map((m) => ({ path: m.path, data: { k: 'month', key: m.key } as Data })),
    ...LISTING_PAGES.filter((k) => z.rest[k].length).map((k) => ({ path: `${HUB}/${k}`, data: { k: 'listing', listing: k } as Data })),
    ...(z.subjects.length ? [{ path: SUBJECTS, data: { k: 'subjects' } as Data }] : []),
    ...z.subjects.map((s) => ({ path: subjectPath(s), data: { k: 'subject', key: s.key } as Data })),
  ];
}

export function renderZichronos(model: Model, ctx: Ctx, path: string, d: Data): string {
  switch (d.k) {
    case 'hub':
      return hub(model, ctx, path);
    case 'year':
      return yearPage(model, ctx, path);
    case 'month':
      return monthPage(model, ctx, path, d.key);
    case 'listing':
      return listingPage(model, ctx, path, d.listing);
    case 'subjects':
      return subjectsPage(model, ctx, path);
    case 'subject':
      return subjectPage(model, ctx, path, d.key);
  }
}

export default definePage<Data>({
  routes: zichronosRoutes,
  render: (route, model, ctx) => renderZichronos(model, ctx, route.path, route.data),
});

