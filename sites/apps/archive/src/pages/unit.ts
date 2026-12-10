/**
 * `/c/<uid>`: a multi-part class as one playlist (concept-static.md#class-cuid). A1.
 * One-part classes have no page (units.json lists only classes of two or more).
 */
import { playback } from '@tlt/data-client';
import type { Ordinal, RecordingDetail, SubjectIndex, Unit, UnitId } from '@tlt/data/types';
import { definePage, type Ctx, type Model } from '../build/contract';
import { S, SRC_NAMES } from '../build/strings';
import { recordingCrumbs, slimSources } from './recording';
import { attrJson } from '../build/html';
import { groupMeta, LIST_MAX, orderedChunks } from './a2/list';
import { type Sec, sectionIndex, secs } from './a2/secs';
import { levelKeys } from './a2/scope';

/** Parts chained into "Play all" as whole tracks; later parts are opened by link. */
const CHAIN = 60;

/** Subjects every part shares (excluding pieces, which are per part). */
function sharedSubjects(model: Model, u: Unit): SubjectIndex[] {
  const [first, ...rest] = u.r.map((o) => model.index.f[o] ?? []);
  if (!first) return [];
  return first.filter((i) => rest.every((f) => f.includes(i)) && model.subjects[i]?.facet !== 'piece');
}

function track(model: Model, r: RecordingDetail) {
  const pb = playback(r, model.manifest.audio);
  const sp = model.speaker(r.speaker_id);
  return {
    id: r.id,
    title: r.title,
    ...(sp ? { artist: sp.name_en ?? sp.name_he ?? '' } : {}),
    sources: slimSources(pb.sources, r.id),
    link: pb.link,
    duration: r.duration_s,
  };
}

type Track = ReturnType<typeof track> & { next?: { id: string; title: string; href: string; track?: Track } | null };

/** The first playable part with the following parts chained as `next` (packages/ui Track). */
function playAll(model: Model, u: Unit): { first: RecordingDetail; track: Track } | null {
  const parts = u.r.map((o) => model.rows[o]!).filter((r) => playback(r, model.manifest.audio).sources.length);
  const first = parts[0];
  if (!first) return null;
  let next: Track['next'] = null;
  for (let k = parts.length - 1; k >= 1; k--) {
    const p = parts[k]!;
    next = k < CHAIN ? { id: p.id, title: p.title, href: `/r/${p.id}`, track: { ...track(model, p), next } } : { id: p.id, title: p.title, href: `/r/${p.id}` };
  }
  return { first, track: { ...track(model, first), next } };
}

/**
 * A class over `LIST_MAX` parts (Sicha Yomi, 990) keeps class order on one page, its consecutive
 * runs of one year and month under their own heading, with a contents line (the series page's
 * pattern for a long ordered list). '' when no year or month splits it.
 */
function partRuns(ctx: Ctx, model: Model, u: Unit): string {
  if (u.r.length <= LIST_MAX) return '';
  const keyOf = (o: Ordinal): SubjectIndex[] =>
    (['year', 'calendar'] as const).flatMap((k) => levelKeys(model, o, k, undefined).slice(0, 1).flatMap((e) => (e.k === 's' ? [e.i] : [])));
  const runs: { key: SubjectIndex[]; rows: Ordinal[] }[] = [];
  for (const o of u.r) {
    const key = keyOf(o);
    const last = runs[runs.length - 1];
    if (last && last.key.join() === key.join()) last.rows.push(o);
    else runs.push({ key, rows: [o] });
  }
  if (runs.length < 2) return '';
  const label = (key: SubjectIndex[]) => (key.length ? key.map((i) => ctx.label(model.subjects[i]!)).join(' · ') : ctx.ui('Other parts', 'חלקים נוספים'));
  let start = 1;
  const groups: Sec[] = runs.map((r, k) => {
    const sec: Sec = {
      id: `g-r${k + 1}`,
      label: label(r.key),
      n: r.rows.length,
      meta: `${ctx.ui(`parts ${start}–${start + r.rows.length - 1}`, `חלקים ${start}–${start + r.rows.length - 1}`)} · ${groupMeta(ctx, model, r.rows)}`,
      body: `<ol class="recs parts" start="${start}">${r.rows.map((o) => ctx.recordingRow(o, { lead: '', speaker: model.rows[o]?.speaker_id !== u.speaker_id })).join('')}</ol>`,
    };
    start += r.rows.length;
    return sec;
  });
  // Many runs (a daily class over years): one closed group per year, its months inside.
  const years: { key: string; head: SubjectIndex | null; runs: { r: (typeof runs)[number]; g: Sec }[] }[] = [];
  runs.forEach((r, k) => {
    const y = r.key.length === 2 ? r.key[0]! : null;
    const key = y === null ? '' : String(y);
    const last = years[years.length - 1];
    if (last && last.key === key) last.runs.push({ r, g: groups[k]! });
    else years.push({ key, head: y, runs: [{ r, g: groups[k]! }] });
  });
  if (groups.length > 12 && years.length >= 2 && years.length < groups.length / 2) {
    const top: Sec[] = years.map((y, k) => {
      const rows = y.runs.flatMap((x) => x.r.rows);
      const kids = y.runs.map(({ r, g }) => ({ ...g, label: r.key.length === 2 ? ctx.label(model.subjects[r.key[1]!]!) : g.label }));
      return {
        id: `g-y${k + 1}`,
        label: y.head === null ? ctx.ui('Other parts', 'חלקים נוספים') : ctx.label(model.subjects[y.head]!),
        n: rows.length,
        meta: groupMeta(ctx, model, rows),
        body: '',
        kids,
      };
    });
    return (
      sectionIndex(ctx, top.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { all: true }) +
      `<div class="groups" data-filter>${secs(ctx, top, { closed: true })}</div>`
    );
  }
  return (
    sectionIndex(ctx, groups.map((g) => ({ href: `#${g.id}`, label: g.label, n: g.n })), { all: true }) +
    `<div class="groups" data-filter>${secs(ctx, groups, { closed: true })}</div>`
  );
}

