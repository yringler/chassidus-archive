/**
 * `/r/<id>`: the page of one recording (concept-static.md#recording-rid). A1.
 * Works with JavaScript off: the player is `<audio controls>` inside `<tlt-player>`.
 */
import { playback } from '@tlt/data-client';
import { isRebbe, type Ordinal, type PlaySource, type RecordingDetail, type Subject } from '@tlt/data/types';
import { definePage, otzerTermHasPage, type Crumb, type Ctx, type Model } from '../build/contract';
import { LANG_NAMES, S, SRC_NAMES } from '../build/strings';
import { attrJson } from '../build/html';
import { speakerTarget, speakerTrail } from './a2/list';
import { sibs } from './a2/secs';
import { partOf, portionId } from './a2/tanya';
import { aidRows } from './a2/aids';
import { notesBlock, notesLine } from './a2/notes';
import { TANYA_CYCLE } from '../build/strings';
import { recordingBlock as zichronosBlock, recordingCrumbs as zichronosCrumbs } from './a2/zichronos';

/** Parts of a class listed on a recording page before the list is windowed around the current part. */
const CLASS_WINDOW = 5;
const PIECE_OTHERS = 5;

/** A plain sentence per public flag (concept-static.md: `from_title:*` is not shown). */
const FLAG_NOTES: Record<string, readonly [string, string]> = {
  otzer_no_speaker: ['Otzer HaChassidus lists no speaker for this class.', 'באוצר החסידות לא צוין מגיד שיעור לשיעור זה.'],
  lang_conflict: ['The two source sites give different languages for this recording.', 'שני אתרי המקור מציינים שפות שונות להקלטה זו.'],
  same_bytes_different_author: [
    'The same audio file is listed under a different speaker elsewhere.',
    'אותו קובץ שמע מופיע במקום אחר תחת מגיד שיעור אחר.',
  ],
  possible_mislabel: ['The speaker or title of this recording may be mislabelled at the source.', 'ייתכן שמגיד השיעור או הכותרת שגויים במקור.'],
  hm_filename_names_other_speaker: [
    'The file name on Heichal Menachem names a different speaker.',
    'שם הקובץ בהיכל מנחם מזכיר מגיד שיעור אחר.',
  ],
  otzer_filename_names_other_speaker: [
    'The file name on Otzer HaChassidus names a different speaker.',
    'שם הקובץ באוצר החסידות מזכיר מגיד שיעור אחר.',
  ],
  otzer_id3_artist_conflict: [
    'The audio file’s own tags name a different speaker than Otzer HaChassidus.',
    'תגי קובץ השמע מציינים מגיד שיעור אחר מזה שבאוצר החסידות.',
  ],
};

const CLUSTER_KIND: Record<string, readonly [string, string]> = {
  cross_site: ['The same recording on the other site', 'אותה הקלטה באתר השני'],
  hm_same_url: ['Listed more than once on Heichal Menachem', 'מופיע יותר מפעם אחת בהיכל מנחם'],
  hm_same_md5: ['The same file, listed more than once on Heichal Menachem', 'אותו קובץ, מופיע יותר מפעם אחת בהיכל מנחם'],
  otzer_same_md5: ['The same file, listed more than once on Otzer HaChassidus', 'אותו קובץ, מופיע יותר מפעם אחת באוצר החסידות'],
  gurari_crosswalk: ['The same recording in Rabbi Gurary’s students’ archive', 'אותה הקלטה בארכיון תלמידי הרב גורארי'],
};

/** "Listen on Heichal Menachem" / "להאזנה בהיכל מנחם": a prefix joined to the source name in each language. */
function srcUi(ctx: Ctx, src: string, en: string, he: string): string {
  const n = SRC_NAMES[src] ?? [src, src];
  return ctx.ui(en + n[0], he + n[1]);
}

const isoDuration = (s: number) => `PT${Math.floor(s / 3600)}H${Math.floor((s % 3600) / 60)}M${s % 60}S`;
const httpsOnly = (u: string | null | undefined): u is string => typeof u === 'string' && u.startsWith('https://');

/** The deepest subject to hang the breadcrumbs on: a section, then a work, a piece, a parsha. */
export function crumbSubject(model: Model, r: Pick<RecordingDetail, 'section' | 'work' | 'piece_sid' | 'parsha'>): Subject | undefined {
  for (const sid of [...r.section, ...r.work, ...(r.piece_sid ? [r.piece_sid] : []), ...r.parsha]) {
    const s = model.subject(sid);
    if (s) return s;
  }
  return undefined;
}

