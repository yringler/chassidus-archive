/**
 * zichronos.app ("Zichronos of the Rebbe", pipeline d1-11) in the archive: the shared lookups and
 * blocks of the source hub (`pages/zichronos.ts`), the recording page, the calendar and the speaker
 * page. Everything here reads fields (`RecordingDetail.zichronos`, `sources/zichronos-subjects.json`,
 * the index `dup` / `pc` columns); no title or description is read for structure.
 *
 * - **Counted** rows are those of the headline totals (data-layer.md#totals): not a copy (`dup`), not a
 *   piece (`pc`). 493 in the capture of 2026-12-14: the 492 the site lists and one unlisted row.
 * - **Through the year** holds the counted rows the site lists (`full`, `short`, `hebrew`) that have a
 *   `year_place`, by the site's month (`month_order`) and day (`day_order`).
 * - The listing pages hold the counted listed rows **without** a `year_place`, so that each counted
 *   recording has exactly one place in the hub's hierarchy (no list holds what a narrower page holds).
 * - A piece (`listing` `in_full`) is shown under its full recording (`installments[].pieces`).
 */
import { SELIGSON_SPEAKER_ID, type Ordinal, type RecordingDetail, type Sid, type ZichronosInstallment, type ZichronosListing, type ZichronosSubject, type ZichronosSubjectKind } from '@tlt/data/types';
import type { Crumb, Ctx, Model } from '../../build/contract';

export const HUB = '/sources/zichronos';
export const YEAR = `${HUB}/year`;
export const SUBJECTS = `${HUB}/subjects`;
/** The source's own site (zichronos/README.md). */
export const SITE_URL = 'https://zichronos.app/';

/** The listings that have a page of their own (the rows of each without a place in the year). */
export const LISTING_PAGES = ['full', 'short', 'hebrew'] as const;
export type ListingPage = (typeof LISTING_PAGES)[number];
const LISTED: ReadonlySet<ZichronosListing> = new Set<ZichronosListing>(LISTING_PAGES);

export const LISTING_NAMES: Readonly<Record<ZichronosListing, readonly [string, string]>> = {
  full: ['Full recordings', 'הקלטות מלאות'],
  short: ['Short clips', 'קטעים קצרים'],
  hebrew: ['The Hebrew series', 'הסדרה בעברית'],
  in_full: ['Part of a full recording', 'חלק מהקלטה מלאה'],
  same_as: ['A second posting', 'פרסום נוסף'],
};
/** One recording of a listing, for the recording page's facts. */
export const LISTING_ONE: Readonly<Record<ZichronosListing, readonly [string, string]>> = {
  full: ['Full recording', 'הקלטה מלאה'],
  short: ['Short clip', 'קטע קצר'],
  hebrew: ['The Hebrew series', 'הסדרה בעברית'],
  in_full: ['Also posted as part of a full recording', 'פורסם גם כחלק מהקלטה מלאה'],
  same_as: ['Not listed on zichronos.app on its own', 'אינו מופיע בנפרד ב־zichronos.app'],
};

export const KIND_ORDER: readonly ZichronosSubjectKind[] = ['date', 'occasion', 'month', 'year', 'topic'];
export const KIND_NAMES: Readonly<Record<ZichronosSubjectKind, readonly [string, string]>> = {
  date: ['Dates', 'תאריכים'],
  occasion: ['Festivals and occasions', 'חגים ומועדים'],
  month: ['Months and seasons', 'חודשים ותקופות'],
  year: ['Years', 'שנים'],
  topic: ['Topics, people and places', 'נושאים, אישים ומקומות'],
};

export interface ZMonth {
  key: string;
  name: string;
  order: number;
  path: string;
  /** The archive's month subject (`cal:07`) the month's days belong to, when the data gives one. */
  cal: Sid | null;
  /** Day groups by `day_order` (0 the month as a whole, 32 Zos Chanuka), ascending. */
  days: ZDay[];
  /** Counted listed rows of the month. */
  n: number;
}

