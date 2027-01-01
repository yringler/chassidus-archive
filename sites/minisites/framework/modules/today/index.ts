/**
 * today: resolves a Hebrew date, a week's parsha or an occasion to content cards.
 * params:
 *   by?: "day" (default; path var :cal = MM-DD) | "parsha" (:parsha) | "occasion" (:occ)
 *   cards: [{ key, title: {he,en}, where?: expr,
 *             match?: "day" | "parsha" | "occasion" | "learning:tanya" | "learning:rambam1" | "learning:rambam3",
 *             group?: "l" | "year" | "none", langs?: ["yi","en"], color?: "#rrggbb",
 *             cycle?: "match",    ("match": of rows tagged leap/regular (`tanya_cycle`), keep only
 *                                  those of the page day's Tanya Yomi cycle, the luach's
 *                                  `learning.tanya.portion.cycle` (DayCopy.tanya_cycle; never the
 *                                  date's own leap year). No cycle known: every row stays)
 *             brief?: true,       (the title and line of each class's AI notes, above the rows, and under them the
 *                                  other teachers' classes on the portion, `portion.classes`)
 *             chapters?: { href: { <work sid>: "/<site>/<path>/:n/" } } }]
 *   (match defaults to the page kind: day → rows carrying the day's cal sid)
 *   match "learning:tanya" = rows on the chapter(s) the day's Tanya portion covers (section ∈ sids:
 *     the whole chapters, a superset of the portion).
 *   match "learning:tanya-portion" = the day's own portion classes: rows whose ordinal is in the
 *     luach's `learning.tanya.portion.r`. The card is labelled with the portion (`brief`), the part
 *     of each chapter it is (start / middle / end / whole, from `portion.chapters[].part`) and its
 *     cycle, and lists "The whole chapter" per chapter with a sid: a link to the chapter's page on
 *     a sister site (`chapters.href`, keyed by the chapter subject's parent work sid, `:n` ←
 *     ctx.sectionKey(sid)) and a link to the archive's chapter page with its count
 *     (`Subject.total.recordings`, the number that page shows). Without a portion (older builds,
 *     the fixture, a date the schedule does not cover) the card falls back to match "day".
 *   streak?: false   a "last seven days" row ticked from the visitor's listening days
 *   outline?: [levels]  a page with over 400 rows (all cards together) becomes an outline
 *                   (framework/modules/outline.ts; default genre, speaker, decade, year): each
 *                   child page shows the cards narrowed to its rows. Up to 400 rows: 200 a page at
 *                   /page/2/ … (cards continue across pages).
 * A route of this module without a path var is the "today" page: it shows the day the
 * visitor is on, looked up in /<slug>/_/data/today.json (no Hebrew date is computed in the browser).
 */
