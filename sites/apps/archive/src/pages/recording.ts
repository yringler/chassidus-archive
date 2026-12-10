/**
 * `/r/<id>`: the page of one recording (concept-static.md#recording-rid). A1.
 * Works with JavaScript off: the player is `<audio controls>` inside `<tlt-player>`.
 */
import { playback } from '@tlt/data-client';
import type { Ordinal, PlaySource, RecordingDetail, Subject } from '@tlt/data/types';
import { definePage, otzerTermHasPage, type Crumb, type Ctx, type Model } from '../build/contract';
import { LANG_NAMES, S, SRC_NAMES } from '../build/strings';
import { attrJson } from '../build/html';

/** Parts of a class listed on a recording page before the list is windowed around the current part. */
const CLASS_WINDOW = 9;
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
  gurari_crosswalk: ['The same recording in Rabbi Gurary’s archive', 'אותה הקלטה בארכיון של הרב גורארי'],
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

/** Breadcrumbs for a page that belongs under a subject or a speaker, ending with `current`. */
export function recordingCrumbs(model: Model, ctx: Ctx, subject: Subject | undefined, speakerId: number | null, current: string): Crumb[] {
  if (subject) {
    const c = ctx.crumbs(subject);
    const last = c[c.length - 1]!;
    c[c.length - 1] = { ...last, href: subject.path };
    return [...c, { label: current }];
  }
  const sp = model.speaker(speakerId);
  if (sp) return [{ label: ctx.ui(...S.speakers), href: '/speakers', name: S.speakers[0] }, { label: ctx.label(sp), href: sp.path }, { label: current }];
  return [{ label: current }];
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

function prevNext(ctx: Ctx, model: Model, list: readonly Ordinal[], o: Ordinal, titles = true): string {
  const k = list.indexOf(o);
  const prev = k > 0 ? model.rows[list[k - 1]!] : undefined;
  const next = k >= 0 ? model.rows[list[k + 1]!] : undefined;
  if (!prev && !next) return '';
  return (
    `<ul class="nav-pn">` +
    (prev ? `<li class="prev"><a href="/r/${ctx.esc(prev.id)}" rel="prev">${ctx.ui('← Previous', '→ הקודם')}${titles ? `: ${ctx.label(prev)}` : ''}</a></li>` : '') +
    (next ? `<li class="next"><a href="/r/${ctx.esc(next.id)}" rel="next">${ctx.ui('Next', 'הבא')}${titles ? `: ${ctx.label(next)}` : ''} ${ctx.ui('→', '←')}</a></li>` : '') +
    `</ul>`
  );
}

function listen(ctx: Ctx, model: Model, r: RecordingDetail): { html: string; playable: boolean } {
  const { next, prev } = neighbours(model, r);
  const { pb, track } = trackOf(model, ctx, r, next, prev);
  const first = pb.sources[0];
  const meta: string[] = [];
  if (first) meta.push(`<span>${srcUi(ctx, first.src, 'Playing from ', 'מושמע מ')}</span>`);
  if (first && pb.download)
    meta.push(`<a href="${ctx.esc(first.url)}" download>${ctx.ui(...S.download)}</a>`);
  if (pb.link && httpsOnly(pb.link.url))
    meta.push(
      `<a href="${ctx.esc(pb.link.url)}" rel="noopener external">${srcUi(ctx, pb.link.src, 'Listen on ', 'להאזנה ב')}</a>`,
    );
  if (first) {
    return {
      playable: true,
      html:
        `<section class="listen"><h2 id="listen-h" class="vh">${ctx.ui('Listen', 'האזנה')}</h2>` +
        `<tlt-player data-track='${attrJson(track)}'>` +
        `<audio controls preload="none" src="${ctx.esc(first.url)}"></audio>` +
        `</tlt-player>` +
        `<p class="listen-meta">${meta.join('')}</p></section>`,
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

function facts(ctx: Ctx, r: RecordingDetail): string {
  const rows: [string, string][] = [];
  const lang = r.l ? LANG_NAMES[r.l] : undefined;
  if (lang)
    rows.push([
      ctx.ui(...S.language),
      `${ctx.ui(...lang)}${r.spoken_lang ? '' : ` <span class="count">(${ctx.ui(...S.listedAs)}${r.lang && r.lang !== r.l ? ` ${ctx.text(r.lang)}` : ''})</span>`}`,
    ]);
  if (r.duration_s !== null) rows.push([ctx.ui(...S.duration), `<bdi dir="ltr">${ctx.duration(r.duration_s)}</bdi>`]);
  const src = SRC_NAMES[r.src];
  if (src) rows.push([ctx.ui(...S.source), ctx.ui(...src)]);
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

function classes(ctx: Ctx, model: Model, r: RecordingDetail): string {
  // An HM item filed in several leaf categories with the same members is one class: show it once.
  const seen = new Set<string>();
  return r.units
    .map(({ uid }) => {
      const u = model.unit(uid);
      if (!u) return '';
      const key = u.r.join(',');
      if (seen.has(key)) return '';
      seen.add(key);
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
      return (
        `<section class="class"><h2 id="u-${uid}">${ctx.ui('Class', 'שיעור')}: ${ctx.link(u)}</h2>` +
        `<p class="lede"><span>${ctx.ui(`Part ${k + 1} of ${u.r.length}`, `חלק ${k + 1} מתוך ${u.r.length}`)}</span></p>` +
        `<ol class="recs parts" start="${from + 1}">${rows}</ol>` +
        (to - from < u.r.length ? `<p class="more"><a href="${ctx.esc(u.path)}">${ctx.ui(`All ${u.r.length} parts`, `כל ${u.r.length} החלקים`)}</a></p>` : '') +
        prevNext(ctx, model, u.r, r.o, false) +
        (extra.length ? `<p>${extra.join(' · ')}</p>` : '') +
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
    `<section><h2 id="series-h">${ctx.ui('Series', 'סדרה')}: ${ctx.link(s)}</h2>` +
    (k >= 0 ? `<p class="lede"><span>${ctx.ui(`${k + 1} of ${s.r.length}`, `${k + 1} מתוך ${s.r.length}`)}</span></p>` : '') +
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
    `<section><h2 id="same-h">${ctx.ui(...kind)}</h2>` +
    `<ul class="recs">${others
      .map((x) => ctx.recordingRow(x, { lead: `${ctx.ui(...(SRC_NAMES[x.src] ?? [x.src, x.src]))}${x.id === c.canonical ? ` (${ctx.ui('main page', 'העמוד הראשי')})` : ''}`, copies: false }))
      .join('')}</ul></section>`
  );
}

function morePiece(ctx: Ctx, model: Model, r: RecordingDetail): string {
  const p = model.piece(r.piece_sid);
  if (!p) return '';
  const others = p.r.filter((o) => o !== r.o && model.rows[o]?.speaker_id !== r.speaker_id);
  if (!others.length) return '';
  const subj = model.subject(p.sid);
  return (
    `<section><h2 id="piece-h">${ctx.ui('More on this piece, by other speakers', 'עוד על מאמר זה, ממגידי שיעור אחרים')}</h2>` +
    `<ul class="recs">${others
      .slice(0, PIECE_OTHERS)
      .map((o) => ctx.recordingRow(o))
      .join('')}</ul>` +
    (subj ? `<p class="more">${ctx.link(subj, `${ctx.ui('Every recording of', 'כל ההקלטות של')} ${ctx.label(subj)}`)}</p>` : '') +
    `</section>`
  );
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
    ? `<section><h2 id="src-h">${ctx.ui('Where it sits on the source site', 'היכן הוא באתר המקור')}</h2><ul class="src-path">${items.join('')}</ul></section>`
    : '';
}

function notes(ctx: Ctx, r: RecordingDetail): string {
  const n = r.flags.map((f) => FLAG_NOTES[f]).filter((x) => !!x);
  if (!n.length) return '';
  return `<section><h2 id="notes-h">${ctx.ui('Notes', 'הערות')}</h2>${[...new Set(n)].map((x) => `<p class="note">${ctx.ui(...x)}</p>`).join('')}</section>`;
}

export function renderRecording(model: Model, ctx: Ctx, r: RecordingDetail, path: string): string {
  const sp = model.speaker(r.speaker_id);
  const canon = r.cluster && !r.canonical ? model.recording(r.cluster.canonical) : undefined;
  const titleText = r.title || `#${r.id}`;
  const heading =
    `<h1 dir="${/[\u05d0-\u05ea]/.test(r.title) && r.l !== 'en' ? 'rtl' : 'ltr'}">${ctx.label(r)}</h1>` +
    `<p class="lede">` +
    (r.part_no !== null ? `<span>${ctx.ui(...S.part)} ${r.part_no}</span>` : '') +
    `<span>${sp ? ctx.link(sp) : ctx.ui(...S.noSpeaker)}</span>` +
    `</p>`;
  const { html: player, playable } = listen(ctx, model, r);
  const teach = ctx.chips(r, { grouped: true });
  const main =
    heading +
    (canon
      ? `<p class="note">${ctx.ui('This is a copy of another listing.', 'זהו עותק של רישום אחר.')} ${ctx.link(canon, ctx.ui('Main page', 'העמוד הראשי'))}</p>`
      : '') +
    player +
    facts(ctx, r) +
    (teach ? `<section><h2 id="teach-h">${ctx.ui('What it teaches', 'במה עוסק השיעור')}</h2>${teach}</section>` : '') +
    classes(ctx, model, r) +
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
  if (sp) audio['creator'] = { '@type': sp.is_person ? 'Person' : 'Organization', name: sp.name_en ?? sp.name_he };
  if (r.play?.src === 'r2') audio['contentUrl'] = r.play.url;

  return ctx.layout({
    title: titleText,
    path,
    main,
    crumbs: recordingCrumbs(model, ctx, crumbSubject(model, r), r.speaker_id, ctx.label(r)),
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