/** Breadcrumbs for a page that belongs under a subject or a speaker, ending with `current`. With
 * neither, the best other place: the genre, the series, the source folder, else "Speaker not listed". */
export function recordingCrumbs(model: Model, ctx: Ctx, subject: Subject | undefined, speakerId: number | null, current: string, r?: RecordingDetail): Crumb[] {
  const under = (c: Crumb[]): Crumb[] => [...c, { label: current }];
  if (subject) {
    const c = ctx.crumbs(subject);
    const last = c[c.length - 1]!;
    c[c.length - 1] = { ...last, href: subject.path };
    return under(c);
  }
  const sp = model.speaker(speakerId);
  if (sp) return under([...speakerTrail(ctx, model, sp), { label: ctx.label(sp), href: sp.path }]);
  const genre = r?.genre.map((g) => model.subject(g)).find((g) => !!g && g.recordings > 0);
  if (genre) {
    const c = ctx.crumbs(genre);
    c[c.length - 1] = { ...c[c.length - 1]!, href: genre.path };
    return under(c);
  }
  const se = r ? model.seriesById(r.series_id) : undefined;
  if (se) return under([{ label: ctx.ui(...S.series), href: '/series', name: S.series[0] }, { label: ctx.seriesTitle(se) || ctx.esc(se.label), href: se.path }]);
  const hm = r?.hm_paths[0]?.map((id) => model.hmCategory(id)).filter((c): c is NonNullable<typeof c> => !!c && model.hmChildren(c.id).length > 0).pop();
  if (hm) return under([{ label: ctx.ui(...S.sources), href: '/sources', name: S.sources[0] }, { label: ctx.text(hm.title), href: `/sources/hm/${hm.id}`, name: hm.title }]);
  return under([{ label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] }, { label: ctx.ui(...S.noSpeaker), href: '/speakers/unlisted', name: S.noSpeaker[0] }]);
}

/** Player sources with the defaults left out (`id` = the recording itself, `mime` = audio/mpeg). */
export function slimSources(sources: readonly PlaySource[], id: string) {
  return sources.map((s) => ({ url: s.url, src: s.src, ...(s.id !== id ? { id: s.id } : {}), ...(s.mime !== 'audio/mpeg' ? { mime: s.mime } : {}) }));
}

/** The `Track` JSON for `<tlt-player data-track>` (packages/ui player core). */
function trackOf(model: Model, ctx: Ctx, r: RecordingDetail, next: RecordingDetail | undefined, prev: RecordingDetail | undefined) {
  const pb = playback(r, model.manifest.audio);
  const sp = model.speaker(r.speaker_id);
  const ref = (x: RecordingDetail | undefined, title: boolean) => (x ? { id: x.id, ...(title ? { title: x.title } : {}), href: `/r/${x.id}` } : null);
  return {
    pb,
    track: {
      id: r.id,
      title: r.title,
      ...(sp ? { artist: sp.name_en ?? sp.name_he ?? '' } : {}),
      sources: slimSources(pb.sources, r.id),
      link: pb.link,
      duration: r.duration_s,
      next: ref(next, true),
      prev: ref(prev, false),
    },
  };
}

function neighbours(model: Model, r: RecordingDetail): { next?: RecordingDetail; prev?: RecordingDetail } {
  const unit = model.unit(r.units[0]?.uid);
  const list: readonly Ordinal[] | undefined = unit?.r ?? model.seriesById(r.series_id)?.r;
  if (!list) return {};
  const k = list.indexOf(r.o);
  if (k < 0) return {};
  const next = list[k + 1];
  const prev = list[k - 1];
  return {
    ...(next !== undefined ? { next: model.rows[next] } : {}),
    ...(prev !== undefined ? { prev: model.rows[prev] } : {}),
  };
}

function prevNext(ctx: Ctx, model: Model, list: readonly Ordinal[], o: Ordinal): string {
  const k = list.indexOf(o);
  const prev = k > 0 ? model.rows[list[k - 1]!] : undefined;
  const next = k >= 0 ? model.rows[list[k + 1]!] : undefined;
  return sibs(ctx, {
    label: 'Series',
    prev: prev ? { href: `/r/${prev.id}`, label: ctx.label(prev) } : null,
    next: next ? { href: `/r/${next.id}`, label: ctx.label(next) } : null,
  });
}