export interface ZDay {
  order: number;
  /** 1–30, null for the month as a whole and for named days outside the count of days. */
  day: number | null;
  cal: Sid;
  /** Counted listed rows on the day: full recordings first, then by the site's feed order. */
  rows: Ordinal[];
  /** Pieces placed on this day whose full recording is not among `rows` (shown as "also inside"). */
  inside: Ordinal[];
}

export interface Zichronos {
  /** Every zichronos ordinal. */
  all: Ordinal[];
  counted: Ordinal[];
  months: ZMonth[];
  /** Counted listed rows with no place in the year, by listing, in the site's feed order. */
  rest: Record<ListingPage, Ordinal[]>;
  /** Counted rows the site does not list (a second posting with no original: 1). */
  unlisted: Ordinal[];
  /** Counted clips of the Rebbe's own voice. */
  voice: Ordinal[];
  /** Counted listed rows in Through the year. */
  inYear: number;
  /** Full recording ordinal → its pieces, in installment order. */
  pieces: Map<Ordinal, Ordinal[]>;
  /** `year_place.cal` → the counted listed rows there (a calendar day's link to its hub day). */
  byCal: Map<Sid, { month: ZMonth; day: ZDay }>;
  /** Archive month sid (`cal:03`) → the hub month whose days are mostly in it. */
  byMonthSid: Map<Sid, ZMonth>;
  subjects: readonly ZichronosSubject[];
  subject: Map<number, ZichronosSubject>;
  /** Hours of the counted rows. */
  hours: number;
}

const cache = new WeakMap<Model, Zichronos>();

export const isCounted = (model: Model, o: Ordinal): boolean => model.index.dup?.[o] !== 1 && model.index.pc?.[o] == null;

/** Month page path: `/sources/zichronos/year/nisan` (the site's month key), `m<order>` if the key is not URL-safe. */
const monthPath = (key: string, order: number): string => `${YEAR}/${/^[a-z0-9_-]+$/.test(key) ? key : `m${order}`}`;

