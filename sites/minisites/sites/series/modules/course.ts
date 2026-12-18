/**
 * series' course pages (`/c/:series/`): one course as a rail of stations, every class of
 * 10 h or more. Classes in order (otzer: by class, parts in part order; HM: by chapter
 * category), missing part numbers as empty stations, parts whose recording is filed under
 * another course as hollow stations with a link. An otzer group of more than 40 classes is a
 * *library*: each class is its own short course with its own counter.
 *
 * Shape (DESIGN §3 collections #4, C2, C6): classes are closed groups (`c-<n>`, with an index
 * past 8) when the page holds more than 20 classes; a class of more than 40 parts has its parts
 * in runs inside. A page whose classes are mostly single recordings is one rail in runs of
 * about 20 under a part strip (`p-<n>`). A course with volumes (lib.ts courseVolumes) is an
 * overview of its volumes, each volume its own page (`v<k>/`). Over 200 classes without
 * volumes: two pages in course order, the index the same on both.
 *
 * Progress is the framework's `[data-ms-course]` counter over an id shard (whole course, every
 * page) and the `.is-heard` marks on rows; next-up is series.js (`data-sr-next`), since a
 * course's pages are not all `page/<n>/`.
 * params: none.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type Crumb, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { group, INDEX_MIN, pagerHtml, pageTitle, partLabel, secAllButton, sectionIndex, siblings, type Sec } from '../../../framework/modules/util';
import {
  allCourses, avgMin, courseOfRow, courseVolumes, courseById, courseHref, cycleOf, yearHtml, courseLabel, coursePages, courseShards, hoursHtml, langHtml, link, PACES, pageIds,
  paceText, partHtml, scriptTag, seferHref, speakerLink, t2, T, teacherHref, type ClassGroup, type Course, type CoursePage, type PageChunk, type Station, type VolumeRun,
} from './lib';

interface Data { id: string; at: number }

const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';
/** Stations in one run of a long rail (C6). */
const RUN = 20;
/** A class group with more stations than this has its parts in runs inside. */
const RANGE_MIN = 40;
/** A page with more classes than this groups them in runs of about 20 classes. */
const BUCKET_MIN = 8;

/** Where a canonical row sits: its course page (with the anchor), else the archive. */
function rowHref(ctx: SiteCtx, r: RecordingDetail): string {
  // Its pass when it has one, else its series (lib.ts courseKeyOf).
  const c = courseOfRow(ctx, r);
  const base = c ? courseHref(ctx, c.id) : null;
  if (c && base) {
    const at = pageIds(ctx, c).findIndex((ids) => ids.includes(r.id));
    if (at >= 0) return `${base}${coursePages(ctx, c)[at]?.sub ?? ''}#r${encodeURIComponent(r.id)}`;
  }
  return ctx.archiveUrl(r.id);
}

function station(ctx: SiteCtx, x: Station, cls: ClassGroup): string {
  if (x.kind === 'row') {
    const many = cls.stations.length > 1;
    const lab = x.part !== null && many ? partLabel(x.part) : null;
    return ctx.row(x.r, lab).replace('<li class="ms-row', '<li class="sr-st ms-row');
  }
  if (x.kind === 'gap') {
    return `<li class="sr-st sr-gap"><span class="sr-gap-n">${partHtml(x.part)}</span> <span class="sr-gap-t">${ctx.b({ en: 'not in the archive', he: 'אינו בארכיון' })}</span></li>`;
  }
  const n = x.part !== null ? `${partHtml(x.part)} ` : '';
  const href = x.canon ? rowHref(ctx, x.canon) : ctx.archiveUrl(x.r.id);
  return `<li class="sr-st sr-copy"><span class="sr-gap-n">${n}</span><a class="sr-gap-t" href="${esc(href)}">${ctx.b({ en: 'filed under another course', he: 'נמצא בקורס אחר' })}</a></li>`;
}