/**
 * The player. `line`: the class notes' line under it (a2/notes.ts `notesLine`). The two stay in view while it plays, and
 * the source and download links stay behind in the page, so that nothing moves when play is pressed.
 */
function listen(ctx: Ctx, model: Model, r: RecordingDetail, line = ''): { html: string; playable: boolean } {
  const { next, prev } = neighbours(model, r);
  const { pb, track } = trackOf(model, ctx, r, next, prev);
  const first = pb.sources[0];
  const meta: string[] = [];
  // where each of its chapters begins: plays from there in place (client/seek.ts), or opens the page at it
  if (first) for (const { sid, s } of r.section_starts ?? []) {
    const at = model.subject(sid), t = Math.floor(s);
    if (at) meta.push(`<a href="?t=${t}" data-seek="${t}" data-rec="${ctx.esc(r.id)}">${ctx.label(at)} <bdi dir="ltr">${ctx.duration(t)}</bdi></a>`);
  }
  // a linked source plays from its own host, which the audio policy counts with ours (../../../../../linked/README.md)
  if (first) meta.push(`<span>${srcUi(ctx, r.src === 'emunas' || r.src === 'shaarhayichud' ? r.src : first.src, 'Playing from ', 'מושמע מ')}</span>`);
  if (first && pb.download)
    // Audio is on other hosts, where browsers ignore `download`: a new tab keeps this page (and its player) open.
    meta.push(`<a href="${ctx.esc(first.url)}" download target="_blank" rel="noopener">${ctx.ui(...S.download)}</a>`);
  if (pb.link && httpsOnly(pb.link.url))
    meta.push(
      `<a href="${ctx.esc(pb.link.url)}" rel="noopener external">${srcUi(ctx, pb.link.src, 'Listen on ', 'להאזנה ב')}</a>`,
    );
  // a gurari file that is also on R' Gourarie's Telegram channel (teacher.telegram_url, the mgourarie crosswalk)
  if (httpsOnly(r.teacher?.telegram_url))
    meta.push(`<a href="${ctx.esc(r.teacher.telegram_url)}" rel="noopener external">${srcUi(ctx, 'mgourarie', 'Also on ', 'גם ב')}</a>`);
  if (first) {
    return {
      playable: true,
      html:
        `<section class="listen${line ? ' stick' : ''}"><h2 id="listen-h" class="vh">${ctx.ui('Listen', 'האזנה')}</h2>` +
        `<tlt-player data-track='${attrJson(track)}'>` +
        `<audio controls preload="none" src="${ctx.esc(first.url)}"></audio>` +
        `</tlt-player>` +
        (line ? `${line}</section><p class="listen-meta">${meta.join('')}</p>` : `<p class="listen-meta">${meta.join('')}</p></section>`),
    };
  }
  if (pb.link && httpsOnly(pb.link.url)) {
    return {
      playable: false,
      html:
        `<section class="listen"><h2 id="listen-h" class="vh">${ctx.ui('Listen', 'האזנה')}</h2>` +
        (r.dead ? `<p>${ctx.ui('This file is not available from its source.', 'הקובץ אינו זמין במקור.')}</p>` : '') +
        `<p><a class="button-link" href="${ctx.esc(pb.link.url)}" rel="noopener external">${srcUi(ctx, pb.link.src, 'Listen on ', 'להאזנה ב')}</a></p></section>`,
    };
  }
  return { playable: false, html: '' };
}

/** A recording's language, linking to everything in it (no count: the link is not this recording's list). */
const langLink = (ctx: Ctx, l: string): string => `<a href="/languages/${l}">${ctx.ui(...LANG_NAMES[l]!)}</a>`;