export function zichronos(model: Model): Zichronos {
  const known = cache.get(model);
  if (known) return known;
  const all: Ordinal[] = [];
  for (const r of model.rows) if (r.zichronos) all.push(r.o);
  const counted = all.filter((o) => isCounted(model, o));
  const z = (o: Ordinal) => model.rows[o]!.zichronos!;
  const feed = (a: Ordinal, b: Ordinal) => z(a).feed_order - z(b).feed_order || a - b;
  const listed = counted.filter((o) => LISTED.has(z(o).listing));

  // Months and days, from `year_place`.
  const months = new Map<string, ZMonth>();
  const days = new Map<string, Map<number, ZDay>>();
  const monthVotes = new Map<string, Map<Sid, number>>();
  const dayOf = (yp: NonNullable<RecordingDetail['zichronos']>['year_place'] & object) => {
    let m = months.get(yp.month_key);
    if (!m) {
      months.set(yp.month_key, (m = { key: yp.month_key, name: yp.month_name, order: yp.month_order, path: monthPath(yp.month_key, yp.month_order), cal: null, days: [], n: 0 }));
      days.set(yp.month_key, new Map());
    }
    const ds = days.get(yp.month_key)!;
    let d = ds.get(yp.day_order);
    if (!d) ds.set(yp.day_order, (d = { order: yp.day_order, day: yp.day_order >= 1 && yp.day_order <= 30 ? yp.day : null, cal: yp.cal, rows: [], inside: [] }));
    // The archive month a hub month stands for: the parent of its days' sids (or the sid itself for the month as a whole).
    const s = model.subject(yp.cal);
    const msid = s ? (yp.day === null ? s.sid : model.subject(s.parent ?? undefined)?.sid) : undefined;
    if (msid) {
      let v = monthVotes.get(yp.month_key);
      if (!v) monthVotes.set(yp.month_key, (v = new Map()));
      v.set(msid, (v.get(msid) ?? 0) + 1);
    }
    return { m, d };
  };
  for (const o of listed) {
    const yp = z(o).year_place;
    if (!yp) continue;
    const { m, d } = dayOf(yp);
    d.rows.push(o);
    m.n++;
  }
  const pieces = new Map<Ordinal, Ordinal[]>();
  for (const o of all) {
    const r = model.rows[o]!;
    for (const ins of r.zichronos!.installments)
      for (const id of ins.pieces) {
        const p = model.recording(id);
        if (!p) continue;
        let l = pieces.get(o);
        if (!l) pieces.set(o, (l = []));
        if (!l.includes(p.o)) l.push(p.o);
      }
  }
  // A piece with a place in the year whose full recording is not on that day: "also inside" on its day.
  for (const o of all) {
    const zz = z(o);
    if (zz.listing !== 'in_full' || !zz.year_place || !zz.piece_of || model.index.dup?.[o] === 1) continue;
    const full = model.recording(zz.piece_of.id);
    const d = months.has(zz.year_place.month_key) ? days.get(zz.year_place.month_key)!.get(zz.year_place.day_order) : undefined;
    if (full && d?.rows.includes(full.o)) continue;
    dayOf(zz.year_place).d.inside.push(o);
  }
  const rank = (o: Ordinal) => (z(o).listing === 'full' ? 0 : z(o).listing === 'short' ? 1 : 2);
  for (const [key, m] of months) {
    m.days = [...days.get(key)!.values()].sort((a, b) => a.order - b.order);
    for (const d of m.days) {
      d.rows.sort((a, b) => rank(a) - rank(b) || feed(a, b));
      d.inside.sort(feed);
    }
    const v = monthVotes.get(key);
    if (v) m.cal = [...v].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]![0];
  }
  const monthList = [...months.values()].sort((a, b) => a.order - b.order);
  const byCal = new Map<Sid, { month: ZMonth; day: ZDay }>();
  const byMonthSid = new Map<Sid, ZMonth>();
  for (const m of monthList) {
    if (m.cal && !byMonthSid.has(m.cal) && m.n) byMonthSid.set(m.cal, m);
    for (const d of m.days) if (d.rows.length && !byCal.has(d.cal)) byCal.set(d.cal, { month: m, day: d });
  }
  const rest = { full: [], short: [], hebrew: [] } as Record<ListingPage, Ordinal[]>;
  for (const o of listed) if (!z(o).year_place) rest[z(o).listing as ListingPage].push(o);
  for (const k of LISTING_PAGES) rest[k].sort(feed);
  const subjects = model.zichronosSubjects;
  const out: Zichronos = {
    all,
    counted,
    months: monthList,
    rest,
    unlisted: counted.filter((o) => !LISTED.has(z(o).listing)).sort(feed),
    voice: counted.filter((o) => z(o).rebbe_voice).sort(feed),
    inYear: monthList.reduce((s, m) => s + m.n, 0),
    pieces,
    byCal,
    byMonthSid,
    subjects,
    subject: new Map(subjects.map((s) => [s.key, s])),
    hours: Math.round(counted.reduce((s, o) => s + (model.rows[o]!.duration_s ?? 0), 0) / 360) / 10,
  };
  cache.set(model, out);
  return out;
}

/** `#d-15` on a month page: the day group of a `day_order`. */
export const dayId = (order: number): string => `d-${order}`;
export const dayHref = (m: ZMonth, d: ZDay): string => `${m.path}#${dayId(d.order)}`;
export const subjectPath = (s: ZichronosSubject): string => `${SUBJECTS}/${s.key}`;

/** A day's label: the archive's calendar subject (`15 Nisan`), "The month as a whole" for day 0. */
export function dayLabel(ctx: Ctx, model: Model, d: Pick<ZDay, 'order' | 'cal'>, m: Pick<ZMonth, 'name'>): string {
  if (d.order === 0) return ctx.ui('The month as a whole', 'החודש כולו');
  const s = model.subject(d.cal);
  return s ? ctx.label(s) : ctx.text(m.name);
}