function classLabel(ctx: SiteCtx, c: Course, ch: PageChunk): string {
  const cl = c.classes[ch.ci] as ClassGroup;
  const n = `<span class="sr-cls-n num">${ch.ci + 1}</span>`;
  const t = cl.sid ? `<span class="sr-cls-t">${ctx.subjectHtml(cl.sid)}</span>`
    : cl.title ? `<span class="sr-cls-t" dir="auto">${esc(cl.title)}</span>`
    : c.kind === 'pass' ? `<span class="sr-cls-t">${ctx.b({ en: 'No chapter', he: 'בלי פרק' })}</span>`
    : c.s?.src === 'chasidut' ? `<span class="sr-cls-t sr-cls-none">${ctx.b({ en: 'No maamar or section in the data', he: 'ללא מאמר או ענין בנתונים' })}</span>` : '';
  const parts = cl.stations.length > 1 ? ` <span class="sr-cls-m">${num(cl.stations.length)} ${ctx.t('parts')}${cl.gaps ? `${sep}${num(cl.gaps)} ${t2(T.gaps)}` : ''}</span>` : '';
  const cont = ch.cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
  return `${n}${t}${cont}${parts}`;
}

/** A volume's name (the subject), or "Other" for classes on none. */
function volName(ctx: SiteCtx, v: VolumeRun): string {
  if (!v.vol) return ctx.t('other');
  // "חלק ה'" alone does not say which sefer: name the parent when the label does not.
  const s = ctx.subject(v.vol);
  const up = s && s.parent !== null ? ctx.model.subjects[s.parent] : undefined;
  const own = `${s?.label_he ?? ''} ${s?.label_en ?? ''}`;
  const named = up && [up.label_he, up.label_en].some((x) => x && own.includes(x));
  return up && !named ? `${ctx.subjectHtml(up.sid)} · ${ctx.subjectHtml(v.vol)}` : ctx.subjectHtml(v.vol);
}
function volPlain(ctx: SiteCtx, v: VolumeRun): { en: string; he: string } {
  if (!v.vol) return { en: 'Other', he: 'אחר' };
  const s = ctx.subject(v.vol);
  return { en: s?.label_en ?? s?.label_he ?? v.vol, he: s?.label_he ?? s?.label_en ?? v.vol };
}

const rail = (items: string, n: number) => `<ul class="ms-list sr-rail${n > 12 ? ' ms-list-c' : ''}" data-ms-list data-ms-marks>${items}</ul>`;

/** "Parts 21–40" (bilingual): positions in the rail, which part numbers may not match. */
function runLabel(ctx: SiteCtx, from: number, to: number): string {
  return `${ctx.t('parts').replace(/<span class="ui-en">([^<]*)<\/span>/, (_m, w: string) => `<span class="ui-en">${w.charAt(0).toUpperCase()}${w.slice(1)}</span>`)} ${num(from)}–${num(to)}`;
}

/** Even runs of about RUN: 41 stations are 14 + 14 + 13, not 20 + 20 + 1. */
function runs<T>(l: T[], min = 1): T[][] {
  const size = Math.ceil(l.length / Math.max(min, Math.ceil(l.length / RUN)));
  const out: T[][] = [];
  for (let i = 0; i < l.length; i += size) out.push(l.slice(i, i + size));
  return out;
}

/** One class's stations; a long class in closed runs (nested groups, ids `c-<n>-p-<from>`). */
function classBody(ctx: SiteCtx, c: Course, ch: PageChunk, nested = false): string {
  const cl = c.classes[ch.ci] as ClassGroup;
  const rows = ch.stations.filter((x) => x.kind === 'row').length;
  const pr = c.library && rows > 1 ? `<div class="ms-progress" data-ms-progress><progress max="${rows}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(rows)} ${ctx.t('heard')}</span></div>` : '';
  let inner: string;
  if (ch.stations.length > RANGE_MIN && !nested) {
    let at = ch.start;
    inner = runs(ch.stations).map((rs) => {
      const from = at + 1;
      at += rs.length;
      return group(runLabel(ctx, from, at), rail(rs.map((x) => station(ctx, x, cl)).join(''), rs.length), { id: `c-${ch.ci + 1}-p-${from}`, count: rs.filter((x) => x.kind === 'row').length, level: 3, open: false });
    }).join('');
  } else inner = rail(ch.stations.map((x) => station(ctx, x, cl)).join(''), ch.stations.length);
  return c.library ? `<div class="sr-sub" data-ms-course>${pr}${inner}</div>` : inner;
}

