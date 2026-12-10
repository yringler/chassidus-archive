/**
 * series' course pages (`/c/:series/`): one course as a rail of stations, every class of
 * 10 h or more. Classes in order (otzer: by class, parts in part order; HM: by chapter
 * category), missing part numbers as empty stations, parts whose recording is filed under
 * another course as hollow stations with a link. An otzer group of more than 40 classes is a
 * *library*: each class is its own short course with its own counter.
 *
 * Progress is the framework's: the `[data-ms-course]` counter over an id shard (whole course,
 * every page) and the `.is-heard` marks on rows, both from the shared heard set.
 * params: none.
 */
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { pagePath, pagerHtml, pageTitle, partLabel } from '../../../framework/modules/util';
import {
  allCourses, avgMin, courseVolumes, courseById, courseHref, courseLabel, courseShards, hoursHtml, langHtml, link, PACES, pageIds,
  pagesOf, paceText, partHtml, scriptTag, seferHref, speakerLink, t2, T, type ClassGroup, type Course, type PageChunk, type Station, type VolumeRun,
} from './lib';

interface Data { id: string; page: number; pages: number }

const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** Where a canonical row sits: its course page (with page and anchor), else the archive. */
function rowHref(ctx: SiteCtx, r: RecordingDetail): string {
  const c = r.series_id ? courseById(ctx, r.series_id) : undefined;
  const base = c ? courseHref(ctx, c.id) : null;
  if (c && base) {
    const at = pageIds(ctx, c).findIndex((ids) => ids.includes(r.id));
    if (at >= 0) return `${pagePath(base, at + 1)}#r${encodeURIComponent(r.id)}`;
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
  const t = cl.title ? `<span class="sr-cls-t" dir="auto">${esc(cl.title)}</span>` : '';
  const parts = cl.stations.length > 1 ? `<span class="sr-cls-m">${num(cl.stations.length)} ${ctx.t('parts')}${cl.gaps ? `${sep}${num(cl.gaps)} ${t2(T.gaps)}` : ''}</span>` : '';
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

/** The volume heading before chunk `k` of a page, when a run starts there (or the page starts in one). */
function volHead(ctx: SiteCtx, runs: VolumeRun[] | null, chunks: PageChunk[], k: number): string {
  if (!runs) return '';
  const ch = chunks[k] as PageChunk;
  const at = runs.findIndex((r) => ch.ci >= r.first && ch.ci <= r.last);
  const v = runs[at];
  if (!v) return '';
  const starts = ch.ci === v.first && ch.start === 0;
  if (!starts && k > 0) return '';
  const cont = starts ? '' : ` <span class="ms-cont">(${ctx.t('continued')})</span>`;
  return `<h2 class="sr-vol"${starts ? ` id="v-${at + 1}"` : ''}>${volName(ctx, v)}${cont} <span class="ms-n">${num(v.rows)}</span></h2>`;
}

function rail(ctx: SiteCtx, c: Course, chunks: PageChunk[]): string {
  const runs = courseVolumes(ctx, c);
  if (c.library) {
    const h = runs ? 'h3' : 'h2';
    return chunks
      .map((ch, k) => {
        const cl = c.classes[ch.ci] as ClassGroup;
        const rows = ch.stations.filter((x) => x.kind === 'row').length;
        const pr = rows > 1 ? `<div class="ms-progress" data-ms-progress><progress max="${rows}" value="0"></progress><span class="ms-progress-t"><span data-ms-heard>0</span> / ${num(rows)} ${ctx.t('heard')}</span></div>` : '';
        const items = ch.stations.map((x) => station(ctx, x, cl)).join('');
        return `${volHead(ctx, runs, chunks, k)}<section class="sr-sub" data-ms-course><${h} class="sr-cls">${classLabel(ctx, c, ch)}</${h}>${pr}<ul class="ms-list sr-rail" data-ms-list>${items}</ul></section>`;
      })
      .join('');
  }
  const items = chunks
    .map((ch, k) => {
      const cl = c.classes[ch.ci] as ClassGroup;
      const vh = volHead(ctx, runs, chunks, k);
      const label = c.classes.length > 1 && cl.stations.length > 1 ? `<li class="sr-cls" aria-hidden="false">${classLabel(ctx, c, ch)}</li>` : '';
      return (vh ? `<li class="sr-volli">${vh}</li>` : '') + label + ch.stations.map((x) => station(ctx, x, cl)).join('');
    })
    .join('');
  return `<ul class="ms-list sr-rail" data-ms-list data-ms-marks>${items}</ul>`;
}

/** Page 1 of a course with volume headings: the volumes with their class counts, linking to where each starts. */
function volToc(ctx: SiteCtx, c: Course, base: string): string {
  const runs = courseVolumes(ctx, c);
  if (!runs) return '';
  const pages = pagesOf(ctx, c);
  const li = runs.map((v, i) => {
    const p = pages.findIndex((pg) => pg.some((ch) => ch.ci === v.first && ch.start === 0));
    const href = `${ctx.base}${pagePath(base, p + 1)}#v-${i + 1}`;
    return `<li><a href="${esc(href)}">${volName(ctx, v)}</a> <span class="ms-n">${num(v.rows)}</span></li>`;
  }).join('');
  return `<nav class="sr-vols" aria-labelledby="sr-vols-h"><h2 id="sr-vols-h">${ctx.b({ en: 'Volumes', he: 'כרכים' })}</h2><ul class="sr-vols-l">${li}</ul></nav>`;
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
  if (c.gaps) bits.push(`<li><span class="sr-key sr-key-gap" aria-hidden="true"></span>${ctx.b({ en: `${num(c.gaps)} part numbers are missing from the recording set. They are shown as empty stations, where they would be.`, he: `${num(c.gaps)} מספרי חלקים חסרים בהקלטות. הם מוצגים כתחנות ריקות, במקומם.` })}</li>`);
  if (c.copies) bits.push(`<li><span class="sr-key sr-key-copy" aria-hidden="true"></span>${ctx.b({ en: `${num(c.copies)} parts are the same recording as one filed under another course; they are listed there once, with a link here.`, he: `${num(c.copies)} חלקים הם אותה הקלטה שמתויקת בקורס אחר; הם מופיעים שם פעם אחת, וכאן קישור אליהם.` })}</li>`);
  if (c.numbered < 0.5) bits.push(`<li>${ctx.b({ en: 'The source does not number these classes, so gaps cannot be checked.', he: 'המקור אינו ממספר שיעורים אלה, ולכן אי אפשר לבדוק פערים.' })}</li>`);
  return bits.length ? `<ul class="sr-legend">${bits.join('')}</ul>` : '';
}

function twin(ctx: SiteCtx, c: Course): string {
  const t = c.s.links.filter((l) => l.tier === 'A').map((l) => courseById(ctx, l.id)).filter((x): x is Course => !!x);
  if (!t.length) return '';
  const items = t.map((o) => link(courseHref(ctx, o.id), courseLabel(ctx, o).html)).join(', ');
  return `<p class="sr-twin">${ctx.b({ en: 'The same course, as the other site files it:', he: 'אותו קורס, כפי שהאתר השני מתייק אותו:' })} ${items}</p>`;
}

function pages(route: { path: string }, ctx: SiteCtx): PageSpec[] {
  if (!route.path.includes(':series')) throw new Error('site:course needs :series in the path');
  const out: PageSpec[] = [];
  for (const c of allCourses(ctx)) {
    const pages = pagesOf(ctx, c);
    const base = route.path.replace(':series', encodeURIComponent(c.id));
    const l = courseLabel(ctx, c);
    const sp = c.speaker !== null ? ctx.model.speakers.get(c.speaker) : undefined;
    const title = { en: `${l.plain.en}${sp?.name_en ? ` · ${sp.name_en}` : ''}`, he: `${l.plain.he}${sp?.name_he ? ` · ${sp.name_he}` : ''}` };
    pages.forEach((_, i) => out.push({ path: pagePath(base, i + 1), vars: { series: c.id }, title: pageTitle(title, i + 1), data: { id: c.id, page: i + 1, pages: pages.length } satisfies Data }));
  }
  return out;
}

function render(page: PageSpec, route: { path: string }, ctx: SiteCtx): string {
  const d = page.data as Data;
  const c = courseById(ctx, d.id) as Course;
  const l = courseLabel(ctx, c);
  const chunks = pagesOf(ctx, c)[d.page - 1] ?? [];
  const sh = courseShards(ctx, c, pageIds(ctx, c));
  const base = route.path.replace(':series', encodeURIComponent(c.id));
  const kind = c.library ? `<span class="sr-kind">${t2(T.library)}</span>` : `<span class="sr-kind">${t2(T.course)}</span>`;
  const lang = langHtml(ctx, c.l);
  const sefer = c.work ? link(seferHref(ctx, c.work), ctx.subjectHtml(c.work)) : '';
  const meta = [speakerLink(ctx, c.speaker), sefer, lang].filter(Boolean).join(sep);
  const gapsTxt = c.numbered < 0.5 ? t2(T.unnumbered) : c.gaps ? `<span class="num">${num(c.gaps)}</span> ${t2(T.gaps)}` : t2(T.noGaps);
  const stats = `<span class="num">${num(c.rows.length)}</span> ${t2(T.classes)}${sep}${hoursHtml(c.seconds)} ${ctx.t('hours')}${sep}<span class="num">${num(avgMin(c))}</span> ${ctx.t('minutes')} ${t2(T.avg)}${sep}${gapsTxt}${c.library ? `${sep}<span class="num">${num(c.classes.length)}</span> ${ctx.b({ en: 'sub-courses', he: 'תת־קורסים' })}` : ''}`;
  const head = pageHead(ctx, l.html, `${kind}${sep}${meta}`).replace('<header class="ms-pagehead">', '<header class="ms-pagehead sr-head">');
  const progress = `<div class="sr-progress" data-ms-course><div class="ms-progress" data-ms-progress data-ms-ids="${esc(sh.ids)}"><progress max="${c.rows.length}" value="0"></progress><span class="ms-progress-t" aria-live="polite"><span data-ms-heard>0</span> / ${num(c.rows.length)} ${ctx.t('heard')}</span></div></div>`;
  const next = `<p class="sr-next ms-nextup" data-ms-next="${esc(sh.c)}" data-ms-base="${esc(ctx.base + base)}" hidden></p>`;
  const first = d.page === 1;
  const libNote = c.library && first
    ? `<p class="sr-libnote">${ctx.b({ en: `This group holds ${num(c.s.units ?? c.classes.length)} separate classes by one teacher on one sefer, so it is a library: each class below is a short course of its own.`, he: `בקבוצה זו ${num(c.s.units ?? c.classes.length)} שיעורים נפרדים של מגיד שיעור אחד על ספר אחד, ולכן היא ספרייה: כל שיעור להלן הוא קורס קצר בפני עצמו.` })}</p>`
    : '';
  const playable = c.rows.some((r) => r.play);
  const bar = playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : '';
  const pager = pagerHtml(ctx, { base, page: d.page, pages: d.pages });
  const top = `<div class="sr-top" style="--line: var(--ms-line-${c.line})">${head}<p class="sr-stats">${stats}</p>${progress}${next}</div>`;
  const side = first ? `${libNote}${twin(ctx, c)}${legend(ctx, c)}${pace(ctx, c, sh.c)}${volToc(ctx, c, base)}` : '';
  return `${top}${side}${pager}<div class="sr-course${c.library ? ' sr-lib' : ''}" data-ms-queue style="--line: var(--ms-line-${c.line})">${bar}${rail(ctx, c, chunks)}</div>${pager}${scriptTag(ctx)}`;
}

const courseModule: ModuleDef = { name: 'site:course', pages, render };
export default courseModule;