function facts(ctx: Ctx, model: Model, r: RecordingDetail, extra: readonly [string, string][] = [], short = false): string {
  const rows: [string, string][] = [...extra];
  const lang = r.l ? LANG_NAMES[r.l] : undefined;
  if (short) {
    // factsLine() under the player has the language, the length and the source
  } else if (lang)
    rows.push([
      ctx.ui(...S.language),
      `${langLink(ctx, r.l!)}${r.spoken_lang ? '' : ` <span class="count">(${ctx.ui(...S.listedAs)}${r.lang && r.lang !== r.l ? ` ${ctx.text(r.lang)}` : ''})</span>`}`,
    ]);
  else if (r.spoken_lang_method === 'none_niggun') rows.push([ctx.ui(...S.language), ctx.ui(...S.noLanguageNiggun)]);
  if (r.duration_s !== null && !short) rows.push([ctx.ui(...S.duration), `<bdi dir="ltr">${ctx.duration(r.duration_s)}</bdi>`]);
  // a chazara: the farbrengen of the Rebbe it reviews (what it is about, not when it was given)
  const fb = r.farbrengen;
  if (fb && r.genre.includes('genre:chazara')) {
    const days = [...new Set(fb.days.map((d) => d.cal))].flatMap((sid) => { const s = model.subject(sid); return s ? [ctx.link(s)] : []; });
    const year = fb.days[0] ? model.subject(`year:${fb.days[0].year}`) : undefined;
    rows.push([ctx.ui('Reviews the Rebbe’s farbrengen of', 'חזרה על התוועדות הרבי'), [ctx.ui(ctx.esc(fb.label), ctx.esc(fb.label_he || fb.label)), days.join(', '), year ? ctx.link(year) : ''].filter(Boolean).join(' · ')]);
  }
  const src = SRC_NAMES[r.src];
  if (src && !short) rows.push([ctx.ui(...S.source), ctx.ui(...src)]);
  const t = r.teacher;
  if (t) {
    if (t.collection) rows.push([ctx.ui('Collection', 'אוסף'), ctx.text(t.collection)]);
    if (t.part_ref) rows.push([ctx.ui('Part in the catalog', 'חלק בקטלוג'), ctx.text(t.part_ref)]);
    if (t.recorded_date || t.hebrew_date)
      rows.push([ctx.ui('Date in the catalog', 'תאריך בקטלוג'), [t.hebrew_date, t.recorded_date].filter(Boolean).map((x) => ctx.text(x)).join(' · ')]);
    if (t.venue) rows.push([ctx.ui('Place', 'מקום'), ctx.text(t.venue)]);
  }
  return rows.length ? `<dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
}

/** Language, length and source in one line, for a page whose class notes come before the facts. */
function factsLine(ctx: Ctx, r: RecordingDetail): string {
  const lang = r.l ? LANG_NAMES[r.l] : undefined;
  const src = SRC_NAMES[r.src];
  return `<p class="cn-facts">${[lang ? langLink(ctx, r.l!) : '', r.duration_s !== null ? `<bdi dir="ltr">${ctx.duration(r.duration_s)}</bdi>` : '', src ? ctx.ui(...src) : ''].filter(Boolean).join(' · ')}</p>`;
}

/** A closed section (C9 fold): the heading and its count in the summary, the body on demand. */
export function fold(ctx: Ctx, id: string, head: string, n: number | null, body: string): string {
  return `<details class="fold"><summary><h2 id="${id}">${head}</h2>${n !== null ? ` <span class="count">${ctx.count(n)}</span>` : ''}</summary>${body}</details>`;
}

function classes(ctx: Ctx, model: Model, r: RecordingDetail, folded = false): string {
  // An HM item filed in several leaf categories is one class: the same members, or the same title,
  // speaker and length (a folder cross-listed under several months). Each is shown once; the other
  // listings are folded into "Also listed as".
  const seen = new Map<string, string[]>();
  const units = r.units.map(({ uid }) => model.unit(uid)).filter((u): u is NonNullable<typeof u> => !!u);
  const shown: typeof units = [];
  for (const u of units) {
    const key = `${u.title}|${u.speaker_id}|${u.r.length}`;
    const same = shown.find((x) => x.r.join(',') === u.r.join(',') || `${x.title}|${x.speaker_id}|${x.r.length}` === key);
    if (same) {
      const l = seen.get(String(same.uid)) ?? [];
      l.push(ctx.link(u, `${ctx.text(u.title)} <span class="count">#${u.uid}</span>`));
      seen.set(String(same.uid), l);
    } else shown.push(u);
  }
  // The first class with its window of parts; any other class it is in as one line.
  const others = shown.slice(1).map((u) => {
    const k = u.r.indexOf(r.o);
    const also = seen.get(String(u.uid)) ?? [];
    return `<li id="u-${u.uid}">${ctx.link(u)} <span class="count">${ctx.ui(`part ${k + 1} of ${u.r.length}`, `חלק ${k + 1} מתוך ${u.r.length}`)}</span>${also.length ? ` <span class="count">(${ctx.ui('also listed as', 'מופיע גם כ')} ${also.join(', ')})</span>` : ''}</li>`;
  });
  return shown
    .slice(0, 1)
    .map((u) => {
      const uid = u.uid;
      const also = seen.get(String(uid)) ?? [];
      const k = u.r.indexOf(r.o);
      let from = 0;
      let to = u.r.length;
      if (u.r.length > CLASS_WINDOW) {
        from = Math.max(0, Math.min(k - Math.floor(CLASS_WINDOW / 2), u.r.length - CLASS_WINDOW));
        to = from + CLASS_WINDOW;
      }
      const rows = u.r
        .slice(from, to)
        .map((o) => ctx.recordingRow(o, { current: o === r.o, lead: '', speaker: model.rows[o]?.speaker_id !== u.speaker_id }))
        .join('');
      const extra: string[] = [];
      if (httpsOnly(u.pdf)) extra.push(`<a href="${ctx.esc(u.pdf)}" rel="noopener external">${ctx.ui('The class’s PDF', 'קובץ PDF של השיעור')}</a>`);
      if (u.courtesy)
        extra.push(
          `${ctx.ui('Courtesy of', 'באדיבות')} ` +
            (httpsOnly(u.courtesy_url) ? `<a href="${ctx.esc(u.courtesy_url)}" rel="noopener external">${ctx.text(u.courtesy)}</a>` : ctx.text(u.courtesy)),
        );
      // With class notes on the page the parts wait behind their heading: the series' previous and next stay in view.
      const body =
        `<ol class="recs parts" start="${from + 1}">${rows}</ol>` +
        (to - from < u.r.length ? `<p class="more"><a href="${ctx.esc(u.path)}">${ctx.ui(`All ${u.r.length} parts`, `כל ${u.r.length} החלקים`)}</a></p>` : '') +
        (also.length ? `<p class="count">${ctx.ui('Also listed as', 'מופיע גם כ')}: ${also.join(', ')}</p>` : '') +
        (extra.length ? `<p>${extra.join(' · ')}</p>` : '') +
        (others.length ? `<p class="count">${ctx.ui('Also in', 'גם ב')}:</p><ul class="also">${others.join('')}</ul>` : '');
      if (folded)
        return `<details class="fold"><summary><h2 id="u-${uid}">${ctx.ui('Class', 'שיעור')}: ${ctx.label(u)}</h2> <span class="count">${ctx.ui(`part ${k + 1} of ${u.r.length}`, `חלק ${k + 1} מתוך ${u.r.length}`)}</span></summary>${body}</details>`;
      return (
        `<section class="class"><h2 id="u-${uid}">${ctx.ui('Class', 'שיעור')}: ${ctx.link(u)} <span class="count">${ctx.ui(`part ${k + 1} of ${u.r.length}`, `חלק ${k + 1} מתוך ${u.r.length}`)}</span></h2>` +
        body +
        `</section>`
      );
    })
    .join('');
}