/**
 * The rows of one page. Classes as closed groups (with an index past 8, listing the other page's
 * classes too); a page of mostly one-recording classes as one rail in runs (C6).
 */
function body(ctx: SiteCtx, c: Course, cp: CoursePage, base: string): string {
  const chunks = cp.chunks;
  const single = chunks.filter((ch) => (c.classes[ch.ci] as ClassGroup).stations.length <= 1).length;
  const stations = chunks.reduce((a, ch) => a + ch.stations.length, 0);
  if (chunks.length === 1 || single >= 0.8 * chunks.length) {
    const all = chunks.flatMap((ch) => ch.stations.map((x) => station(ctx, x, c.classes[ch.ci] as ClassGroup)));
    if (all.length <= 12) return rail(all.join(''), all.length);
    // Positions continue from the pages before (part strip numbering across the course).
    const before = coursePages(ctx, c).filter((p) => p.vol === cp.vol && p.page < cp.page).reduce((a, p) => a + p.chunks.reduce((b, ch) => b + ch.stations.length, 0), 0);
    let at = before;
    const rs = runs(all, 2).map((items) => {
      const from = at + 1;
      at += items.length;
      return { id: `p-${from}`, label: runLabel(ctx, from, at), count: items.length, body: rail(items.join(''), items.length) } satisfies Sec;
    });
    const strip = `<nav class="ms-strip" data-sec-index data-grid="parts" aria-label="Parts" data-he-label="חלקים"><ol>${rs.map((r) => `<li><a href="#${r.id}">${num(Number(r.id.slice(2)))}–${num(Number(r.id.slice(2)) + r.count - 1)}</a></li>`).join('')}</ol></nav>`;
    return strip + groupsHtml(ctx, rs, stations, false);
  }
  // The other page of a two-page list: its groups as index entries linking there.
  const others = coursePages(ctx, c).filter((p) => p.vol === cp.vol && p !== cp);
  const many = (p: CoursePage) => p.chunks.length > BUCKET_MIN;
  const secsOf = (p: CoursePage, href?: string): Sec[] => {
    const one = (ch: PageChunk): Sec => {
      const id = ch.cont ? `c-${ch.ci + 1}-${ch.start + 1}` : `c-${ch.ci + 1}`;
      const count = ch.stations.filter((x) => x.kind === 'row').length;
      return href ? { id, label: classLabel(ctx, c, ch), count, href: `${href}#${id}` } : { id, label: classLabel(ctx, c, ch), count, body: classBody(ctx, c, ch) };
    };
    if (!many(p)) return p.chunks.map(one);
    // Many classes: runs of about 20 classes, each a closed group with its classes inside.
    return runs(p.chunks, 2).map((chs) => {
      const a = (chs[0] as PageChunk).ci + 1;
      const z = (chs[chs.length - 1] as PageChunk).ci + 1;
      const id = `k-${a}`;
      const label = `${t2(T.classesH)} ${num(a)}–${num(z)}`;
      const count = chs.reduce((n, ch) => n + ch.stations.filter((x) => x.kind === 'row').length, 0);
      if (href) return { id, label, count, href: `${href}#${id}` };
      const st = chs.reduce((n, ch) => n + ch.stations.length, 0);
      const inner = chs.map((ch) => group(classLabel(ctx, c, ch), classBody(ctx, c, ch, true), { id: ch.cont ? `c-${ch.ci + 1}-${ch.start + 1}` : `c-${ch.ci + 1}`, count: ch.stations.filter((x) => x.kind === 'row').length, level: 3, open: st <= 12 })).join('');
      return { id, label, count, body: inner };
    });
  };
  const secs: Sec[] = [
    ...others.filter((p) => p.page < cp.page).flatMap((p) => secsOf(p, base + p.sub)),
    ...secsOf(cp),
    ...others.filter((p) => p.page > cp.page).flatMap((p) => secsOf(p, base + p.sub)),
  ];
  return groupsHtml(ctx, secs, stations, others.length > 0 || secs.length > INDEX_MIN || many(cp));
}

