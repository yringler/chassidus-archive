/**
 * `/languages/<yi|he|en>` and the language scopes under it (concept-static.md#language-scopes). A2.
 *
 * - The language is the one spoken in the recording (index `l`); niggunim and recordings whose
 *   language is not known are under none.
 * - `/languages/<code>` is a summary: every rebbe, genre, work, speaker, parsha, calendar month and
 *   named day, topic, person and year with recordings in the language, each count opening a page of
 *   exactly those recordings.
 * - A scope (a2/langs.ts) is a list (two pages at most) or an outline, rendered as a speaker's
 *   scopes are (a2/scope-view.ts), with a scope line naming the language and the ways out of it. A
 *   reader stays in the language down to a recording, class or series page, which are shared.
 */
import { type Facet, isRebbe, type LangCode, type Ordinal, type Subject } from '@tlt/data/types';
import { definePage, type Crumb, type Ctx, type Model, type Route } from '../build/contract';
import { LANG_NAMES, S } from '../build/strings';
import { type LangScope, type LElem, langHref, langPage, langPlan, SCOPED_LANGS } from './a2/langs';
import { bySpeaker, catalog, isSlice, lede, nRecordings, type Paged, pagedRoutes, pageNote, pageTitle, slicePath, speakerChips, tot, UNLISTED } from './a2/list';
import { type Elem, pageOf, scopePath, scopePlan, under } from './a2/scope';
import { elemLabel, elemName, scopeBody, speakerLabel, speakerName } from './a2/scope-view';
import { folds } from './a2/secs';

interface ScopeData extends Paged<string> {
  lang: LangCode;
}
type Data = { lang: LangCode } | ScopeData;

/** "in English", "English recordings only", in both interface languages. */
const PHRASES: Record<LangCode, { in: readonly [string, string]; only: readonly [string, string] }> = {
  yi: { in: ['in Yiddish', 'ביידיש'], only: ['Yiddish recordings only', 'רק הקלטות ביידיש'] },
  he: { in: ['in Hebrew', 'בעברית'], only: ['Hebrew recordings only', 'רק הקלטות בעברית'] },
  en: { in: ['in English', 'באנגלית'], only: ['English recordings only', 'רק הקלטות באנגלית'] },
};
const MONTH_ORDER = ['01', '02', '03', '04', '05', '13', '06', '07', '08', '09', '10', '11', '12'];

const hoursOf = (model: Model, rows: readonly Ordinal[]): number => Math.round(rows.reduce((s, o) => s + (model.index.d[o] ?? 0), 0) / 360) / 10;
const langName = (l: LangCode): readonly [string, string] => LANG_NAMES[l]!;

// ---------------------------------------------------------------------------
// /languages/<code>
// ---------------------------------------------------------------------------