export function renderUnit(model: Model, ctx: Ctx, u: Unit, path: string): string {
  const sp = model.speaker(u.speaker_id);
  const total = u.r.reduce((s, o) => s + (model.rows[o]?.duration_s ?? 0), 0);
  const all = playAll(model, u);
  const shared = sharedSubjects(model, u);
  const match = model.unit(u.match);
  const extra: string[] = [];
  if (u.pdf?.startsWith('https://')) extra.push(`<a href="${ctx.esc(u.pdf)}" rel="noopener external">${ctx.ui('The class’s PDF', 'קובץ PDF של השיעור')}</a>`);
  if (u.courtesy)
    extra.push(
      `${ctx.ui('Courtesy of', 'באדיבות')} ` +
        (u.courtesy_url?.startsWith('https://') ? `<a href="${ctx.esc(u.courtesy_url)}" rel="noopener external">${ctx.text(u.courtesy)}</a>` : ctx.text(u.courtesy)),
    );
  const firstRow = model.rows[u.r[0]!];
  const subject = shared.map((i) => model.subjects[i]!).find((s) => s.facet === 'section') ?? shared.map((i) => model.subjects[i]!).find((s) => s.facet === 'work');
  const main =
    `<h1 dir="${/[\u05d0-\u05ea]/.test(u.title) ? 'rtl' : 'ltr'}">${ctx.text(u.title)}</h1>` +
    `<p class="lede"><span>${sp ? ctx.link(sp) : ctx.ui(...S.noSpeaker)}</span>` +
    `<span>${ctx.ui(`${u.r.length} parts`, `${u.r.length} חלקים`)}</span>` +
    (total ? `<span><bdi dir="ltr">${ctx.duration(total)}</bdi></span>` : '') +
    `<span>${ctx.ui(...(SRC_NAMES[u.src] ?? [u.src, u.src]))}</span></p>` +
    (all
      ? `<section class="listen"><h2 id="listen-h">${ctx.ui('Play all', 'השמע הכל')}</h2>` +
        `<tlt-player data-track='${attrJson(all.track)}' data-no-url-time>` +
        `<audio controls preload="none" src="${ctx.esc(all.track.sources[0]!.url)}"></audio></tlt-player></section>`
      : '') +
    `<section><h2 id="parts-h">${ctx.ui('Parts', 'חלקים')}</h2>` +
    (partRuns(ctx, model, u) || orderedChunks(ctx, model, u.r, { cls: 'recs parts', row: (o) => ({ lead: '', speaker: model.rows[o]?.speaker_id !== u.speaker_id }) })) +
    `</section>` +
    (extra.length ? `<p>${extra.join(' · ')}</p>` : '') +
    (shared.length ? `<section><h2 id="teach-h">${ctx.ui('What it teaches', 'במה עוסק השיעור')}</h2>${ctx.chips(shared)}</section>` : '') +
    (match
      ? `<section><h2 id="match-h">${ctx.ui('The same class on the other site', 'אותו שיעור באתר השני')}</h2><p>${ctx.link(match)} <span class="count">(${ctx.ui(
          ...(SRC_NAMES[match.src] ?? [match.src, match.src]),
        )})</span></p></section>`
      : '');
  return ctx.layout({
    title: u.title || `#${u.uid}`,
    path,
    main,
    crumbs: recordingCrumbs(model, ctx, subject, u.speaker_id ?? firstRow?.speaker_id ?? null, ctx.text(u.title), firstRow),
    description: [u.title, sp?.name_en ?? sp?.name_he].filter(Boolean).join(' · '),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: u.title,
        numberOfItems: u.r.length,
        itemListElement: u.r.map((o: Ordinal, k) => ({ '@type': 'ListItem', position: k + 1, url: ctx.abs(`/r/${model.rows[o]!.id}`) })),
      },
    ],
    scripts: all ? ['player.js'] : [],
    explore: '/browse',
    bodyClass: 'page-class',
  });
}

export default definePage<UnitId>({
  routes: (model) => model.units.map((u) => ({ path: u.path, data: u.uid })),
  render: (route, model, ctx) => renderUnit(model, ctx, model.unit(route.data)!, route.path),
});