/**
 * Groups closed when the page holds more than 12 stations in two or more groups (a station
 * line is about 44 px, gaps and copies included, so the framework's row count is not enough);
 * the index first when asked; entries with `href` are index-only.
 */
function groupsHtml(ctx: SiteCtx, secs: Sec[], stations: number, index: boolean): string {
  const inBody = secs.filter((x) => x.body);
  const closed = inBody.length >= 2 && stations > 12;
  const idx = index ? sectionIndex(ctx, secs) : closed ? `<p class="ms-secs-bar">${secAllButton(ctx)}</p>` : '';
  return idx + inBody.map((x) => group(x.label, x.body as string, { id: x.id, count: x.count, level: 2, open: !closed })).join('');
}

/** The overview of a course with volumes: each volume, its classes and sub-courses, linking to its page. */
function volIndex(ctx: SiteCtx, c: Course, base: string): string {
  const vs = courseVolumes(ctx, c) ?? [];
  const li = vs.map((v, i) => {
    const subs = v.last - v.first + 1;
    return `<li><a href="${esc(`${base}v${i + 1}/`)}" data-sec-out>${volName(ctx, v)}</a> <span class="ms-n" data-n="${v.rows}">${num(v.rows)}</span> <span class="sr-q">${t2(T.classes)}${c.library ? `${sep}${num(subs)} ${ctx.b({ en: 'sub-courses', he: 'תת־קורסים' })}` : ''}</span></li>`;
  }).join('');
  return `<nav class="sr-vols sr-vols-main" data-sec-index aria-labelledby="sr-vols-h"><h2 id="sr-vols-h">${ctx.b({ en: 'Volumes', he: 'כרכים' })}</h2><ol class="sr-vols-l">${li}</ol></nav>`;
}

function pace(ctx: SiteCtx, c: Course, shard: string): string {
  const radios = PACES.map((m) => `<input type="radio" name="sr-pace" id="sr-pace-${m}" value="${m}"${m === 30 ? ' checked' : ''}><label for="sr-pace-${m}"><span class="num">${m}</span> ${ctx.t('minutes')}</label>`).join('');
  const outs = PACES.map((m) => {
    const [en, he] = paceText(c.seconds, m);
    return `<span class="sr-pace-o" data-m="${m}"><span class="ui-en">At ${m} minutes a day you finish in <b data-sr-v="en">${en}</b>.</span><span class="ui-he" lang="he" dir="rtl">ב־${m} דקות ביום תסיימו בעוד <b data-sr-v="he">${he}</b>.</span></span>`;
  }).join('');
  return `<section class="sr-pace" data-sr-pace="${esc(shard)}" data-sr-total="${c.seconds}" aria-labelledby="sr-pace-h"><h2 id="sr-pace-h">${ctx.b({ en: 'Pace', he: 'קצב' })}</h2><fieldset class="sr-pace-pick"><legend>${ctx.b({ en: 'Minutes a day', he: 'דקות ביום' })}</legend>${radios}</fieldset><p class="sr-pace-out" aria-live="polite">${outs}</p></section>`;
}

