/**
 * The teachers side by side on each passage of one maamar (docs/transcript-features.md).
 * - `/m/<key>/passages/`: the passages in the maamar's order, each with the teachers who are on it;
 * - `/m/<key>/passages/<id>/`: one passage, a column a teacher, always in alphabetical order, never by who says most. A
 *   teacher's parts are under the class they are in, each with the second it starts at; a part's text opens from its title.
 *   The classes are rows at the end: a time plays its row. Previous and next passage.
 * Which part of which class is on a passage is the data's (`dist/notes/v1/passages.json`). A passage only one teacher is on
 * stays: leaving it out would put a hole in the maamar. A maamar has these pages when two teachers or more are on its passages.
 * params: none
 */
import type { Passage, PiecePassages, RecordingDetail, TextPair } from '@tlt/data/types';
import { AID_NAME } from '@tlt/data/aids';
import { NOTES_WORDS, notice } from '@tlt/ui/notes';
import { bi, esc, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { group, siblings, sortInClass } from '../../../framework/modules/util';
import { clock, num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/course/index';
import { pieceHref, pieces, REBBE, yearMark, type PieceInfo } from './lib';
import { trailOf } from './piece';

type Part = Passage['at'][number];

/** Parts of one teacher on one passage that show before the rest fold. */
const SHOWN = 2;

/** The name of these pages everywhere (docs/ai-notes-ux.md "Words"). */
const SIDE = AID_NAME.side;
const text = (t: TextPair | null): string => (t ? bi(t[0], t[1]) : '');
const plural = (n: number, en: [string, string], he: [string, string]): string => bi(n === 1 ? en[0] : `${num(n)} ${en[1]}`, n === 1 ? he[0] : `${num(n)} ${he[1]}`);
const nTeachers = (n: number): string => plural(n, ['1 teacher', 'teachers'], ['מגיד שיעור אחד', 'מגידי שיעור']);

/** The maamar's page of passages, or null when it has none. */
export function passagesHref(ctx: SiteCtx, p: PieceInfo): string | null {
  return passagesOf(ctx, p) ? `${pieceHref(ctx, p)}passages/` : null;
}

interface Info { set: PiecePassages; rows: Map<string, RecordingDetail>; teachers: number[] }

/** The passages with only the parts whose recording is on the maamar's own page. */
function passagesOf(ctx: SiteCtx, p: PieceInfo): Info | null {
  return ctx.cache(`maamarim:passages:${p.key}`, () => {
    const src = ctx.model.passages.get(p.key);
    if (!src) return null;
    const own = new Map(p.rows.filter((r) => r.speaker_id !== null && r.speaker_id !== REBBE).map((r) => [r.id, r]));
    const set: PiecePassages = { piece: src.piece, passages: src.passages.map((x) => ({ ...x, at: x.at.filter((a) => own.has(a.id)) })).filter((x) => x.at.length > 0) };
    const used = new Set(set.passages.flatMap((x) => x.at.map((a) => a.id)));
    const rows = new Map([...own].filter(([id]) => used.has(id)));
    const name = (id: number): string => ctx.speakerPair(id)?.[1] ?? ctx.speakerPair(id)?.[0] ?? '';
    const teachers = [...new Set([...rows.values()].map((r) => r.speaker_id as number))].sort((a, b) => name(a).localeCompare(name(b), 'en') || a - b);
    return teachers.length > 1 ? { set, rows, teachers } : null;
  });
}

function part(ctx: SiteCtx, a: Part): string {
  const s = Math.floor(a.s);
  const time = `<a class="pv-t" href="${esc(ctx.archiveUrl(a.id))}?t=${s}" data-ms-seek="${s}" data-ms-for="${esc(a.id)}"><span class="ms-vh">${bi(...NOTES_WORDS.playFrom)} </span><bdi dir="ltr">${clock(s)}</bdi></a>`;
  const title = text(a.title);
  return `<li>${time}${a.gist ? `<details><summary data-ai-text>${title}</summary><p data-ai-text>${text(a.gist)}</p></details>` : `<span data-ai-text>${title}</span>`}</li>`;
}

/** One teacher on one passage: the parts, under the class each is in. */
function column(ctx: SiteCtx, info: Info, teacher: number, at: Part[], order: Map<string, number>): string {
  const mine = [...at].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0) || a.s - b.s);
  const lists = (l: Part[]): string => {
    const out: string[] = [];
    for (const id of new Set(l.map((a) => a.id))) {
      const r = info.rows.get(id) as RecordingDetail;
      const poor = l.some((a) => a.id === id && a.rough) ? `<span class="pv-poor">${bi('Poor transcript', 'תמלול ירוד')}</span> ` : '';
      out.push(`<p class="pv-class">${poor}<a href="#r${esc(id)}" dir="auto">${esc(r.title.trim() || id)}</a></p><ol class="pv-parts">${l.filter((a) => a.id === id).map((a) => part(ctx, a)).join('')}</ol>`);
    }
    return out.join('');
  };
  // One part more than the limit is not worth a fold.
  const cut = mine.length > SHOWN + 1 ? SHOWN : mine.length;
  const rest = mine.slice(cut);
  return `<section class="pv-col"><h3>${ctx.speakerHtml(teacher)}</h3>${lists(mine.slice(0, cut))}${rest.length ? `<details class="pv-more"><summary>${bi(`${rest.length} more parts`, `עוד ${rest.length} קטעים`)}</summary>${lists(rest)}</details>` : ''}</section>`;
}