function series(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const s = model.seriesById(r.series_id);
  if (!s) return '';
  const k = s.r.indexOf(r.o);
  return (
    `<section><h2 id="series-h">${ctx.ui('Series', 'סדרה')}: ${ctx.link(s)}${k >= 0 ? ` <span class="count">${ctx.ui(`${k + 1} of ${s.r.length}`, `${k + 1} מתוך ${s.r.length}`)}</span>` : ''}</h2>` +
    prevNext(ctx, model, s.r, r.o) +
    `</section>`
  );
}

function sameRecording(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const c = r.cluster;
  if (!c) return '';
  const others = c.members.filter((id) => id !== r.id).map((id) => model.recording(id)).filter((x): x is RecordingDetail => !!x);
  if (!others.length) return '';
  const kind = CLUSTER_KIND[c.kind] ?? CLUSTER_KIND['cross_site']!;
  return (
    fold(ctx, 'same-h', ctx.ui(...kind), others.length, `<ul class="recs">${others
      .map((x) => ctx.recordingRow(x, { lead: `${ctx.ui(...(SRC_NAMES[x.src] ?? [x.src, x.src]))}${x.id === c.canonical ? ` (${ctx.ui('main page', 'העמוד הראשי')})` : ''}`, copies: false }))
      .join('')}</ul>`)
  );
}