function legend(ctx: SiteCtx, c: Course): string {
  const bits: string[] = [];
  if (c.kind === 'pass') {
    bits.push(`<li>${ctx.b({ en: 'One pass through the sefer in one year: the classes in the order he taught them (the data’s place of each class in the pass), under the chapter each one is on.', he: 'מחזור אחד על הספר בשנה אחת: השיעורים לפי סדר הלימוד (מקומו של כל שיעור במחזור, כפי שהוא בנתונים), תחת הפרק שעליו הוא.' })}</li>`);
    return `<ul class="sr-legend">${bits.join('')}</ul>`;
  }
  if (c.gaps) bits.push(`<li><span class="sr-key sr-key-gap" aria-hidden="true"></span>${ctx.b({ en: `${num(c.gaps)} part numbers are missing from the recording set. They are shown as empty stations, where they would be.`, he: `${num(c.gaps)} מספרי חלקים חסרים בהקלטות. הם מוצגים כתחנות ריקות, במקומם.` })}</li>`);
  if (c.copies) bits.push(`<li><span class="sr-key sr-key-copy" aria-hidden="true"></span>${ctx.b({ en: `${num(c.copies)} parts are the same recording as one filed under another course; they are listed there once, with a link here.`, he: `${num(c.copies)} חלקים הם אותה הקלטה שמתויקת בקורס אחר; הם מופיעים שם פעם אחת, וכאן קישור אליהם.` })}</li>`);
  if (c.numbered < 0.5) bits.push(`<li>${ctx.b({ en: 'The source does not number these classes, so gaps cannot be checked.', he: 'המקור אינו ממספר שיעורים אלה, ולכן אי אפשר לבדוק פערים.' })}</li>`);
  return bits.length ? `<ul class="sr-legend">${bits.join('')}</ul>` : '';
}

function twin(ctx: SiteCtx, c: Course): string {
  if (!c.s) return '';
  const t = c.s.links.filter((l) => l.tier === 'A').map((l) => courseById(ctx, l.id)).filter((x): x is Course => !!x);
  if (!t.length) return '';
  const items = t.map((o) => link(courseHref(ctx, o.id), courseLabel(ctx, o).html)).join(', ');
  return `<p class="sr-twin">${ctx.b({ en: 'The same course, as the other site files it:', he: 'אותו קורס, כפי שהאתר השני מתייק אותו:' })} ${items}</p>`;
}

/**
 * A pass's way up to its cycle (the other years) and across to the teacher's own site, where
 * site.json names one for the pass's speaker and work (`params.own`: [{speaker, works, year_href
 * with :year, year_label}]; the pass's `pass.year` fills `:year`).
 */
interface Own { speaker: number; works: string[]; year_href?: string; year_label?: { en: string; he: string } }
function passLinks(ctx: SiteCtx, c: Course, route: { params?: Record<string, unknown> }): string {
  if (c.kind !== 'pass' || !c.pass) return '';
  const p = c.pass;
  const bits: string[] = [];
  const y = cycleOf(ctx, c);
  const yh = y ? courseHref(ctx, y.id) : null;
  if (y && yh) {
    const at = y.passes.indexOf(c);
    bits.push(`<a href="${esc(yh)}">${ctx.b({ en: `Every year of this cycle (${y.passes.length} passes)`, he: `כל השנים של המחזור (${y.passes.length} מחזורים)` })}</a>`);
    const prev = y.passes[at - 1];
    const next = y.passes[at + 1];
    if (prev?.pass) bits.push(`<a rel="prev" href="${esc(courseHref(ctx, prev.id) ?? '#')}">${ctx.b({ en: 'Year before:', he: 'השנה הקודמת:' })} ${yearHtml(prev.pass.year)}</a>`);
    if (next?.pass) bits.push(`<a rel="next" href="${esc(courseHref(ctx, next.id) ?? '#')}">${ctx.b({ en: 'Year after:', he: 'השנה הבאה:' })} ${yearHtml(next.pass.year)}</a>`);
  }
  const own = ((route.params ?? {})['own'] as Own[] | undefined) ?? [];
  const o = own.find((x) => x.speaker === c.speaker && p.work !== null && x.works.includes(p.work));
  if (o?.year_href && o.year_label) bits.push(`<a href="${esc(o.year_href.replace(':year', String(p.year)))}">${ctx.b(o.year_label)}</a>`);
  return bits.length ? `<p class="sr-passnav">${bits.join(sep)}</p>` : '';
}

