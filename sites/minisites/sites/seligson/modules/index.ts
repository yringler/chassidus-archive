/**
 * Rabbi Seligson's own index of his recordings (`sources/zichronos-subjects.json`, 237 subjects;
 * docs/data-layer.md#zichronos), three levels:
 * - `/index/`: the five kinds (dates, occasions, months, years, topics: `ZichronosSubject.kind`,
 *   derived upstream from the names, `../zichronos/docs/derived-fields.md`), each with its subjects;
 * - `/index/:kind/`: the kind's subjects with their reference counts (dates and occasions in
 *   calendar order, years by year, topics in the index's own order under closed letter groups);
 * - `/index/:kind/:no/`: one subject: its references as playable rows, each with the index's own
 *   note (`refs[].label`), the place in the year it maps to (`cal`), prev / next in the kind.
 */
import type { ZichronosSubject } from '@tlt/data/types';
import { esc, pageHead, type Crumb, type ModuleDef, type PageSpec, type SiteCtx } from '../../../build/context';
import { sections, siblings, type Sec } from '../../../framework/modules/util';
import { num } from '../../../framework/shared/format';
import { IKINDS, IKIND_SLUG, IKIND_SUB, IKIND_T, calHref, calLabel, kindSubjects, listHtml, playAll, refRows, rowX, subjectPath, subjects, t2, type IKind } from './lib';

type Data = { level: 'root' } | { level: 'kind'; kind: IKind } | { level: 'subject'; kind: IKind; s: ZichronosSubject };

const refsN = (n: number) => `<span class="ms-n">${num(n)}</span>`;
const nameHtml = (s: ZichronosSubject) => `<span dir="auto">${esc(s.name)}</span>`;

/** The first letter of a topic's name, for its letter group (A–Z; digits under "#"). */
function letterOf(name: string): string {
  const c = name.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').charAt(0).toUpperCase();
  return /\p{L}/u.test(c) ? c : '#';
}

function subjectList(ctx: SiteCtx, list: ZichronosSubject[]): string {
  return `<ul class="ms-index zk-subjects-list">${list.map((s) => `<li><a href="${esc(subjectPath(ctx, s))}">${nameHtml(s)}</a> ${refsN(s.refs.length)}</li>`).join('')}</ul>`;
}

function kindBody(ctx: SiteCtx, k: IKind): string {
  const list = kindSubjects(ctx, k);
  if (k !== 'topic') return subjectList(ctx, list);
  const m = new Map<string, ZichronosSubject[]>();
  for (const s of list) {
    const l = letterOf(s.name);
    m.set(l, [...(m.get(l) ?? []), s]);
  }
  const secs: Sec[] = [...m].sort((a, b) => (a[0] === '#' ? -1 : b[0] === '#' ? 1 : a[0].localeCompare(b[0])))
    .map(([l, ss]) => ({ id: `l-${l === '#' ? 'n' : l.toLowerCase()}`, label: `<span dir="ltr">${esc(l)}</span>`, count: ss.length, body: subjectList(ctx, ss) }));
  return sections(ctx, secs, { index: 'none' });
}