function morePiece(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const p = model.piece(r.piece_sid);
  if (!p) return '';
  const others = p.r.filter((o) => o !== r.o && model.rows[o]?.speaker_id !== r.speaker_id);
  if (!others.length) return '';
  const subj = model.subject(p.sid);
  return (
    fold(
      ctx,
      'piece-h',
      ctx.ui('More on this piece, by other speakers', 'עוד על מאמר זה, ממגידי שיעור אחרים'),
      others.length,
      `<ul class="recs">${others
        .slice(0, PIECE_OTHERS)
        .map((o) => ctx.recordingRow(o))
        .join('')}</ul>` + (subj ? `<p class="more">${ctx.link(subj, `${ctx.ui('Every recording of', 'כל ההקלטות של')} ${ctx.label(subj)}`)}</p>` : ''),
    )
  );
}

/** "More by <speaker> on <subject>": the speaker's slice of the deepest subject that has one (C8 "Elsewhere"). */
function moreBy(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const sp = model.speaker(r.speaker_id);
  if (!sp) return '';
  for (const sid of [...r.section, ...r.work, ...(r.piece_sid ? [r.piece_sid] : []), ...r.parsha, ...r.cal, ...r.year, ...r.genre]) {
    const s = model.subject(sid);
    const href = s ? speakerTarget(model, sp.id, s) : null;
    if (s && href && href !== sp.path)
      return `<nav class="more" aria-label="Elsewhere"><a class="go" href="${ctx.esc(href)}">${ctx.ui('More by', 'עוד מאת')} ${ctx.pick(sp.name_he, sp.name_en)} ${ctx.ui('on', 'על')} ${ctx.label(s)}</a></nav>`;
  }
  return '';
}

function sourcePaths(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const items: string[] = [];
  for (const path of r.hm_paths) {
    // The last four levels: the source-tree pages (A2) hold the rest of the path.
    const segs = path.map((id) => model.hmCategory(id)).filter((c) => !!c).slice(-4);
    if (segs.length) items.push(`<li>${ctx.ui('Heichal Menachem', 'היכל מנחם')}: <span class="path">${segs.map((c) => `<span>${ctx.link(c)}</span>`).join('')}</span></li>`);
  }
  // Speaker and language terms have no source page; the speaker is in the heading already.
  const terms = r.ids.otzer_term_ids.map((id) => model.otzerTerm(id)).filter((t): t is NonNullable<typeof t> => !!t && otzerTermHasPage(t));
  if (terms.length) items.push(`<li>${ctx.ui('Otzer HaChassidus', 'אוצר החסידות')}: ${terms.map((t) => ctx.link(t)).join(', ')}</li>`);
  return items.length
    ? fold(ctx, 'src-h', ctx.ui('Where it sits on the source site', 'היכן הוא באתר המקור'), items.length, `<ul class="src-path">${items.join('')}</ul>`)
    : '';
}

/**
 * A daily-Tanya row (`tanya_portion`, pipeline d1-10): the chapter(s) its portion is part of, each
 * linked to the chapter page, and the portion's entry there (`#ty-<tyid>`: every class on this day's
 * portion). The cycle is the portion's (`TanyaYomiPortion.cycle`, else the row's `tanya_cycle`), never a date's.
 */
function tanyaPortion(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const tp = r.tanya_portion;
  const chs = tp?.chapters.filter((c) => model.subject(c.sid)) ?? [];
  if (!tp || !chs.length) return '';
  const first = model.subject(chs[0]!.sid)!;
  const cycle = model.tanyaPortion(tp.tyid)?.cycle ?? r.tanya_cycle?.cycle;
  const cy = cycle ? ` <span class="count">(${ctx.ui(...TANYA_CYCLE[cycle])})</span>` : '';
  return (
    `<p class="lede ty-of"><span>${ctx.ui('Part of', 'חלק מ')}: ${chs.map((c) => partOf(ctx, model, c, { full: true })).join(` ${ctx.ui('and', 'ו')} `)}${cy}</span>` +
    `<span><a href="${ctx.esc(first.path)}#${portionId(tp.tyid)}">${ctx.ui('The other classes on this day’s portion', 'שאר השיעורים על השיעור היומי הזה')}</a></span></p>`
  );
}

function notes(ctx: Ctx, r: RecordingDetail): string {
  const n = r.flags.map((f) => FLAG_NOTES[f]).filter((x) => !!x);
  if (!n.length) return '';
  return `<section><h2 id="notes-h">${ctx.ui('Notes', 'הערות')}</h2>${[...new Set(n)].map((x) => `<p class="note">${ctx.ui(...x)}</p>`).join('')}</section>`;
}