function courseTitle(ctx: SiteCtx, c: Course): { en: string; he: string } {
  const l = courseLabel(ctx, c);
  const sp = c.speaker !== null ? ctx.model.speakers.get(c.speaker) : undefined;
  return { en: `${l.plain.en}${sp?.name_en ? ` · ${sp.name_en}` : ''}`, he: `${l.plain.he}${sp?.name_he ? ` · ${sp.name_he}` : ''}` };
}

/** Breadcrumb: the site, the teacher's courses, the course (on a volume page). */
function trailOf(ctx: SiteCtx, c: Course, base: string, vol: boolean): Crumb[] {
  const out: Crumb[] = [{ href: `${ctx.base}/`, label: ctx.b(ctx.site.name) }];
  const th = teacherHref(ctx, c.speaker);
  if (th) out.push({ href: th, label: ctx.speakerHtml(c.speaker) });
  const y = cycleOf(ctx, c);
  const yh = y ? courseHref(ctx, y.id) : null;
  if (y && yh) out.push({ href: yh, label: `${y.work ? `${ctx.subjectHtml(y.work)} <span class="ms-sep" aria-hidden="true">·</span> ` : ''}${ctx.b({ en: 'Yearly cycle', he: 'מחזור שנתי' })}` });
  if (vol) out.push({ href: base, label: courseLabel(ctx, c).html });
  return out;
}

function pages(route: { path: string }, ctx: SiteCtx): PageSpec[] {
  if (!route.path.includes(':series')) throw new Error('site:course needs :series in the path');
  const out: PageSpec[] = [];
  for (const c of allCourses(ctx)) {
    const base = route.path.replace(':series', encodeURIComponent(c.id));
    const abs = ctx.base + base;
    const title = courseTitle(ctx, c);
    const runs = courseVolumes(ctx, c) ?? [];
    coursePages(ctx, c).forEach((cp, i) => {
      const v = cp.vol !== null ? runs[cp.vol] : undefined;
      const vt = v ? volPlain(ctx, v) : null;
      const t = vt ? { en: `${vt.en} · ${title.en}`, he: `${vt.he} · ${title.he}` } : title;
      out.push({
        path: base + cp.sub, vars: { series: c.id }, title: pageTitle(t, cp.page), data: { id: c.id, at: i } satisfies Data,
        trail: trailOf(ctx, c, abs, !!v), crumb: v ? volName(ctx, v) : courseLabel(ctx, c).html,
      });
    });
  }
  return out;
}