/** "No. 1214" (Rabbi Seligson's number), or `''`. */
export function numberLead(ctx: Ctx, r: RecordingDetail): string {
  const n = r.zichronos?.n;
  return n ? ctx.ui(`No. ${ctx.esc(n)}`, `מס׳ ${ctx.esc(n)}`) : '';
}

/** `m:ss` / `h:mm:ss` of a start time (0 shows as 0:00). */
export const clock = (ctx: Ctx, s: number): string => (s > 0 ? ctx.duration(s) : '0:00');

/**
 * The installments of a recording as a list: start time (a link that plays the full recording from
 * there: `/r/<id>?t=<s>`; with `seek` also `data-seek`, so the page's player jumps there without
 * reloading), the title, and the separately posted piece when there is one. `current` marks a piece's
 * own installment on its page.
 */
/** Parts shown open on a recording page; more go in a closed fold. */
const PARTS_OPEN = 12;

export function partsList(ctx: Ctx, model: Model, r: RecordingDetail, o: { seek?: boolean; current?: number | null } = {}): string {
  const ins = r.zichronos?.installments ?? [];
  if (!ins.length) return '';
  const item = (x: ZichronosInstallment) => {
    const t = `<a class="z-at" href="/r/${ctx.esc(r.id)}?t=${x.at_sec}"${o.seek ? ` data-seek="${x.at_sec}" data-rec="${ctx.esc(r.id)}"` : ''}><bdi dir="ltr">${clock(ctx, x.at_sec)}</bdi></a>`;
    const ps = x.pieces
      .map((id) => model.recording(id))
      .filter((p): p is RecordingDetail => !!p)
      .map((p) => `<a class="z-pc" href="/r/${ctx.esc(p.id)}">${ctx.ui('also posted on its own', 'פורסם גם בנפרד')}${p.zichronos?.n ? ` (${numberLead(ctx, p)})` : ''}</a>`);
    return `<li${o.current === x.i ? ' aria-current="true"' : ''}>${t} <span class="z-t">${ctx.text(x.title, r.l)}</span>${ps.length ? ` <span class="rec-meta">${ps.join(' · ')}</span>` : ''}</li>`;
  };
  return `<ol class="z-parts">${ins.map(item).join('')}</ol>`;
}

/** A counted row of the hub with its number as the lead and, for a recording in parts, its parts in a closed fold. */
export function hubRow(ctx: Ctx, model: Model, o: Ordinal, opts: { speaker?: boolean } = {}): string {
  const r = model.rows[o]!;
  const row = ctx.recordingRow(o, { lead: numberLead(ctx, r), speaker: opts.speaker ?? r.speaker_id !== SELIGSON_SPEAKER_ID });
  const ins = r.zichronos?.installments ?? [];
  if (!ins.length) return row;
  const nPieces = zichronos(model).pieces.get(o)?.length ?? 0;
  const sum =
    ctx.ui(`${ins.length} parts`, `${ins.length} חלקים`) +
    (nPieces ? ` · ${ctx.ui(`${nPieces} also posted on their own`, `${nPieces} פורסמו גם בנפרד`)}` : '');
  return row.replace(/<\/li>$/, `<details class="z-in"><summary><span>${sum}</span></summary>${partsList(ctx, model, r)}</details></li>`);
}