import type { Bilingual, LuachDay, LuachTanyaPortion, RecordingDetail, RecordingNotes, Sid, TextPair } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import { bi, esc, pageHead, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { occasionSids, type DayCopy } from '../../../build/derive';
import { briefOf, NOTES_WORDS, notice } from '@tlt/ui/notes';
import { STRINGS } from '../../shared/i18n';
import { AI_TAG } from '../aids';
import { clock, hours, num } from '../../shared/format';
import { calOrder, chunkGroups, dayHtml, group, hebYear, langChips, pagePath, pagerHtml, PAGE_SIZE, pageTitle, sortInClass, str, todayBoxHtml, yearNum, type Chunk, type Paging, type Params } from '../util';
import { archiveSubjectUrl, chapterName, cycleHtml, partHtml, subjectCount, workOf } from '../tanya';
import { isOutline, outlineLevels, outlinePages, renderOutline, trailHtml, type Crumb } from '../outline';

interface Card { key: string; title: Bilingual; where?: unknown; match?: string; group?: string; langs?: ('he' | 'yi' | 'en')[]; color?: string; cycle?: 'match'; brief?: boolean; chapters?: { href: Record<string, string> } }
type Kind = 'day' | 'parsha' | 'occasion';
const VAR: Record<Kind, string> = { day: ':cal', parsha: ':parsha', occasion: ':occ' };

function kindOf(p: Params): Kind {
  const by = str(p, 'by') ?? 'day';
  if (by !== 'day' && by !== 'parsha' && by !== 'occasion') throw new Error('module today: params.by must be day, parsha or occasion');
  return by;
}

/** Every value the page var takes, in calendar order: sids. */
export function todayKeys(ctx: SiteCtx, kind: Kind): Sid[] {
  return ctx.cache(`todaykeys:${kind}`, () => {
    if (kind === 'day') {
      const s = new Set<string>();
      for (const d of ctx.days) s.add(d.cal);
      for (const x of ctx.model.subjects) if (/^cal:\d\d-\d\d$/.test(x.sid)) s.add(x.sid);
      return [...s].sort((a, b) => calOrder(a) - calOrder(b));
    }
    if (kind === 'parsha') {
      return ctx.model.subjects.filter((x) => x.facet === 'parsha').sort((a, b) => {
        const ca = a.parent !== null ? (ctx.model.subjects[a.parent]?.ord ?? 0) : 0;
        const cb = b.parent !== null ? (ctx.model.subjects[b.parent]?.ord ?? 0) : 0;
        return ca - cb || a.ord - b.ord;
      }).map((x) => x.sid);
    }
    return [...occasionSids(ctx.model, ctx.site.occasion_min ?? 5)].sort((a, b) => calOrder(a) - calOrder(b));
  });
}

export function keyOf(ctx: SiteCtx, kind: Kind, sid: Sid): string {
  return kind === 'day' ? sid.slice(4) : ctx.sectionKey(sid);
}

/** The day a page stands for (first luach day with that sid), for learning portions and the leap flag. */
function occurrence(ctx: SiteCtx, kind: Kind, sid: Sid): DayCopy | undefined {
  if (kind === 'day') return ctx.days.find((d) => d.cal === sid);
  if (kind === 'parsha') return ctx.days.find((d) => d.parsha.includes(sid));
  return ctx.days.find((d) => d.cal === sid || d.named.includes(sid));
}

/** The luach day a page stands for. */
function luachDay(ctx: SiteCtx, occ: DayCopy | undefined): LuachDay | undefined {
  if (!occ) return undefined;
  const idx = ctx.cache('today:luachIdx', () => new Map(ctx.model.luach.days.map((d) => [d.d, d])));
  return idx.get(occ.d);
}

function cardRows(ctx: SiteCtx, c: Card, kind: Kind, sid: Sid, occ: DayCopy | undefined): { rows: RecordingDetail[]; label: Bilingual | null; portion: LuachTanyaPortion | null } {
  const base = ctx.filter(ctx.rows, c.where);
  const m = c.match ?? kind;
  if (m === 'learning:tanya-portion') {
    const reading = luachDay(ctx, occ)?.learning.tanya ?? null;
    const portion = reading?.portion ?? null;
    if (portion) {
      const set = new Set(portion.r);
      return { rows: base.filter((r) => set.has(r.o)), label: reading?.brief ?? reading?.label ?? null, portion };
    }
    return { rows: kind === 'day' ? base.filter((r) => r.cal.includes(sid)) : [], label: null, portion: null };
  }
  if (m.startsWith('learning:')) {
    const cyc = m.slice(9) as 'tanya' | 'rambam1' | 'rambam3';
    const reading = luachDay(ctx, occ)?.learning[cyc] ?? null;
    if (!reading) return { rows: [], label: null, portion: null };
    const set = new Set(reading.sids);
    return { rows: base.filter((r) => r.section.some((s) => set.has(s))), label: reading.label, portion: null };
  }
  if (m === 'parsha') return { rows: base.filter((r) => r.parsha.includes(sid)), label: null, portion: null };
  return { rows: base.filter((r) => r.cal.includes(sid)), label: null, portion: null };
}

/** A card's rows sorted and split into language runs (`l` null = one run). */
interface Prepared {
  c: Card; label: Bilingual | null; runs: { l: string | null; rows: RecordingDetail[] }[]; missing: string[]; portion?: LuachTanyaPortion | null;
  /** Optional HTML after the card's label, set by a wrapping site module (e.g. a link to where the portion sits in a list). */
  at?: string;
  /** The rows' HTML, set by a wrapping site module in place of the list below (yomi: one Hayom Yom teacher in front, _lib/hayomyom.ts). */
  body?: string;
}

function prepareCard(ctx: SiteCtx, c: Card, all: RecordingDetail[], label: Bilingual | null, occ: DayCopy | undefined, portion: LuachTanyaPortion | null = null): Prepared {
  const cyc = ctx.env.cycle;
  // The day's Tanya Yomi cycle (19 Kislev – 18 Kislev), from the luach; null = not known, keep all.
  const want = occ?.tanya_cycle ?? null;
  const rows = c.cycle === 'match' && want ? all.filter((r) => (cyc?.get(r.id) ?? want) === want) : all;
  const sorted = sortInClass(rows).sort((a, b) => {
    const ca = cyc?.get(a.id);
    const cb = cyc?.get(b.id);
    const wa = ca && want ? (ca === want ? 0 : 1) : 0;
    const wb = cb && want ? (cb === want ? 0 : 1) : 0;
    if (wa !== wb) return wa - wb;
    if (c.group === 'year') return (yearNum(a.year[0] ?? '') ?? 0) - (yearNum(b.year[0] ?? '') ?? 0);
    return 0;
  });
  const runs: Prepared['runs'] = [];
  const missing: string[] = [];
  if (c.group === 'l' || c.langs) {
    const langs = c.langs ?? (['he', 'yi', 'en'] as const).filter((l) => sorted.some((r) => r.l === l));
    for (const l of langs) {
      const rs = sorted.filter((r) => r.l === l);
      if (rs.length) runs.push({ l, rows: rs });
      else missing.push(`${ctx.t(l)}: ${ctx.t('missing')}`);
    }
    const rest = sorted.filter((r) => !langs.includes(r.l as 'he'));
    if (rest.length) runs.push({ l: null, rows: rest });
  } else if (sorted.length) runs.push({ l: null, rows: sorted });
  return { c, label, runs, missing, portion };
}

/** Rows of a card's first language run shown open on a day page. */
const OPEN_RUN = 2;

/**
 * The classes of a card with `brief: true` in a few lines: the title and the one line of each one's AI notes, its teacher and a
 * link that plays it, with the notice. All are fields of the notes (`briefOf`); a class without them has none. A reader in Hebrew
 * gets a Hebrew class instead, when the portion has one (`portion.he`), from where it comes to the portion; until its notes are
 * there, the class without the lines. Never another language's class as if it were Hebrew.
 */
function briefHtml(ctx: SiteCtx, rows: RecordingDetail[], portion: LuachTanyaPortion | null | undefined): string {
  const notesOf = (r: RecordingDetail): RecordingNotes | null => (ctx.model.notes.has(r.id) ? ctx.model.note(r.id) : null);
  const text = (b: { title: TextPair; line: TextPair }): string => `<div data-ai-text data-ai-part><p class="ms-brief-t">${bi(...b.title)}</p><p>${bi(...b.line)}</p></div>`;
  const head = `<h3 data-ai-part>${bi(...NOTES_WORDS.brief)} ${AI_TAG}</h3>`;
  const said = (rough: boolean): string => `<p class="ms-note" data-ai-part>${bi(...notice({ map: false, rough }).short)} <a href="https://${esc(ctx.model.site.sites.archive.host)}/about#ai-notes">${bi(...NOTES_WORDS.about)}</a></p>`;
  const play = (r: RecordingDetail, s: number, words: readonly [string, string], e?: number): string =>
    `<a href="${esc(ctx.archiveUrl(r.id))}?t=${s}" data-ms-seek="${s}"${e === undefined ? '' : ` data-ms-end="${e}"`} data-ms-for="${esc(r.id)}"><span aria-hidden="true">▶</span> ${bi(...words)}</a>`;
  const sep = '<span class="ms-sep" aria-hidden="true">·</span>';

  const daily = rows.flatMap((r) => {
    const n = notesOf(r);
    const b = n && briefOf(n);
    return n && b ? [{ r, b, rough: n.rough }] : [];
  });
  // Its own play link: the first row under the text is often another class.
  const by = (r: RecordingDetail, s: number | null): string => `${r.speaker_id === null ? '' : `${sep} ${ctx.speakerHtml(r.speaker_id)} `}${sep} <bdi dir="ltr">${clock(s)}</bdi>`;
  const one = ({ r, b }: (typeof daily)[number]): string => `${text(b)}<p>${play(r, 0, NOTES_WORDS.hear)} ${by(r, r.duration_s)}</p>`;
  const en = daily.length ? `<div class="ms-brief ui-en" data-ai-part>${head}${daily.map(one).join('')}${said(daily.some((x) => x.rough))}</div>` : '';

  const at = portion?.he;
  const r = at && ctx.model.rows[at.o];
  if (!at || !r) return en;
  const n = notesOf(r);
  const b = n && briefOf(n, at, r.duration_s);
  // Its row is in the list of other teachers below (othersHtml).
  return `${en}<div class="ms-brief ui-he" lang="he" dir="rtl">${n && b ? `${head}${text(b)}` : `<h3>${bi(...NOTES_WORDS.hebrew)}</h3>`}`
    + `<p>${play(r, at.s, at.s ? NOTES_WORDS.hearPortion : NOTES_WORDS.hear, at.e)} ${by(r, at.e - at.s)}</p>${n && b ? said(n.rough) : ''}</div>`;
}

/** Up to this many, the other teachers are one list; more are a group for each language, the first one open. */
const OTHERS_FLAT = 6;

/** The other teachers' classes on the day's portion (`portion.classes`), one a teacher and language. */
function others(ctx: SiteCtx, portion: LuachTanyaPortion | null | undefined): RecordingDetail[] {
  return (portion?.classes ?? []).flatMap((c) => ctx.model.rows[c.o] ?? []);
}

/**
 * Those classes as rows that play the portion only: each leads with its teacher, starts where the class comes to the portion and
 * stops where it goes on. They are not the day's own, so "Play all" passes them by (`data-ms-aside`).
 */
function othersHtml(ctx: SiteCtx, key: string, portion: LuachTanyaPortion): string {
  const rows = others(ctx, portion);
  if (!rows.length) return '';
  const part = new Map((portion.classes ?? []).map((c) => [c.o, [c.s, c.e] as [number, number]]));
  const list = (rs: RecordingDetail[]): string => ctx.list(rs, { toolbar: false, z: (r) => part.get(r.o) });
  const langs = [...new Set(rows.map((r) => r.l))];
  const body = rows.length <= OTHERS_FLAT || langs.length < 2
    ? list(rows)
    : langs.map((l, i) => {
      const rs = rows.filter((r) => r.l === l);
      return group(ctx.t(l as 'he'), list(rs), { open: i === 0, count: rs.length, id: `card-${key}-others-${l}`, level: 4 });
    }).join('');
  const all = group(bi(...NOTES_WORDS.others), `<p class="ms-note">${bi(...NOTES_WORDS.othersNote)}</p>${body}`, { open: true, count: rows.length, id: `card-${key}-others`, level: 3 });
  return `<div class="ms-others" data-ms-aside>${all}</div>`;
}

function renderCard(ctx: SiteCtx, pc: Prepared, chunks: Chunk<{ card: number; l: string | null }>[], first: boolean): string {
  const { c, label } = pc;
  const cyc = ctx.env.cycle;
  const x = (r: RecordingDetail): [string, string] | null => {
    const parts: [string, string][] = [];
    const cy = cyc?.get(r.id);
    if (cy) parts.push(cy === 'leap' ? [...STRINGS.leapYear] : [...STRINGS.regularYear]);
    const y = yearNum(r.year[0] ?? '');
    if (c.group === 'year' && y) parts.push([String(y), hebYear(y)]);
    return parts.length ? [parts.map((p) => p[0]).join(' · '), parts.map((p) => p[1]).join(' · ')] : null;
  };
  let body = pc.body ?? '';
  // The card's first language run is shown when short (OPEN_RUN rows or fewer); the others, and a
  // longer first run, are closed groups (C2) with their counts: the summary on top is the way in.
  const firstL = chunks[0]?.group.l ?? null;
  for (const ch of pc.body === undefined ? chunks : []) {
    const l = ch.group.l;
    if (l && (l !== firstL || ch.rows.length > OPEN_RUN) && !ch.cont) {
      body += `<div class="ms-sub" data-l-group="${l}">${group(ctx.t(l as 'he'), ctx.list(ch.rows, { x, toolbar: false }), { open: false, count: ch.rows.length, id: `card-${c.key}-${l}`, level: 3 })}</div>`;
      continue;
    }
    // a short first run needs no language heading: its rows say their language
    const lone = l && ch.rows.length <= OPEN_RUN && !ch.cont;
    body += l ? `<div class="ms-sub" data-l-group="${l}">${lone ? '' : `<h3 class="ms-subhead">${ctx.t(l as 'he')}</h3>`}${ctx.list(ch.rows, { x, toolbar: false })}</div>` : ctx.list(ch.rows, { x, toolbar: false });
  }
  const missing = first ? pc.missing : [];
  const por = first && pc.portion ? portionHtml(ctx, c, pc.portion) : '';
  const brief = first && c.brief ? briefHtml(ctx, pc.runs.flatMap((r) => r.rows), pc.portion) : '';
  const more = first && c.brief && pc.portion ? othersHtml(ctx, c.key, pc.portion) : '';
  if (!body && !missing.length && !por) return '';
  const cont = chunks[0]?.cont || (chunks[0] && chunks[0].group.l !== (pc.runs[0]?.l ?? null)) ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
  const color = c.color && /^#[0-9a-f]{6}$/i.test(c.color) ? ` style="--cycle-color:${c.color}"` : '';
  const lab = (label && !cont ? `<p class="ms-card-sub">${ctx.b(label)}</p>` : '') + (pc.at && !cont ? `<p class="ms-card-at">${pc.at}</p>` : '');
  const miss = missing.length ? `<p class="ms-missing">${missing.join(' · ')}</p>` : '';
  const cid = cont ? '' : ` id="card-${esc(c.key)}"`;
  return `<section class="ms-card cycle"${cid} data-card="${esc(c.key)}"${color}><h2>${ctx.b(c.title)}${cont}</h2>${lab}${por}${brief}${body}${more}${miss}</section>`;
}

/**
 * A Tanya portion card's context: which part of which chapter(s) the day's portion is, in which
 * cycle, and "The whole chapter" per chapter (a superset of the portion): the chapter's page on a
 * sister site (`chapters.href`) and the archive's chapter page with the count that page shows.
 */
function portionHtml(ctx: SiteCtx, c: Card, portion: LuachTanyaPortion): string {
  const sisterHref = (sid: string): string | null => {
    const s = ctx.subject(sid);
    const w = s ? workOf(ctx, s) : undefined;
    const tpl = w ? c.chapters?.href[w.sid] : undefined;
    return tpl ? tpl.replace(':n', ctx.sectionKey(sid)) : null;
  };
  const parts = portion.chapters.map((ch) => partHtml(ctx, ch, ch.sid ? sisterHref(ch.sid) : null)).join(' <span aria-hidden="true">·</span> ');
  const head = `<p class="ms-card-part"><strong>${ctx.t('thisPortion')}:</strong> ${parts} <span class="ms-sep" aria-hidden="true">·</span> <span class="ms-cycle" data-cycle="${portion.cycle}">${cycleHtml(ctx, portion.cycle)}</span></p>`;
  const items = portion.chapters.flatMap((ch) => {
    const s = ch.sid ? ctx.subject(ch.sid) : undefined;
    if (!s || !ch.sid) return [];
    const name = chapterName(ctx, ch);
    const sister = sisterHref(ch.sid);
    const arch = archiveSubjectUrl(ctx, ch.sid);
    const nameHtml = sister ? `<a href="${esc(sister)}">${ctx.b(name)}</a>` : ctx.b(name);
    const n = subjectCount(s);
    const count = arch ? ` <span class="ms-sep" aria-hidden="true">·</span> <a href="${esc(arch)}" data-count="${n}">${num(n)} ${ctx.t('recordings')} ${ctx.t('inArchive')}</a>` : '';
    return [`<span class="ms-card-chapter">${nameHtml}${count}</span>`];
  });
  const whole = items.length
    ? `<p class="ms-card-whole"><strong>${ctx.t(items.length > 1 ? 'wholeChapters' : 'wholeChapter')}:</strong> ${items.join(' <span aria-hidden="true">;</span> ')} <span class="ms-note">(${ctx.t(portion.chapters.some((ch) => ch.part !== 'whole') ? 'wholeChapterNote' : 'wholeChapterNoteWhole')})</span></p>`
    : '';
  return `<div class="ms-card-portion" data-tyid="${portion.tyid}">${head}${whole}</div>`;
}

interface TodayPage { sid: Sid; prepared: Prepared[]; chunks: Chunk<{ card: number; l: string | null }>[]; paging: Paging; trail: Crumb[]; label: string | null; unsplit?: boolean }

export function emittedKeys(ctx: SiteCtx, path: string): Sid[] {
  return ctx.cache(`today-emitted:${path}`, () => [] as Sid[]);
}

const today: ModuleDef = {
  name: 'today',
  pages(route, ctx) {
    const p = (route.params ?? {}) as Params;
    const kind = kindOf(p);
    if (!Array.isArray(p['cards']) || !p['cards'].length) throw new Error('module today: params.cards must list at least one card');
    const v = VAR[kind];
    if (!route.path.includes(':')) return [{ path: route.path, vars: {}, title: route.title ?? { he: 'היום', en: 'Today' }, data: null }];
    if (!route.path.includes(v)) throw new Error(`module today: by=${kind} needs ${v} in the path`);
    const size = PAGE_SIZE;
    const levels = outlineLevels(ctx, p, ['genre', 'speaker', 'decade', 'year']);
    const out: PageSpec[] = [];
    const emitted = emittedKeys(ctx, route.path);
    for (const sid of todayKeys(ctx, kind)) {
      const occ = occurrence(ctx, kind, sid);
      const prepared = (p['cards'] as Card[]).map((c) => {
        const { rows, label, portion } = cardRows(ctx, c, kind, sid, occ);
        return prepareCard(ctx, c, rows, label, occ, portion);
      });
      const any = prepared.some((x) => x.runs.length > 0);
      if (!any && kind !== 'day') continue;
      if (!any && !occ) continue;
      const k = keyOf(ctx, kind, sid);
      const s = ctx.subject(sid);
      const title = s ? { he: s.label_he ?? sid, en: s.label_en ?? s.label_he ?? sid } : { he: occ?.dm.he ?? sid, en: occ?.dm.en ?? sid };
      const base = route.path.replace(v, k);
      emitted.push(sid);
      const seen = new Set<RecordingDetail>();
      for (const x of prepared) for (const r of x.runs) for (const row of r.rows) seen.add(row);
      out.push(...outlinePages(ctx, [...seen], {
        path: base,
        title,
        vars: { [v.slice(1)]: k },
        levels,
        extra: sid,
        stamp: { sid, prepared: [] },
        leaf: (rows, at) => {
          const set = new Set(rows);
          const mine = rows.length === seen.size
            ? prepared
            : prepared.map((x) => ({ ...x, missing: [], runs: x.runs.map((r) => ({ l: r.l, rows: r.rows.filter((row) => set.has(row)) })).filter((r) => r.rows.length) }));
          const pages = chunkGroups(ctx, mine.flatMap((x, card) => x.runs.map((r) => ({ group: { card, l: r.l }, rows: r.rows }))), size);
          return pages.map((chunks, i) => {
            const data: TodayPage = { sid, prepared: mine, chunks, paging: { base: at.path, page: i + 1, pages: pages.length }, trail: at.trail, label: at.label, unsplit: at.unsplit === true };
            return { path: pagePath(at.path, i + 1), vars: at.vars, title: pageTitle(at.title, i + 1), data };
          });
        },
      }));
    }
    return out;
  },
  render(page, route, ctx) {
    const p = (route.params ?? {}) as Params;
    const kind = kindOf(p);
    const cards = p['cards'] as Card[];
    if (page.data === null) {
      return `${pageHead(ctx, ctx.t('today'))}${todayBoxHtml(ctx)}`;
    }
    void cards;
    // Prev / next over the pages this route actually emitted (a day with no rows and no
    // luach day, e.g. a 30 Adar that the data names but no year in the luach has, is skipped).
    const keys = emittedKeys(ctx, route.path);
    const nb = (j: number) => {
      const s = keys[j];
      if (!s) return null;
      const href = ctx.base + route.path.replace(VAR[kind], keyOf(ctx, kind, s));
      return href ? { href, label: kind === 'day' ? dayHtml(ctx, s) : ctx.subjectHtml(s) } : null;
    };
    const od = page.data;
    if (isOutline(od)) {
      const j = keys.indexOf(od.extra as Sid);
      return `<div data-ms-today-content>${renderOutline(ctx, page)}</div>${prevNext(ctx, nb(j - 1), nb(j + 1))}`;
    }
    const { sid, prepared, chunks, paging, trail, unsplit, label: sub2 } = page.data as TodayPage;
    const occ = occurrence(ctx, kind, sid);
    const all = [...chunks.flatMap((c) => c.rows), ...(paging.page === 1 ? prepared.flatMap((pc) => (pc.c.brief ? others(ctx, pc.portion) : [])) : [])];
    const body = prepared.map((pc, card) => {
      const mine = chunks.filter((c) => c.group.card === card);
      if (!mine.length && !(paging.page === 1 && pc.runs.length === 0)) return '';
      return renderCard(ctx, pc, mine, paging.page === 1 || pc.runs.length === 0 || (mine[0] !== undefined && !mine[0].cont && mine[0].group.l === (pc.runs[0]?.l ?? null)));
    }).join('');
    const title = `${kind === 'day' ? dayHtml(ctx, sid) : ctx.subjectHtml(sid)}${sub2 ? ` · ${sub2}` : ''}`;
    const sub = occ ? `<span dir="auto">${ctx.b(occ.hd)}</span>` : '';
    const i = keys.indexOf(sid);
    const playAll = all.some((r) => r.play) ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-btn-big ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
    // A summary on top: one line per card on this page (its count and hours), with the card's
    // closed language groups as sub-entries, so the day reads at a glance.
    const sumItems = prepared.map((pc, card) => {
      const mine = chunks.filter((c) => c.group.card === card);
      if (!mine.length || mine[0]!.cont) return '';
      const rows = mine.flatMap((c) => c.rows);
      const secs = rows.reduce((a, r) => a + (r.duration_s ?? 0), 0);
      const firstL = mine[0]!.group.l;
      const subs = mine.filter((c) => c.group.l && (c.group.l !== firstL || c.rows.length > OPEN_RUN) && !c.cont)
        .map((c) => `<li><a href="#card-${esc(pc.c.key)}-${c.group.l}">${ctx.t(c.group.l as 'he')}</a> <span class="n">${num(c.rows.length)}</span></li>`).join('')
        + (pc.c.brief && others(ctx, pc.portion).length ? `<li><a href="#card-${esc(pc.c.key)}-others">${bi(...NOTES_WORDS.others)}</a> <span class="n">${num(others(ctx, pc.portion).length)}</span></li>` : '');
      return `<li><a href="#card-${esc(pc.c.key)}">${ctx.b(pc.c.title)}</a> <span class="ms-n">${num(rows.length)}${secs ? ` · ${hours(secs)} ${ctx.t('hours')}` : ''}</span>${subs ? `<ol>${subs}</ol>` : ''}</li>`;
    }).filter(Boolean);
    const summary = sumItems.length >= 2 ? `<nav class="ms-secs ms-day-sum" data-sec-index aria-labelledby="day-sum-h"><h2 id="day-sum-h" class="ms-secs-h">${ctx.t('onThisPage')}</h2><ol>${sumItems.join('')}</ol></nav>` : '';
    const content = body
      ? `${summary}${playAll}${langChips(ctx, all)}<div class="ms-cards" data-ms-filterable>${body}</div>`
      : `<p class="ms-missing">${ctx.t('nothingToday')}</p>`;
    const streak = p['streak'] === true ? `<section class="ms-streak" data-ms-streak hidden><h2>${ctx.t('streak')}</h2><ol class="ms-streak-days" aria-hidden="true"></ol><p><span data-ms-streak-n>0</span> ${ctx.t('streakDays')}</p></section>` : '';
    return `<div data-ms-today-content data-ms-queue>${pageHead(ctx, title, sub)}${trailHtml(ctx, trail, unsplit)}${streak}${content}</div>${pagerHtml(ctx, paging)}${prevNext(ctx, nb(i - 1), nb(i + 1))}`;
  },
};
export default today;

/**
 * For the Worker: the site path for each luach day, following the route the site's `today` names.
 * `il`: Israel's parsha schedule (today.json `p_il`, used for visitors in Israel).
 */
export function todayTargets(ctx: SiteCtx, route: RouteConfig, exists: Set<string>, opts: { il?: boolean } = {}): string[] {
  const kindVar = route.path.includes(':cal') ? 'day' : route.path.includes(':parsha') ? 'parsha' : route.path.includes(':occ') ? 'occasion' : null;
  return ctx.days.map((d, i) => {
    for (let j = i; j < Math.min(ctx.days.length, i + 60); j++) {
      const day = ctx.days[j] as DayCopy;
      let path: string | null = null;
      if (kindVar === 'day') path = route.path.replace(':cal', day.cal.slice(4));
      else if (kindVar === 'parsha' && (opts.il ? day.parsha_il : day.parsha)[0]) path = route.path.replace(':parsha', ctx.sectionKey((opts.il ? day.parsha_il : day.parsha)[0] as Sid));
      else if (kindVar === 'occasion' && day.next_occ) path = route.path.replace(':occ', keyOf(ctx, 'occasion', day.next_occ.sid));
      else if (kindVar === null) path = route.path;
      if (path && exists.has(path)) return ctx.base + path;
    }
    return `${ctx.base}/`;
  });
}