function render(page: PageSpec, route: { path: string; params?: Record<string, unknown> }, ctx: SiteCtx): string {
  const d = page.data as Data;
  const c = courseById(ctx, d.id) as Course;
  const l = courseLabel(ctx, c);
  const cps = coursePages(ctx, c);
  const cp = cps[d.at] as CoursePage;
  const base = ctx.base + route.path.replace(':series', encodeURIComponent(c.id));
  const sh = courseShards(ctx, c, pageIds(ctx, c), cps.map((p) => base + p.sub));
  const runs = courseVolumes(ctx, c) ?? [];
  const v = cp.vol !== null ? (runs[cp.vol] as VolumeRun) : null;
  const kind = c.library ? `<span class="sr-kind">${t2(T.library)}</span>`
    : c.kind === 'pass' && c.pass ? `<span class="sr-kind">${ctx.b({ en: 'Yearly pass', he: 'מחזור שנתי' })}</span>`
    : `<span class="sr-kind">${t2(T.course)}</span>`;
  const lang = langHtml(ctx, c.l);
  const sefer = c.work ? link(seferHref(ctx, c.work), ctx.subjectHtml(c.work)) : '';
  const meta = [speakerLink(ctx, c.speaker), sefer, lang].filter(Boolean).join(sep);
  const gapsTxt = c.kind === 'pass' ? ctx.b({ en: 'in the order taught', he: 'לפי סדר הלימוד' }) : c.numbered < 0.5 ? t2(T.unnumbered) : c.gaps ? `<span class="num">${num(c.gaps)}</span> ${t2(T.gaps)}` : t2(T.noGaps);
  const stats = `<span class="num">${num(c.rows.length)}</span> ${t2(T.classes)}${sep}${hoursHtml(c.seconds)} ${ctx.t('hours')}${sep}<span class="num">${num(avgMin(c))}</span> ${ctx.t('minutes')} ${t2(T.avg)}${sep}${gapsTxt}${c.library ? `${sep}<span class="num">${num(c.classes.length)}</span> ${ctx.b({ en: 'sub-courses', he: 'תת־קורסים' })}` : ''}`;
  const h1 = v ? `${volName(ctx, v)}<span class="sr-h1-of">${sep}${l.html}</span>` : l.html;
  const head = pageHead(ctx, h1, `${kind}${sep}${meta}`).replace('<header class="ms-pagehead">', '<header class="ms-pagehead sr-head">');
  const progress = `<div class="sr-progress" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(sh.ids)}"><progress max="${c.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(c.rows.length)} ${ctx.t('heard')}</span></div></div>`;
  const next = `<p class="sr-next ms-nextup" data-sr-next="${esc(sh.c)}" hidden></p>`;
  const first = d.at === 0;
  const libNote = c.library && first
    ? `<p class="sr-libnote">${ctx.b({ en: `This group holds ${num(c.s?.units ?? c.classes.length)} separate classes by one teacher on one sefer, so it is a library: each class below is a short course of its own.`, he: `בקבוצה זו ${num(c.s?.units ?? c.classes.length)} שיעורים נפרדים של מגיד שיעור אחד על ספר אחד, ולכן היא ספרייה: כל שיעור להלן הוא קורס קצר בפני עצמו.` })}</p>`
    : '';
  const playable = c.rows.some((r) => r.play) && !cp.overview;
  const bar = playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  const top = `<div class="sr-top" style="--line: var(--ms-line-${c.line})">${head}<p class="sr-stats">${stats}</p>${progress}${next}</div>`;
  const side = first ? `${libNote}${twin(ctx, c)}${passLinks(ctx, c, route)}${legend(ctx, c)}${pace(ctx, c, sh.c)}` : '';
  if (cp.overview) return `${top}${side}${volIndex(ctx, c, base)}${scriptTag(ctx)}`;
  const volNav = v
    ? siblings(ctx, {
      label: 'Volumes',
      prev: cp.vol && cp.vol > 0 ? { href: `${base}v${cp.vol}/`, label: volName(ctx, runs[cp.vol - 1] as VolumeRun) } : null,
      next: cp.vol !== null && cp.vol < runs.length - 1 ? { href: `${base}v${cp.vol + 2}/`, label: volName(ctx, runs[cp.vol + 1] as VolumeRun) } : null,
      at: [(cp.vol ?? 0) + 1, runs.length],
    })
    : '';
  const pbase = route.path.replace(':series', encodeURIComponent(c.id)) + (v ? `v${(cp.vol ?? 0) + 1}/` : '');
  const pager = pagerHtml(ctx, { base: pbase, page: cp.page, pages: cp.pages });
  const why = cp.pages > 1 && cp.page === 1
    ? `<p class="ms-note" data-paged-why>${ctx.b({ en: `The ${num(cp.chunks.length ? cps.filter((p) => p.vol === cp.vol).reduce((a, p) => a + p.chunks.reduce((b, ch) => b + ch.stations.filter((x) => x.kind === 'row').length, 0), 0) : 0)} classes are on ${cp.pages} pages in course order (200 a page); the index lists every class on both.`, he: `השיעורים מחולקים ל־${cp.pages} עמודים לפי סדר הקורס (200 בעמוד); המפתח מראה את כל השיעורים בשניהם.` })}</p>`
    : '';
  return `${top}${side}${volNav}${why}<div class="sr-course${c.library ? ' sr-lib' : ''}" data-ms-queue style="--line: var(--ms-line-${c.line})">${bar}${body(ctx, c, cp, base)}</div>${pager}${volNav ? volNav.replace('<nav class="ms-sibs"', '<nav class="ms-sibs ms-sibs-foot"') : ''}${scriptTag(ctx)}`;
}

const courseModule: ModuleDef = { name: 'site:course', pages, render };
export default courseModule;
