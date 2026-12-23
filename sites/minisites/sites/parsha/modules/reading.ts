/**
 * parsha's issue page: one parsha (`/parsha/<parsha>/`) or a joined double parsha
 * (`/parsha/vayakhel-pekudei/`), as a weekly magazine: a masthead in the chumash's colour,
 * the Shabbosos it is read on (diaspora by default, Israel where it differs), then the bands
 * (the Rebbe's voice; maamarim grouped by ד"ה; sichos; chazaras; short ideas; more classes), each band a
 * closed group (C2, `g-<part>-<band>`; the Rebbe's opens when it holds 10 rows or fewer on a
 * single parsha), under the page's own index.
 * Long pages split at `<path>page/<n>/` like the framework's lists, saying why (`data-paged-why`).
 *
 * It also writes `/parsha/_/data/today.json` for the Worker's `/parsha/today` and the home
 * page's "this week" box: per luach day, the coming Shabbos's diaspora reading (the joined
 * page for a double parsha, `/parsha/yom-tov/` when Yom Tov displaces the parsha), with
 * `#w<date>` pointing at that Shabbos in the page's "Read on" table, and `p_il`, the same for
 * Israel's reading (the Worker and the home box use it for visitors in Israel). The site has no
 * framework `today` route, so the framework does not write the file over this one.
 *
 * Route: path with `:parsha`; params: none (200 rows a page, cut by the framework's PAGE_BYTES of row HTML).
 */