/** A joint class: ", with <the others its title names>". A speaker with no class of his own has no page, so only his name. */
function coSpeakers(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const others = (r.co_speakers ?? []).map((id) => model.speaker(id)).filter((s) => s !== undefined);
  if (!others.length) return '';
  return `${ctx.ui(', with ', ', עם ')}${others.map((s) => (s.recordings > 0 ? ctx.link(s) : ctx.label(s))).join(', ')}`;
}

export function renderRecording(model: Model, ctx: Ctx, r: RecordingDetail, path: string): string {
  const sp = model.speaker(r.speaker_id);
  const canon = r.cluster && !r.canonical ? model.recording(r.cluster.canonical) : undefined;
  const titleText = r.title || `#${r.id}`;
  const n = model.notes(r.id);
  const heading =
    `<h1${n ? ' class="cn-h1"' : ''} dir="${/[\u05d0-\u05ea]/.test(r.title) && r.l !== 'en' ? 'rtl' : 'ltr'}">${ctx.label(r)}</h1>` +
    `<p class="lede">` +
    (r.part_no !== null ? `<span>${ctx.ui(...S.part)} ${r.part_no}</span>` : '') +
    `<span>${sp ? ctx.link(sp) : ctx.ui(...S.noSpeaker)}${coSpeakers(ctx, model, r)}</span>` +
    `</p>`;
  const teach = ctx.chips(r, { grouped: true });
  const z = zichronosBlock(ctx, model, r);
  const cn = notesBlock(ctx, model, r, n);
  const { html: player, playable } = listen(ctx, model, r, n && cn ? notesLine(ctx, n) : '');
  const main =
    heading +
    (canon
      ? `<p class="note">${ctx.ui('This is a copy of another listing.', 'זהו עותק של רישום אחר.')} ${ctx.link(canon, ctx.ui('Main page', 'העמוד הראשי'))}</p>`
      : '') +
    tanyaPortion(ctx, model, r) +
    player +
    (cn ? factsLine(ctx, r) : '') +
    aidRows(ctx, model, model.aids.recordings[r.id]) +
    cn +
    z.head +
    facts(ctx, model, r, z.facts, !!cn) +
    z.tail +
    (teach && cn ? fold(ctx, 'teach-h', ctx.ui('What it teaches', 'במה עוסק השיעור'), null, teach + moreBy(ctx, model, r)) : teach ? `<section><h2 id="teach-h">${ctx.ui('What it teaches', 'במה עוסק השיעור')}</h2>${teach}${moreBy(ctx, model, r)}</section>` : '') +
    classes(ctx, model, r, !!cn) +
    series(ctx, model, r) +
    sameRecording(ctx, model, r) +
    morePiece(ctx, model, r) +
    sourcePaths(ctx, model, r) +
    notes(ctx, r) +
    (r.transcript ? `<section id="transcript" aria-label="Transcript"></section>` : '');

  const audio: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'AudioObject',
    name: titleText,
  };
  if (r.duration_s !== null) audio['duration'] = isoDuration(r.duration_s);
  if (r.l) audio['inLanguage'] = r.l;
  if (sp) audio['creator'] = { '@type': sp.is_person || isRebbe(sp) ? 'Person' : 'Organization', name: (isRebbe(sp) ? model.speakers.find((x) => x.role === 'rebbe') : undefined)?.name_en ?? sp.name_en ?? sp.name_he };
  if (r.play?.src === 'r2') audio['contentUrl'] = r.play.url;

  return ctx.layout({
    title: titleText,
    path,
    main,
    crumbs: r.zichronos ? zichronosCrumbs(ctx, model, r, ctx.label(r)) : recordingCrumbs(model, ctx, crumbSubject(model, r), r.speaker_id, ctx.label(r), r),
    ...(canon ? { canonical: `/r/${canon.id}` } : {}),
    description: [titleText, sp?.name_en ?? sp?.name_he].filter(Boolean).join(' · '),
    jsonLd: [audio],
    scripts: playable ? ['player.js'] : [],
    explore: '/browse',
    bodyClass: 'page-recording',
  });
}

export default definePage<Ordinal>({
  routes: (model) => model.rows.map((r) => ({ path: `/r/${r.id}`, data: r.o })),
  render: (route, model, ctx) => renderRecording(model, ctx, model.rows[route.data]!, route.path),
});