function summary(model: Model, ctx: Ctx, path: string, l: LangCode): string {
  const plan = langPlan(model).get(l)!;
  const name = langName(l);
  const target = (s: Subject) => langHref(model, l, [{ k: 's', i: s.i }]);
  const of = (...facets: Facet[]) => model.subjects.filter((s) => facets.includes(s.facet) && target(s));
  const byCount = (a: Subject, b: Subject) => target(b)!.n - target(a)!.n || a.i - b.i;
  const byOrd = (a: Subject, b: Subject) => a.ord - b.ord || a.i - b.i;
  const item = (s: Subject) => {
    const t = target(s)!;
    return `<li><a href="${ctx.esc(t.href)}">${ctx.label(s)}</a> <span class="count">${ctx.count(t.n)}</span>`;
  };
  const chips = (list: readonly Subject[]) => (list.length ? `<ul class="chips">${list.map((s) => item(s) + '</li>').join('')}</ul>` : '');
  /** Each root with what is under it (of the same facets) one level down: works and their parts, chumashim and parshiyos. */
  const tree = (facets: Facet[], rootSort: (a: Subject, b: Subject) => number) => {
    const nodes = of(...facets);
    const inTree = new Set(nodes.map((x) => x.i));
    const above = (x: Subject) => model.ancestors(x.i).find((a) => a.i !== x.i && inTree.has(a.i));
    const roots = nodes.filter((x) => !above(x)).sort(rootSort);
    const kids = (r: Subject) => nodes.filter((x) => x.i !== r.i && above(x)?.i === r.i).sort(byOrd);
    if (roots.every((r) => !kids(r).length)) return chips(roots);
    return `<ul class="tree">${roots.map((r) => item(r) + chips(kids(r)) + '</li>').join('')}</ul>`;
  };
  const days = of('calendar');
  const month = (s: Subject) => MONTH_ORDER.indexOf(/^cal:(\d\d)$/.exec(s.sid)?.[1] ?? '');
  const calendar = [...days.filter((s) => month(s) >= 0).sort((a, b) => month(a) - month(b)), ...days.filter((s) => month(s) < 0).sort(byOrd)];
  const speakers = [...new Set(plan.rows.map((o) => model.index.sp[o] ?? null))].map((id) => {
    const t = langHref(model, l, [{ k: 'sp', id }])!;
    return [id, t.n, t.href] as const;
  });
  const block = (head: readonly [string, string], body: string, n = (body.match(/<li\b/g) ?? []).length) => ({ head: ctx.ui(...head), body, n });
  const explore = `/browse?language=${l}`;
  const main =
    `<h1>${ctx.ui(...name)}</h1>` +
    lede(ctx, [ctx.ui('Language', 'שפה'), nRecordings(ctx, plan.rows.length), ctx.hours(hoursOf(model, plan.rows))]) +
    `<p class="note">${ctx.ui(
      'The language spoken in the recording: heard in the audio for most, otherwise as the source lists it. Niggunim, and recordings whose language is not known, are not listed under any language.',
      'השפה המדוברת בהקלטה: לרוב כפי שנשמעה בהקלטה, ואחרת לפי רישום המקור. ניגונים, והקלטות ששפתן אינה ידועה, אינם מופיעים תחת אף שפה.',
    )} <a href="${ctx.esc(ctx.explore(explore))}">${ctx.ui('Every recording in this language, in the interactive site', 'כל ההקלטות בשפה זו, באתר האינטראקטיבי')}</a></p>` +
    folds(
      ctx,
      [
        block(['Rebbes', 'רבותינו'], chips(of('rebbe').sort(byCount))),
        block(['Genres', 'סוגים'], chips(of('genre').sort(byCount))),
        block(['Works', 'ספרים'], tree(['work'], byCount)),
        // The Rebbe is not one of the speakers: the block's count leaves him (and "not listed") out.
        block(['Speakers', 'מגידי שיעור'], speakerChips(ctx, model, speakers), speakers.filter(([id]) => id !== null && !isRebbe(model.speaker(id))).length),
        block(['Parshiyos', 'פרשיות'], tree(['chumash', 'parsha'], byOrd)),
        block(['Days of the year', 'ימי השנה'], chips(calendar)),
        block(['Topics', 'נושאים'], chips(of('topic').sort(byCount))),
        block(['People', 'אישים'], chips(of('person').sort(byCount))),
        block(['Years of the text', 'שנות הדברים'], chips(of('year').sort(byOrd))),
      ].filter((b) => b.body),
      { level: 2, budget: 50 },
    );
  return ctx.layout({
    title: name[0],
    path,
    main,
    crumbs: [{ label: ctx.ui(...S.topics), href: '/topics', name: S.topics[0] }, { label: ctx.ui(...name), name: name[0] }],
    description: `Recorded shiurim in Chassidus in ${name[0]}: ${plan.rows.length} recordings`,
    explore,
    bodyClass: 'page-language',
  });
}

// ---------------------------------------------------------------------------
// A scope
// ---------------------------------------------------------------------------

const speakerOf = (chain: readonly LElem[]) => (chain[0]!.k === 'sp' ? chain[0] : null);
const elemsOf = (chain: readonly LElem[]): Elem[] => chain.filter((e): e is Elem => e.k !== 'sp');

/** The same chain in all languages, when a page holds exactly that. */
function allLanguages(model: Model, chain: readonly LElem[]): { href: string; n: number } | null {
  const sp = speakerOf(chain);
  const elems = elemsOf(chain);
  if (chain.length === 1) {
    const e = chain[0]!;
    if (e.k === 'sp') {
      const s = model.speaker(e.id);
      return s ? { href: s.path, n: tot(s) } : { href: UNLISTED, n: catalog(model, null).rows.length };
    }
    if (e.k !== 's') return null;
    const s = model.subjects[e.i]!;
    return { href: s.path, n: tot(s) };
  }
  if (!sp) return null;
  const cat = catalog(model, sp.id);
  const rows = cat.rows.filter((o) => elems.every((e) => under(model, o, e)));
  const one = elems.length === 1 && elems[0]!.k === 's' ? elems[0]!.i : null;
  const speaker = model.speaker(sp.id);
  if (speaker && one !== null && isSlice(cat, one)) return { href: slicePath(speaker, model.subjects[one]!), n: rows.length };
  const own = scopePlan(model).scopes.get(scopePath(model, sp.id, elems));
  if (own) return { href: own.path, n: own.rows.length };
  const href = pageOf(model, sp.id, rows);
  return href ? { href, n: rows.length } : null;
}