import type { Bilingual, RecordingDetail, Sid } from '@tlt/data/types';
import { esc, prevNext, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { chunkGroups, durChips, group, langChips, sectionIndex, type Sec, pagePath, pagerHtml, pageTitle, PAGE_SIZE, type Chunk, type Paging } from '../../../framework/modules/util';
import { hebYear } from '../../../framework/modules/course/index';
import { num } from '../../../framework/shared/format';
import {
  BAND_SUB, BAND_TITLE, bandOf, civil, chumashLabel, doubles, info, parshiyos, pieceLabel, plList,
  readingGroups, readingHref, readingKey, readingLabel, readingLink, REBBE, shabbosOf, weeksOf, yearX, type Band, type Group,
} from './_lib';

interface ReadingPage { sids: Sid[]; chunks: Chunk<Group>[]; paging: Paging; all: RecordingDetail[]; counts: Record<string, number> }

const T = {
  eyebrow: { en: 'Parshas HaShavua', he: 'פרשת השבוע' },
  readOn: { en: 'Read on', he: 'נקראת בשבת' },
  everywhere: { en: 'Everywhere', he: 'בכל מקום' },
  outside: { en: 'Outside Israel', he: 'בחוץ לארץ' },
  inIsrael: { en: 'In Israel', he: 'בארץ ישראל' },
  israelReads: { en: 'Israel reads', he: 'בארץ ישראל קוראים' },
  outsideReads: { en: 'outside Israel', he: 'בחו"ל קוראים' },
  joinedWith: { en: 'joined with', he: 'מחוברת עם' },
  yomTov: { en: 'Yom Tov', he: 'יום טוב' },
  nextWeek: { en: 'Next week', he: 'בשבוע הבא' },
  byTeachers: { en: 'Taught by', he: 'מגידי שיעור' },
  rebbeAbove: { en: "The Rebbe's recording is above", he: 'הקלטת הרבי למעלה' },
  allOnMaamar: { en: 'Every class on this maamar', he: 'כל השיעורים על המאמר' },
  maamarim: { en: 'maamarim', he: 'מאמרים' },
  noWeeks: { en: 'Not read as a separate parsha in the years of this calendar.', he: 'אינה נקראת בנפרד בשנים שבלוח זה.' },
  pagedWhy: { en: 'This reading has more recordings than fit one page: the bands continue on the next page.', he: 'בפרשה זו יותר הקלטות ממה שנכנס בדף אחד: הפרקים ממשיכים בדף הבא.' },
  simchasTorah: { en: 'Read on Simchas Torah, not on a Shabbos.', he: 'נקראת בשמחת תורה, לא בשבת.' },
} satisfies Record<string, Bilingual>;

/** Readings that get a page: every parsha with rows, and every joined pair either schedule reads. */
function readings(ctx: SiteCtx): Sid[][] {
  return ctx.cache('pl:readings', () => [
    ...parshiyos(ctx).map((p) => [p.sid]),
    ...doubles(ctx),
  ].sort((a, b) => info(ctx, a[0] as Sid).i - info(ctx, b[0] as Sid).i || a.length - b.length));
}

/** today.json: one target per luach day; `p_il` (Israel's reading) when it differs anywhere. */
function writeToday(ctx: SiteCtx, emitted: Set<string>): void {
  const days = ctx.days;
  const target = (il: boolean) => days.map((_, i) => {
    const sh = shabbosOf(days, i);
    const day = sh ?? days[i];
    const list = (il ? day?.parsha_il : day?.parsha) ?? [];
    const anchor = sh ? `#w${sh.d}` : '';
    if (!list.length) return `${ctx.base}/yom-tov/${anchor}`;
    const k = readingKey(ctx, list);
    return emitted.has(k) ? `${ctx.base}/${k}/${anchor}` : `${ctx.base}/`;
  });
  const p = target(false);
  const pil = target(true);
  ctx.shard('today', { from: days[0]?.d, to: days[days.length - 1]?.d, p, ...(pil.some((x, i) => x !== p[i]) ? { p_il: pil } : {}) });
}

function whenTable(ctx: SiteCtx, sids: Sid[]): string {
  const ws = weeksOf(ctx, sids);
  if (!ws.length) return `<p class="pl-when-none">${ctx.b(sids[0] === 'parsha:vezos_habracha' ? T.simchasTorah : T.noWeeks)}</p>`;
  const all = ctx.cache('pl:allweeks', () => ctx.days.filter((d) => new Date(`${d.d}T12:00:00Z`).getUTCDay() === 6));
  const same = (a: Sid[], b: Sid[]) => a.join('|') === b.join('|');
  const rows = ws.map((w) => {
    const mine = (l: Sid[]) => same(l, sids);
    const dia = mine(w.dia);
    const il = mine(w.il);
    const other = (l: Sid[]) => (l.length ? readingLink(ctx, l) : ctx.b(T.yomTov));
    let where: string;
    if (dia && il) where = ctx.b(T.everywhere);
    else if (dia) where = `${ctx.b(T.outside)} <span class="pl-il">· ${ctx.b(T.israelReads)} ${other(w.il)}</span>`;
    else if (il) where = `${ctx.b(T.inIsrael)} <span class="pl-il">· ${ctx.b(T.outsideReads)} ${other(w.dia)}</span>`;
    else {
      // A single parsha read inside a joined reading that week.
      const l = w.dia.includes(sids[0] as Sid) ? w.dia : w.il;
      const scope = same(w.dia, w.il) ? '' : ` <span class="pl-il">(${ctx.b(w.dia.includes(sids[0] as Sid) ? T.outside : T.inIsrael)})</span>`;
      where = `${ctx.b(T.joinedWith)} ${readingLink(ctx, l)}${scope}`;
    }
    const i = all.findIndex((d) => d.d === w.d);
    const nx = all[i + 1];
    const next = nx ? `<span class="pl-next">${ctx.b(T.nextWeek)}: ${nx.parsha.length ? readingLink(ctx, nx.parsha) : ctx.b(T.yomTov)}</span>` : '';
    return `<tr id="w${esc(w.d)}"><th scope="row"><span class="pl-hd" dir="auto">${ctx.b(w.hd)}</span><span class="pl-civil" dir="ltr">${esc(civil(w.d))}</span></th><td>${where}${next}</td></tr>`;
  }).join('');
  return `<table class="pl-when-t"><tbody>${rows}</tbody></table>`;
}

function masthead(ctx: SiteCtx, sids: Sid[], all: RecordingDetail[]): string {
  const ps = sids.map((s) => info(ctx, s));
  const label = readingLabel(ctx, sids);
  // One parsha: its headline total (Subject.total, the same number on every site); a double
  // reading: the union of its rows (the selection holds every counted parsha row, so they agree).
  const tot = sids.length === 1 ? ctx.subject(sids[0] as Sid)?.total : undefined;
  const st = tot ? { n: tot.recordings, h: tot.hours >= 10 ? Math.round(tot.hours) : tot.hours, speakers: tot.speakers } : ctx.stats(all);
  const blocks = new Set(all.filter((r) => bandOf(r) === 'maamarim').map((r) => (r.piece_sid && !r.piece_sid.startsWith('piece:none:') ? r.piece_sid : r.id))).size;
  const stats = `${num(st.n)} ${ctx.t('recordings')} <span class="ms-sep" aria-hidden="true">·</span> ${num(st.h)} ${ctx.t('hours')} <span class="ms-sep" aria-hidden="true">·</span> ${num(blocks)} ${ctx.b(T.maamarim)} <span class="ms-sep" aria-hidden="true">·</span> ${num(st.speakers)} ${ctx.t('speakers')}`;
  const ch = ps[0]?.chumash ?? 'bereishis';
  return `<header class="pl-mast">
<p class="pl-eyebrow">${ctx.b(T.eyebrow)} <span class="ms-sep" aria-hidden="true">·</span> <a href="${esc(`${ctx.base}/sefer/${ch}/`)}">${chumashLabel(ctx, ch)}</a></p>
<h1 class="masthead" lang="he" dir="rtl">${esc(label.he)}</h1>
<p class="pl-translit" lang="en" dir="ltr">${esc(label.en)}</p>
<p class="pl-stats">${stats}</p>
</header>`;
}

function blockHtml(ctx: SiteCtx, g: Group, rows: RecordingDetail[], cont: boolean, rebbeIds: Map<string, string>): string {
  const b = g.block;
  if (!b) return '';
  const first = b.rows[0] as RecordingDetail;
  const names = new Map<number | null, number>();
  for (const r of b.rows) names.set(r.speaker_id, (names.get(r.speaker_id) ?? 0) + 1);
  const teachers = [...names.entries()].map(([id]) => `<li>${ctx.speakerHtml(id)}</li>`).join('');
  const workSid = first.work[0] ?? null;
  const work = workSid ? ctx.subjectHtml(workSid) : '';
  let title: string;
  let meta = '';
  let links = '';
  if (b.piece) {
    const pl = pieceLabel(ctx, b.piece);
    title = `<span class="pl-dh" dir="rtl" lang="he">${esc(pl.he)}</span>`;
    const ownerSid = ctx.model.pieces.get(b.piece)?.owner ?? null;
    const bits = [pl.owner, pl.year ? `<span lang="he" dir="rtl">${hebYear(pl.year)}</span>` : '', ownerSid === workSid ? '' : work].filter(Boolean);
    meta = bits.join(' <span class="ms-sep" aria-hidden="true">·</span> ');
    const reb = rebbeIds.get(b.piece);
    if (reb) links += `<a class="pl-rebbe-link" href="#r${esc(reb)}">${ctx.b(T.rebbeAbove)}</a>`;
    if (pl.slug) links += `<a class="pl-maamar-link" href="/maamarim/m/${esc(pl.slug)}/">${ctx.b(T.allOnMaamar)} <span aria-hidden="true">→</span></a>`;
  } else {
    title = `<span class="pl-dh" dir="auto">${esc(first.title.trim() || first.id)}</span>`;
    meta = work;
  }
  const contMark = cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : '';
  const body = `<div class="pl-block-body"><p class="pl-teachers"><span class="pl-k">${ctx.b(T.byTeachers)}:</span></p><ul class="pl-teacher-list">${teachers}</ul>${links ? `<p class="pl-block-links">${links}</p>` : ''}${plList(ctx, rows)}</div>`;
  return `<details class="ms-group pl-block"><summary><span class="pl-block-head">${title}${contMark}<span class="pl-block-meta">${meta}</span></span><span class="ms-n">${num(b.rows.length)}</span></summary>${body}</details>`;
}

function bandsHtml(ctx: SiteCtx, sids: Sid[], chunks: Chunk<Group>[], counts: Record<string, number>): string {
  // The Rebbe's own recording of a maamar, so its block can point up to it.
  const rebbeIds = new Map<string, string>();
  for (const s of sids) for (const r of ctx.rows) if (r.speaker_id === REBBE && r.parsha.includes(s) && r.piece_sid && !rebbeIds.has(r.piece_sid)) rebbeIds.set(r.piece_sid, r.id);
  let html = '';
  const joined = sids.length > 1;
  let curP = -1;
  let curBand: Band | null = null;
  // The band being filled: its title, count, heading level and body; written as a closed group
  // (C2, `g-<part>-<band>`) when the next band starts. The Rebbe's band opens when it is short.
  let cur: { band: Band; p: number; title: string; n: number; lv: 2 | 3; body: string } | null = null;
  const secs: Sec[] = [];
  const close = () => {
    if (!cur) return;
    const part = joined ? `${ctx.b(info(ctx, sids[cur.p] as Sid).label)}: ` : '';
    secs.push({ id: `g-${cur.p}-${cur.band}`, label: `${part}${cur.title}`, count: cur.n, body: 'x' });
    const sub = BAND_SUB[cur.band];
    const body = `${sub ? `<p class="pl-band-sub">${ctx.b(sub)}</p>` : ''}<div class="pl-band-body${cur.band === 'maamarim' ? ' pl-blocks' : ''}">${cur.body}</div>`;
    bands += group(cur.title, body, { id: `g-${cur.p}-${cur.band}`, count: cur.n, level: cur.lv, open: !joined && cur.band === 'rebbe' && cur.n <= 10, cls: `pl-band pl-band-${cur.band}` });
    cur = null;
  };
  // A part's bands two to a row while closed (framework .ms-secs-grid; an open band spans the row).
  let bands = '';
  const flush = () => {
    if (bands) html += `<div class="ms-secs-grid">${bands}</div>`;
    bands = '';
  };
  for (const ch of chunks) {
    const g = ch.group;
    if (g.p !== curP) {
      close();
      flush();
      curBand = null;
      curP = g.p;
      if (joined) {
        const p = info(ctx, sids[g.p] as Sid);
        html += `<h2 class="pl-part" data-ch="${p.chumash}"><a href="${esc(readingHref(ctx, [p.sid]))}" lang="he" dir="rtl">${esc(p.label.he)}</a> <span class="pl-part-en ui-en">${esc(p.label.en)}</span></h2>`;
      }
    }
    if (g.band !== curBand) {
      close();
      curBand = g.band;
      const n = counts[`${g.p}:${g.band}`] ?? ch.rows.length;
      const cont = ch.cont || (g.band === 'maamarim' && html.length === 0 && bands.length === 0 && ch.start > 0);
      cur = { band: g.band, p: g.p, title: `${ctx.b(BAND_TITLE[g.band])}${cont ? ` <span class="ms-cont">(${ctx.t('continued')})</span>` : ''}`, n: 0, lv: joined ? 3 : 2, body: '' };
    }
    if (cur) {
      cur.n += ch.rows.length;
      cur.body += g.block ? blockHtml(ctx, g, ch.rows, ch.cont, rebbeIds) : plList(ctx, ch.rows, g.band === 'rebbe' ? yearX : undefined);
    }
  }
  close();
  flush();
  // The page's own index (with "Expand all") so the build does not insert one after the first part.
  return (secs.length > 1 ? sectionIndex(ctx, secs) : '') + html;
}

const reading: ModuleDef = {
  name: 'site:reading',
  pages(route, ctx) {
    if (!route.path.includes(':parsha')) throw new Error('parsha site:reading: the path needs :parsha');
    const size = PAGE_SIZE;
    const out: PageSpec[] = [];
    const emitted = new Set<string>();
    for (const sids of readings(ctx)) {
      const groups = readingGroups(ctx, sids);
      if (!groups.length) continue;
      const k = readingKey(ctx, sids);
      const base = route.path.replace(':parsha', k);
      const all = groups.flatMap((g) => g.rows);
      const seen = new Set<string>();
      const uniq = all.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
      const counts: Record<string, number> = {};
      for (const g of groups) counts[`${g.group.p}:${g.group.band}`] = (counts[`${g.group.p}:${g.group.band}`] ?? 0) + g.rows.length;
      const pages = chunkGroups(ctx, groups, size);
      emitted.add(k);
      pages.forEach((chunks, i) => {
        const data: ReadingPage = { sids, chunks, paging: { base, page: i + 1, pages: pages.length }, all: uniq, counts };
        out.push({ path: pagePath(base, i + 1), vars: { parsha: k }, title: pageTitle(readingLabel(ctx, sids), i + 1), data });
      });
    }
    writeToday(ctx, emitted);
    return out;
  },
  render(page, route, ctx) {
    const { sids, chunks, paging, all, counts } = page.data as ReadingPage;
    const ch = info(ctx, sids[0] as Sid).chumash;
    const onPage = chunks.flatMap((c) => c.rows);
    const when = paging.page === 1 ? `<aside class="pl-when" aria-label="${esc(T.readOn.en)}"><h2 class="pl-when-h">${ctx.b(T.readOn)}</h2>${whenTable(ctx, sids)}</aside>` : '';
    const playable = onPage.some((r) => r.play);
    const tools = `<div class="pl-tools">${playable ? `<div class="ms-listbar"><button type="button" class="ms-btn ms-btn-big ms-playall" data-ms-playall>${ctx.t('playAll')}</button></div>` : ''}${langChips(ctx, onPage)}${durChips(ctx, onPage)}</div>`;
    const list = parshiyos(ctx);
    const first = info(ctx, sids[0] as Sid).i;
    const last = info(ctx, sids[sids.length - 1] as Sid).i;
    const nb = (i: number) => {
      const p = list[i];
      return p ? { href: readingHref(ctx, [p.sid]), label: ctx.b(p.label) } : null;
    };
    void route;
    return `<div class="pl-issue" data-chumash="${ch}" data-ms-today-content data-ms-queue>
${masthead(ctx, sids, all)}
<div class="pl-cover">${when}${tools}</div>
<div class="pl-bands" data-ms-filterable${paging.pages > 1 ? ` data-paged-why="${esc(T.pagedWhy.en)}"` : ''}>${paging.pages > 1 && paging.page === 1 ? `<p class="ms-paged-why">${ctx.b(T.pagedWhy)}</p>` : ''}${bandsHtml(ctx, sids, chunks, counts)}</div>
</div>${pagerHtml(ctx, paging)}${prevNext(ctx, nb(first - 1), nb(last + 1))}`;
  },
};
export default reading;