/** The index's subjects in their kind's reading order: days and months by the site's month order then day, years by year, topics in index order. */
export function subjectsByKind(model: Model): Map<ZichronosSubjectKind, ZichronosSubject[]> {
  const z = zichronos(model);
  const monthOrder = new Map(z.months.map((m) => [m.key, m.order]));
  const out = new Map<ZichronosSubjectKind, ZichronosSubject[]>(KIND_ORDER.map((k) => [k, []]));
  for (const s of z.subjects) out.get(s.kind)?.push(s);
  const cal = (s: ZichronosSubject) => (s.month_key ? (monthOrder.get(s.month_key) ?? 50) * 100 + (s.day ?? 0) : 1e4) * 1e4 + s.no;
  for (const k of ['date', 'occasion', 'month'] as const) out.get(k)!.sort((a, b) => cal(a) - cal(b));
  out.get('year')!.sort((a, b) => (a.heb_year ?? 1e5) - (b.heb_year ?? 1e5) || a.no - b.no);
  out.get('topic')!.sort((a, b) => a.no - b.no);
  return out;
}

/** Distinct recordings a subject refers to. */
export const refCount = (s: ZichronosSubject): number => new Set(s.refs.map((r) => r.o)).size;

/** Breadcrumbs of a zichronos recording: Sources › Zichronos of the Rebbe › its month (Through the year) or its listing page. */
export function recordingCrumbs(ctx: Ctx, model: Model, r: RecordingDetail, current: string): Crumb[] {
  const z = zichronos(model);
  const zz = r.zichronos!;
  const out: Crumb[] = [
    { label: ctx.ui('Sources', 'מקורות'), href: '/sources', name: 'Sources' },
    { label: ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן'), href: HUB, name: 'Zichronos of the Rebbe' },
  ];
  const full = zz.piece_of ? model.recording(zz.piece_of.id) : undefined;
  if (full?.zichronos && !full.zichronos.piece_of) return [...recordingCrumbs(ctx, model, full, ctx.label(full)).slice(0, -1), { label: ctx.label(full), href: `/r/${full.id}`, name: full.title }, { label: current }];
  const m = zz.year_place ? z.months.find((x) => x.key === zz.year_place!.month_key) : undefined;
  const rest = (LISTING_PAGES as readonly string[]).includes(zz.listing) && z.rest[zz.listing as ListingPage].includes(r.o) ? (zz.listing as ListingPage) : null;
  if (m) out.push({ label: ctx.text(m.name), href: m.path, name: m.name });
  else if (rest) out.push({ label: ctx.ui(...LISTING_NAMES[rest]), href: `${HUB}/${rest}`, name: LISTING_NAMES[rest][0] });
  return [...out, { label: current }];
}

/**
 * The zichronos.app part of a recording page: the Rebbe's voice, "part of" a full recording, "the
 * same as", the description, the facts (number, listing, place in the year, years named in the
 * title), the links out (zichronos.app comes with the player; Spotify), the index subjects, and the
 * parts with their times (each plays the recording from there; a piece shows its full recording's
 * parts in a closed fold, its own marked).
 */
export interface RecordingParts {
  /** Above the facts: the Rebbe's voice, "also inside", "the same as", the description. */
  head: string;
  /** Rows for the page's facts list. */
  facts: [string, string][];
  /** Below the facts: the index subjects and the parts. */
  tail: string;
}

export function recordingBlock(ctx: Ctx, model: Model, r: RecordingDetail): RecordingParts {
  const zz = r.zichronos;
  if (!zz) return { head: '', facts: [], tail: '' };
  const z = zichronos(model);
  const out: string[] = [];
  if (zz.rebbe_voice) out.push(`<p class="lede"><span>${ctx.ui('The Rebbe’s own voice', 'קולו של הרבי')}</span></p>`);
  const po = zz.piece_of;
  const full = po ? model.recording(po.id) : undefined;
  if (po && full) {
    const ins = po.installment !== null ? full.zichronos?.installments.find((x) => x.i === po.installment) : undefined;
    out.push(
      `<p class="note z-of">${ctx.ui('Also inside a full recording', 'גם בתוך הקלטה מלאה')}: ${ctx.link(full)}` +
        (po.at_sec !== null ? `, ${ctx.ui('from', 'מ־')} <a href="/r/${ctx.esc(full.id)}?t=${po.at_sec}"><bdi dir="ltr">${clock(ctx, po.at_sec)}</bdi></a>` : '') +
        (ins && full.zichronos ? ` <span class="count">(${ctx.ui(`part ${ins.i} of ${full.zichronos.installments.length}`, `חלק ${ins.i} מתוך ${full.zichronos.installments.length}`)})</span>` : '') +
        `</p>`,
    );
  }
  const same = zz.same_as ? model.recording(zz.same_as) : undefined;
  if (same) out.push(`<p class="note">${ctx.ui('zichronos.app posts the same recording a second time; this is that posting. The recording:', 'zichronos.app מפרסם את אותה הקלטה פעם שנייה; זהו הפרסום הזה. ההקלטה:')} ${ctx.link(same)}</p>`);
  if (zz.desc) out.push(`<p class="z-desc">${ctx.text(zz.desc, r.l)}</p>`);

  const facts: [string, string][] = [];
  if (zz.n) facts.push([ctx.ui('Rabbi Seligson’s number', 'המספר של הרב זעליגסאן'), ctx.esc(zz.n)]);
  facts.push([ctx.ui('On zichronos.app', 'ב־zichronos.app'), ctx.ui(...LISTING_ONE[zz.listing])]);
  const yp = zz.year_place;
  if (yp) {
    const m = z.months.find((x) => x.key === yp.month_key);
    const d = m?.days.find((x) => x.order === yp.day_order);
    const label = d && m ? dayLabel(ctx, model, d, m) : ctx.text(yp.month_name);
    const where = m && d ? `<a href="${dayHref(m, d)}">${label}</a>` : m ? `<a href="${m.path}">${label}</a>` : label;
    facts.push([ctx.ui('Through the year', 'במעגל השנה'), where + (m && yp.day_order !== 0 ? ` <span class="count">(<a href="${m.path}">${ctx.text(m.name)}</a>)</span>` : '')]);
  }
  if (zz.title_heb_years.length)
    facts.push([
      ctx.ui('Years named in the title', 'שנים הנזכרות בכותרת'),
      zz.title_heb_years
        .map((y) => {
          const s = model.subject(`year:${y}`);
          return s && s.recordings > 0 ? ctx.link(s) : ctx.esc(y);
        })
        .join(', '),
    ]);
  const links: string[] = [];
  if (zz.spotify_url?.startsWith('https://')) links.push(`<a href="${ctx.esc(zz.spotify_url)}" rel="noopener external">${ctx.ui('On Spotify', 'בספוטיפיי')}</a>`);
  if (links.length) facts.push([ctx.ui('Elsewhere', 'במקום אחר'), links.join(' · ')]);
  const head = out.join('');
  out.length = 0;

  const subs = zz.subjects.map((k) => z.subject.get(k)).filter((s): s is ZichronosSubject => !!s);
  if (subs.length)
    out.push(
      `<p>${ctx.ui('In Rabbi Seligson’s index', 'במפתח של הרב זעליגסאן')}: ` +
        subs.map((s) => `<a href="${subjectPath(s)}">${ctx.text(s.name, 'en')}</a>`).join(', ') +
        `</p>`,
    );
  if (zz.installments.length) {
    const label = ctx.ui('Parts', 'חלקים');
    const n = `<span class="count">${ctx.count(zz.installments.length)}</span>`;
    const body = `<p class="count">${ctx.ui('A time plays the recording from there.', 'לחיצה על זמן מנגנת את ההקלטה משם.')}</p>${partsList(ctx, model, r, { seek: true })}`;
    // Up to PARTS_OPEN parts are open under their heading; a longer list (33 parts take two
    // screens) is a closed fold, so the page opens on the player and the facts (check:heights).
    out.push(
      zz.installments.length > PARTS_OPEN
        ? `<details class="fold z-parts-s"><summary><h2 id="parts">${label}</h2> ${n}</summary>${body}</details>`
        : `<section class="z-parts-s"><h2 id="parts">${label} ${n}</h2>${body}</section>`,
    );
  } else if (full?.zichronos?.installments.length)
    out.push(
      `<details class="fold"><summary><h2 id="parts">${ctx.ui('The parts of the full recording', 'חלקי ההקלטה המלאה')}</h2> <span class="count">${ctx.count(full.zichronos.installments.length)}</span></summary>${partsList(ctx, model, full, { current: po?.installment ?? null })}</details>`,
    );
  return { head, facts, tail: out.join('') };
}

/** The hub's ways in, each with the count of the page it opens (the hub, the speaker page of Rabbi Seligson). */
export function waysIn(ctx: Ctx, model: Model): string {
  const z = zichronos(model);
  const li = (href: string, label: string, n: string, about: string) => `<li><a href="${href}">${label}</a> <span class="count">${n}</span> <span class="rec-meta">· ${about}</span></li>`;
  const ways = [
    z.inYear ? li(YEAR, ctx.ui('Through the year', 'במעגל השנה'), ctx.count(z.inYear), ctx.ui('by the day of the Jewish year each story belongs to', 'לפי היום בשנה שהסיפור שייך אליו')) : '',
    z.subjects.length
      ? li(SUBJECTS, ctx.ui('Rabbi Seligson’s index', 'המפתח של הרב זעליגסאן'), ctx.ui(`${ctx.count(z.subjects.length)} subjects`, `${ctx.count(z.subjects.length)} נושאים`), ctx.ui('dates, festivals, years, people, places and themes', 'תאריכים, חגים, שנים, אישים, מקומות ונושאים'))
      : '',
    ...LISTING_PAGES.filter((k) => z.rest[k].length).map((k) => li(`${HUB}/${k}`, ctx.ui(...LISTING_NAMES[k]), ctx.count(z.rest[k].length), ctx.ui('not tied to a day of the year', 'שאינם קשורים ליום בשנה'))),
  ];
  return `<ul class="z-ways">${ways.join('')}</ul>`;
}

/**
 * A speaker page's zichronos.app section: how many of his counted recordings come from it (plain
 * text: no one page holds exactly those), and the hub's ways in; for the speaker of the Rebbe's
 * voice clips, the hub's list of them. On a long page (`long`) these rows are left out of the page's
 * own list ("Other recordings"): the hub holds them.
 */
export function speakerBlock(ctx: Ctx, model: Model, id: number, long: boolean): string {
  const z = zichronos(model);
  const mine = z.counted.filter((o) => model.rows[o]!.speaker_id === id);
  if (!mine.length) return '';
  const voice = z.voice.filter((o) => model.rows[o]!.speaker_id === id);
  const head = `<h2 id="zichronos-h"><a href="${HUB}">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}</a> <span class="count">zichronos.app</span></h2>`;
  const said =
    `<p>${ctx.ui(`${ctx.count(mine.length)} of these recordings are from zichronos.app.`, `${ctx.count(mine.length)} מההקלטות האלה הן מ־zichronos.app.`)}` +
    (long ? ` ${ctx.ui('They are listed there, in its own arrangement, and in the slices below; not in this page’s own list.', 'הן מופיעות שם, בסידור שלו, ובחלוקות למטה; לא ברשימה של דף זה.')}` : '') +
    `</p>`;
  const body =
    id === SELIGSON_SPEAKER_ID
      ? waysIn(ctx, model)
      : voice.length === mine.length && voice.length === z.voice.length
        ? `<p><a href="${HUB}#voice">${ctx.ui('The Rebbe’s own voice', 'קולו של הרבי')}</a> <span class="count">${ctx.count(voice.length)}</span></p>`
        : `<p><a href="${HUB}">${ctx.ui('Zichronos of the Rebbe', 'זכרונות פון רבי׳ן')}</a></p>`;
  return `<section aria-labelledby="zichronos-h">${head}${said}${body}</section>`;
}