/** The interactive site's Browse filter for a chain (apps/explore/src/lib/browse.ts encoding). */
function browse(model: Model, l: LangCode, chain: readonly LElem[]): string {
  const q = [`language=${l}`];
  for (const e of chain) {
    if (e.k === 'sp') {
      if (e.id !== null) q.push(`sp=${e.id}`);
    } else if (e.k === 's') {
      const s = model.subjects[e.i]!;
      // Browse matches a chumash through its parshiyos only.
      const values = s.facet === 'chumash' ? model.children(s.i).map((i) => model.subjects[i]!) : [s];
      for (const x of values) q.push(`${x.facet}=${encodeURIComponent(x.slug)}`);
    }
  }
  return `/browse?${q.join('&')}`;
}

/** What the reader is in, and the ways out: all languages, the other languages, the interactive site. */
function scopeLine(ctx: Ctx, model: Model, sc: LangScope): string {
  const link = (name: readonly [string, string], t: { href: string; n: number }) => `<a href="${ctx.esc(t.href)}">${ctx.ui(...name)}</a> <span class="count">${ctx.count(t.n)}</span>`;
  const all = allLanguages(model, sc.chain);
  const items = [
    `<strong>${ctx.ui(...PHRASES[sc.lang].only)}</strong>`,
    all ? link(['All languages', 'כל השפות'], all) : '',
    ...SCOPED_LANGS.filter((l) => l !== sc.lang).map((l) => {
      const t = langHref(model, l, sc.chain);
      return t ? link(langName(l), t) : '';
    }),
    `<a href="${ctx.esc(ctx.explore(browse(model, sc.lang, sc.chain)))}">${ctx.ui('Same filter in the interactive site', 'אותו סינון באתר האינטראקטיבי')}</a>`,
  ];
  return `<p class="lang-scope">${items.filter(Boolean).join(' · ')}</p>`;
}

/** Breadcrumbs: Topics › the language › (the speaker) › what is above the scope and has a page in this language › it. */
function crumbs(ctx: Ctx, model: Model, sc: LangScope): Crumb[] {
  const plan = langPlan(model).get(sc.lang)!;
  const sp = speakerOf(sc.chain);
  const name = langName(sc.lang);
  const head: Crumb[] = [
    { label: ctx.ui(...S.topics), href: '/topics', name: S.topics[0] },
    { label: ctx.ui(...name), href: `/languages/${sc.lang}`, name: name[0] },
  ];
  const elems = elemsOf(sc.chain);
  const here = elems[elems.length - 1];
  if (!here) return [...head, { label: speakerLabel(ctx, model, sp!.id), name: speakerName(model, sp!.id) }];
  if (sp) head.push({ label: speakerLabel(ctx, model, sp.id), href: langHref(model, sc.lang, [sp])!.href, name: speakerName(model, sp.id) });
  const crumb = (e: Elem, href: string): Crumb => ({ label: elemLabel(ctx, model, e), href, name: elemName(model, e) });
  const same = (p: LangScope) => (sp ? speakerOf(p.chain)?.id === sp.id && p.chain.length > 1 : !speakerOf(p.chain));
  const trail: Crumb[] = [];
  let top = sc;
  for (let p = plan.scopes.get(sc.parent ?? ''); p; p = plan.scopes.get(p.parent ?? '')) {
    if (!same(p)) continue;
    trail.unshift(crumb(elemsOf(p.chain).at(-1)!, p.path));
    top = p;
  }
  const first = elemsOf(top.chain)[0]!;
  if (first.k === 's')
    for (const a of [...model.ancestors(first.i)].reverse()) {
      if (a.i === first.i) continue;
      const t = langHref(model, sc.lang, sp ? [sp, { k: 's', i: a.i }] : [{ k: 's', i: a.i }]);
      if (t && !head.some((c) => c.href === t.href) && !trail.some((c) => c.href === t.href)) trail.unshift(crumb({ k: 's', i: a.i }, t.href));
    }
  return [...head, ...trail, { label: elemLabel(ctx, model, here), name: elemName(model, here) }];
}