const index: ModuleDef = {
  name: 'site:index',
  pages(route, ctx) {
    const home: Crumb = { href: `${ctx.base}/`, label: ctx.b(ctx.site.name) };
    const top: Crumb = { href: `${ctx.base}/index/`, label: t2('Rabbi Seligson’s index', 'המפתח של הרב זליגסון') };
    if (!route.path.includes(':kind')) return [{ path: route.path, vars: {}, title: route.title ?? { en: 'Index', he: 'מפתח' }, data: { level: 'root' } satisfies Data }];
    const out: PageSpec[] = [];
    for (const k of IKINDS) {
      const list = kindSubjects(ctx, k);
      if (!list.length) continue;
      const kp = route.path.replace(':kind', IKIND_SLUG[k]);
      if (!route.path.includes(':no')) {
        out.push({ path: kp, vars: { kind: IKIND_SLUG[k] }, title: IKIND_T[k], data: { level: 'kind', kind: k } satisfies Data, trail: [home, top] });
        continue;
      }
      for (const s of list) {
        out.push({
          path: kp.replace(':no', String(s.no)), vars: { kind: IKIND_SLUG[k], no: String(s.no) },
          title: { en: s.name, he: s.name }, data: { level: 'subject', kind: k, s } satisfies Data,
          trail: [home, top, { href: `${ctx.base}/index/${IKIND_SLUG[k]}/`, label: ctx.b(IKIND_T[k]) }], crumb: nameHtml(s),
        });
      }
    }
    return out;
  },
  render(page, _route, ctx) {
    const d = page.data as Data;
    if (d.level === 'root') {
      const all = subjects(ctx);
      const intro = `<p class="zk-intro">${t2(
        'Rabbi Seligson keeps his own index of the recordings: a list of subjects, each naming the recordings that speak of it, with a short note. Here it is by kind. The kinds are read from the subjects’ names when the data is built, not set by him.',
        'הרב זליגסון מחזיק מפתח משלו להקלטות: רשימת נושאים, וליד כל נושא ההקלטות שעוסקות בו והערה קצרה. כאן הוא מסודר לפי סוג. הסוגים נקבעו לפי שמות הנושאים בבניית הנתונים, לא על ידו.',
      )}</p>`;
      const doors = IKINDS.map((k) => {
        const n = kindSubjects(ctx, k).length;
        return n ? `<li><a class="ms-door" href="${esc(`${ctx.base}/index/${IKIND_SLUG[k]}/`)}"><span class="ms-door-t">${ctx.b(IKIND_T[k])}</span><span class="ms-door-sub">${ctx.b(IKIND_SUB[k])}</span><span class="ms-door-n">${num(n)} ${t2('subjects', 'נושאים')}</span></a></li>` : '';
      }).join('');
      return `${pageHead(ctx, t2('Rabbi Seligson’s index', 'המפתח של הרב זליגסון'), `${num(all.length)} ${t2('subjects', 'נושאים')}`)}${intro}<nav class="ms-doors"><ul>${doors}</ul></nav>`;
    }
    if (d.level === 'kind') {
      const list = kindSubjects(ctx, d.kind);
      return `${pageHead(ctx, ctx.b(IKIND_T[d.kind]), `${num(list.length)} ${t2('subjects', 'נושאים')} <span class="ms-sep" aria-hidden="true">·</span> ${ctx.b(IKIND_SUB[d.kind])}`)}${kindBody(ctx, d.kind)}`;
    }
    const s = d.s;
    const refs = refRows(ctx, s);
    const rows = refs.map((x) => x.r);
    const note = new Map(refs.map((x) => [x.r.id, x.label]));
    const x = (r: (typeof rows)[number]): [string, string] | null => {
      const base = rowX(ctx, r);
      const l = note.get(r.id);
      if (!l) return base;
      return base ? [`${base[0]} · “${l}”`, `${base[1]} · ”${l}“`] : [`“${l}”`, `”${l}“`];
    };
    const places = s.cal.map((c) => {
      const h = calHref(ctx, c);
      return h ? `<a href="${esc(h)}">${calLabel(ctx, c)}</a>` : calLabel(ctx, c);
    });
    const place = places.length ? `<p class="zk-place">${t2('In the year', 'בשנה')}: ${places.join(', ')}</p>` : '';
    const list = kindSubjects(ctx, d.kind);
    const i = list.findIndex((y) => y.key === s.key);
    const link = (y: ZichronosSubject | undefined) => (y ? { href: subjectPath(ctx, y), label: nameHtml(y) } : null);
    const sibs = siblings(ctx, { label: 'Subjects', prev: link(list[i - 1]), next: link(list[i + 1]), at: [i + 1, list.length] });
    const head = pageHead(ctx, nameHtml(s), `${ctx.b(IKIND_T[d.kind])} <span class="ms-sep" aria-hidden="true">·</span> ${num(refs.length)} ${t2(refs.length === 1 ? 'recording' : 'recordings', refs.length === 1 ? 'הקלטה' : 'הקלטות')}`);
    return `${head}${place}<div class="zk-list" data-ms-queue data-ms-filterable>${playAll(ctx, rows)}${listHtml(ctx, rows, x)}</div>${sibs}`;
  },
};
export default index;