/** The teachers on a passage, in the page's order. */
const teachersOn = (info: Info, x: Passage): number[] => info.teachers.filter((t) => x.at.some((a) => info.rows.get(a.id)?.speaker_id === t));
const pieceName = (p: PieceInfo): string => `<span dir="auto">${esc(p.label)}</span>${yearMark(p, 'cat-y')}`;
const sep = ' <span class="ms-sep" aria-hidden="true">·</span> ';

/** The notice (transcript-features.md#the-notice): the headings and the choice of parts are AI's too, so both pages have it. */
function byline(ctx: SiteCtx): string {
  const ai = notice();
  return `<p class="pv-by" role="note" data-from-notes><strong>${bi(...ai.lead)}</strong> ${bi(...ai.full)} <a href="https://${esc(ctx.model.site.sites.archive.host)}/about#ai-notes">${bi(...NOTES_WORDS.about)}</a></p>`;
}

function index(ctx: SiteCtx, p: PieceInfo, info: Info, base: string): string {
  const classes = p.rows.filter((r) => r.speaker_id !== REBBE).length;
  return `<header class="piece-head ms-pagehead"><h1>${bi(...SIDE)}</h1><p class="ms-sub"><a href="${esc(pieceHref(ctx, p))}">${pieceName(p)}</a>${sep}${nTeachers(info.teachers.length)}${sep}${bi(`from ${num(info.rows.size)} of its ${num(classes)} classes so far`, `מתוך ${num(info.rows.size)} מ-${num(classes)} השיעורים עליו, עד כה`)}</p></header>`
    + byline(ctx)
    + `<p class="pv-how">${bi('The passages of the maamar, in its order. Open one to see what each teacher says on it, and hear him from that point.', 'קטעי המאמר, לפי סדרם. פתחו קטע כדי לראות מה אומר עליו כל מגיד שיעור, ולשמוע אותו משם.')}</p>`
    + `<ol class="pv-list">${info.set.passages.map((x) => `<li><a href="${esc(`${base}${x.id}/`)}">${text(x.title)}</a><span class="pv-who">${teachersOn(info, x).map((t) => ctx.speakerHtml(t)).join(sep)}</span></li>`).join('')}</ol>`;
}

function one(ctx: SiteCtx, p: PieceInfo, info: Info, at: number, base: string): string {
  const x = info.set.passages[at] as Passage;
  const who = teachersOn(info, x);
  const rows = who.flatMap((t) => sortInClass([...info.rows.values()].filter((r) => r.speaker_id === t && x.at.some((a) => a.id === r.id))));
  const order = new Map(rows.map((r, i) => [r.id, i]));
  const near = (i: number): { href: string; label: string } | null => { const y = info.set.passages[i]; return y ? { href: `${base}${y.id}/`, label: text(y.title) } : null; };
  const nav = siblings(ctx, { label: 'Passages', prev: near(at - 1), next: near(at + 1), at: [at + 1, info.set.passages.length] });
  return `<header class="piece-head ms-pagehead"><h1>${text(x.title)}</h1><p class="ms-sub"><a href="${esc(pieceHref(ctx, p))}">${pieceName(p)}</a>${sep}${nTeachers(who.length)}${sep}<a href="#classes">${plural(rows.length, ['1 class', 'classes'], ['שיעור אחד', 'שיעורים'])}</a></p></header>${nav}`
    + byline(ctx)
    + `<div class="pv-cols">${who.map((t) => column(ctx, info, t, x.at.filter((a) => info.rows.get(a.id)?.speaker_id === t), order)).join('')}</div>`
    + `<div id="classes" data-ms-queue>${group(bi('The classes on this page', 'השיעורים שבדף זה'), ctx.list(rows, { toolbar: false, cls: 'ms-list-c' }), { id: 'rows', count: rows.length, open: false })}</div>`;
}

interface Data { sid: string; at: number | null }

const passages: ModuleDef = {
  name: 'site:passages',
  pages(route, ctx) {
    const out: PageSpec[] = [];
    for (const p of pieces(ctx).values()) {
      const info = passagesOf(ctx, p);
      if (!info) continue;
      const path = route.path.replace(':piece', p.key);
      const vars = { piece: p.key };
      const y = p.labelYear === false ? p.year : null;
      const of = { en: `${p.label}${y ? ` ${y}` : ''}`, he: `${p.label}${y ? ` ${hebYear(y)}` : ''}` };
      const trail = [...trailOf(ctx, p), { href: pieceHref(ctx, p), label: pieceName(p) }];
      out.push({ path, vars, title: { en: `${of.en}: ${SIDE[0].toLowerCase()}`, he: `${of.he}: ${SIDE[1]}` }, trail, crumb: bi(...SIDE), data: { sid: p.sid, at: null } satisfies Data });
      info.set.passages.forEach((x, at) => out.push({
        path: `${path}${x.id}/`, vars, title: { en: `${x.title[0] ?? x.title[1] ?? ''}: ${of.en}`, he: `${x.title[1] ?? x.title[0] ?? ''}: ${of.he}` },
        trail: [...trail, { href: passagesHref(ctx, p) as string, label: bi(...SIDE) }], crumb: text(x.title), data: { sid: p.sid, at } satisfies Data,
      }));
    }
    return out;
  },
  render(page, _route, ctx) {
    const d = page.data as Data;
    const p = pieces(ctx).get(d.sid) as PieceInfo;
    const info = passagesOf(ctx, p) as Info;
    const base = passagesHref(ctx, p) as string;
    return d.at === null ? index(ctx, p, info, base) : one(ctx, p, info, d.at, base);
  },
};
export default passages;