function scopeView(model: Model, ctx: Ctx, route: Route<ScopeData>): string {
  const l = route.data.lang;
  const sc = langPlan(model).get(l)!.scopes.get(route.data.item)!;
  const { page, pages } = route.data;
  const sp = speakerOf(sc.chain);
  const elems = elemsOf(sc.chain);
  const last = elems[elems.length - 1];
  const s = last?.k === 's' ? model.subjects[last.i]! : undefined;

  // A group heading on a subject opens the page that holds exactly the scope's rows under it.
  const link = (g: Subject): string | null => {
    const e: Elem = { k: 's', i: g.i };
    const rows = sc.rows.filter((o) => under(model, o, e));
    const narrower = s && s.i !== g.i && model.ancestors(g.i).some((a) => a.i === s.i) ? [sc.chain.filter((x) => x !== last)] : [];
    for (const base of [...narrower, sc.chain]) {
      const href = langPage(model, l, [...base, e], rows);
      if (href) return href;
    }
    return sp ? pageOf(model, sp.id, rows) : null;
  };
  const body = scopeBody(ctx, model, {
    rows: sc.rows,
    chain: sc.chain,
    outline: sc.outline,
    rest: sc.rest,
    path: sc.path,
    page,
    pages,
    link,
    // Not one speaker's: by speaker, each group leading to the speaker's recordings in this language.
    // An outline's leftovers too: they are all of speakers with fewer than `SLICE_MIN` here.
    ...(sp
      ? {}
      : {
          grouping: {
            ...bySpeaker(ctx, model),
            // There is no who-teaches table here, so the groups are the way in: past 30 the smallest speakers
            // share one group, each row naming its speaker (40, the default, ran past the height limit).
            maxGroups: 30,
            singlesHead: (n: number) => ctx.ui(`Other speakers (${n})`, `מגידי שיעור נוספים (${n})`),
            links: (k: string) => {
              const id = k ? Number(k) : null;
              const t = langHref(model, l, [{ k: 'sp', id }]);
              if (!t) return '';
              const who = model.speaker(id);
              const [en, he] = langName(l);
              const label = !who
                ? ctx.ui(`All ${en} recordings with no speaker`, `כל ההקלטות ב${he} ללא מגיד שיעור`)
                : who.is_person || isRebbe(who)
                  ? ctx.ui(`All his ${en} recordings`, `כל הקלטותיו ב${he}`)
                  : ctx.ui(`All ${en} recordings under this name`, `כל ההקלטות ב${he} תחת שם זה`);
              return `<a class="slice" href="${ctx.esc(t.href)}">${label}</a> <span class="count">${ctx.count(t.n)}</span>`;
            },
          },
        }),
  });

  const lang = PHRASES[l].in;
  const what = elems.map((e) => elemName(model, e)).join(' · ');
  const who = sp ? speakerName(model, sp.id) : '';
  const title = `${[what, who].filter(Boolean).join(' — ')} ${lang[0]}`;
  const heading = elems.length ? elems.map((e) => elemLabel(ctx, model, e)).join(' · ') : speakerLabel(ctx, model, sp!.id);
  const by = [elems.length && sp ? speakerLabel(ctx, model, sp.id) : '', ctx.ui(...lang)].filter(Boolean).join(' · ');
  const hours = hoursOf(model, sc.rows);
  const main =
    `<h1>${heading} <span class="h-by">${by}</span>${page > 1 ? pageNote(ctx, page, pages) : ''}</h1>` +
    lede(ctx, [nRecordings(ctx, sc.rows.length), hours > 0 && ctx.hours(hours)]) +
    scopeLine(ctx, model, sc) +
    body;
  return ctx.layout({
    title: pageTitle(title, page),
    path: route.path,
    main,
    crumbs: crumbs(ctx, model, sc),
    description: `${title}: ${sc.rows.length} recordings`,
    explore: browse(model, l, sc.chain),
    noindex: sc.rows.length < 10,
    bodyClass: 'page-lang-scope',
  });
}

export default definePage<Data>({
  routes: (model) => [
    ...SCOPED_LANGS.map((lang): Route<Data> => ({ path: `/languages/${lang}`, data: { lang } })),
    ...[...langPlan(model).values()].flatMap((plan) =>
      [...plan.scopes.values()].flatMap((sc): Route<Data>[] => {
        const sitemap = sc.rows.length >= 10;
        const routes = sc.outline ? [{ path: sc.path, data: { item: sc.path, page: 1, pages: 1 } }] : pagedRoutes(sc.path, sc.path, sc.rows.length);
        return routes.map((r) => ({ path: r.path, data: { lang: plan.lang, ...r.data }, sitemap }));
      }),
    ),
  ],
  render: (route, model, ctx) =>
    'item' in route.data ? scopeView(model, ctx, route as Route<ScopeData>) : summary(model, ctx, route.path, route.data.lang),
});
