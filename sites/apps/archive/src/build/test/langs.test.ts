/**
 * Language scopes (`pages/a2/langs.ts`, `pages/languages.ts`), on the fixture and, since its scopes are
 * too small to be outlined, on the fixture's rows repeated 40 times.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listOnce } from '@tlt/data-client';
import type { Ordinal } from '@tlt/data/types';
import languages from '../../pages/languages';
import speakers from '../../pages/speakers';
import { langHref, langPlan, type LangScope, SCOPED_LANGS } from '../../pages/a2/langs';
import { catalog, LIST_MAX } from '../../pages/a2/list';
import { scopePlan, under } from '../../pages/a2/scope';
import { type Model, ROUTE_PATH } from '../contract';
import { createCtx } from '../ctx';
import { readBuilt } from '../folders';
import { loadModel } from '../model';

const SITES = join(import.meta.dirname, '../../../../..');
const base = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));

/** The same model with every row `k` times over. */
function repeated(m: Model, k: number): Model {
  const times = <T>(a: ArrayLike<T>): T[] => Array.from({ length: k }, () => Array.from(a)).flat();
  const index = Object.fromEntries(Object.entries(m.index).map(([key, v]) => [key, key === 'n' ? m.index.n * k : Array.isArray(v) && v.length === m.index.n ? times(v) : v])) as unknown as Model['index'];
  const all = Array.from({ length: index.n }, (_, o) => o);
  return {
    ...m,
    index,
    rows: times(m.rows),
    bySpeaker: (id) => all.filter((o) => index.sp[o] === id),
    bySubject: (i) => all.filter((o) => index.f[o]!.includes(i)),
  };
}
const big = repeated(base, 40);

/** The recordings a path holds: a scope of the language, or a page of all languages. */
function rowsAt(model: Model, scopes: ReadonlyMap<string, LangScope>, path: string): readonly Ordinal[] {
  const sc = scopes.get(path);
  if (sc) return sc.rows;
  const sp = model.speakers.find((s) => s.path === path);
  if (sp) return catalog(model, sp.id).rows;
  if (path === '/speakers/unlisted') return catalog(model, null).rows;
  const s = model.subjects.find((x) => x.path === path);
  if (s) return listOnce(model.index, Array.from({ length: model.index.n }, (_, o) => o).filter((o) => under(model, o, { k: 's', i: s.i })));
  const own = scopePlan(model).scopes.get(path);
  expect(own, `no page at ${path}`).toBeDefined();
  return own!.rows;
}

describe.each([
  ['the fixture', base],
  ['the fixture 40 times over', big],
])('language scopes on %s', (_name, model) => {
  const plan = langPlan(model);
  const scopes = [...plan.values()].flatMap((p) => [...p.scopes.values()]);

  it('gives every scope only rows of its language, under its whole chain', () => {
    expect(scopes.length).toBeGreaterThan(0);
    for (const sc of scopes) {
      expect(sc.rows.length).toBeGreaterThan(0);
      for (const o of sc.rows) {
        expect(model.index.l[o]).toBe(sc.lang);
        for (const e of sc.chain)
          if (e.k === 'sp') expect(model.index.sp[o] ?? null).toBe(e.id);
          else expect(under(model, o, e)).toBe(true);
      }
    }
  });

  it('counts in every outline group exactly what its page holds, and loses no row', () => {
    for (const sc of scopes) {
      if (!sc.outline) continue;
      const mine = plan.get(sc.lang)!.scopes;
      const held = new Set<Ordinal>(sc.rest);
      for (const lv of sc.outline)
        for (const g of lv.groups) {
          const rows = rowsAt(model, mine, g.href);
          expect(rows.length, `${sc.path} -> ${g.href}`).toBe(g.n);
          for (const o of rows) {
            expect(model.index.l[o]).toBe(sc.lang);
            held.add(o);
          }
        }
      expect([...sc.rows].filter((o) => !held.has(o))).toEqual([]);
    }
  });

  it('has one page per path, and every path is a route', () => {
    const paths = languages.routes(model);
    const all = [...paths].map((r) => r.path);
    expect(new Set(all).size).toBe(all.length);
    for (const p of all) expect(p).toMatch(ROUTE_PATH);
    for (const l of SCOPED_LANGS) expect(all).toContain(`/languages/${l}`);
  });

  it('sends a speaker recorded in one language only to their page of every language', () => {
    let seen = 0;
    for (const sp of model.speakers) {
      const rows = catalog(model, sp.id).rows;
      const l = model.index.l[rows[0]!];
      if (!l || rows.some((o) => model.index.l[o] !== l)) continue;
      seen++;
      expect(langHref(model, l, [{ k: 'sp', id: sp.id }])).toEqual({ href: sp.path, n: rows.length });
      expect(plan.get(l)!.scopes.has(`/languages/${l}${sp.path}`)).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('a language scope page', () => {
  const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
  const ctx = createCtx(big, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });
  const routes = [...languages.routes(big)];
  const plan = langPlan(big);
  const render = (path: string) => languages.render(routes.find((r) => r.path === path)!, big, ctx);

  it('outlines a scope too long for a list', () => {
    const outlined = [...plan.values()].flatMap((p) => [...p.scopes.values()]).filter((s) => s.outline);
    expect(outlined.length).toBeGreaterThan(0);
    for (const sc of outlined) expect(sc.rows.length).toBeGreaterThan(LIST_MAX);
  });

  it('says its count, names its language and lists only its rows', () => {
    for (const p of plan.values())
      for (const sc of p.scopes.values()) {
        const h = render(sc.path);
        expect(readBuilt(h).n, sc.path).toBe(sc.rows.length);
        expect(h).toContain('<p class="lang-scope">');
        expect(h).toContain('recordings only');
        for (const m of h.matchAll(/<li class="rec"[^>]*>/g)) expect(m[0]).toContain(` data-l="${p.lang}"`);
      }
  });

  it('says on a speaker’s page that is all in one language which it is, and leads back into it', () => {
    let seen = 0;
    for (const sp of big.speakers) {
      const rows = catalog(big, sp.id).rows;
      const l = big.index.l[rows[0]!];
      if (!l || rows.some((o) => big.index.l[o] !== l)) continue;
      seen++;
      const h = speakers.render({ path: sp.path, data: { kind: 'speaker', id: sp.id } } as never, big, ctx);
      expect(h).toContain(`<p class="langs"><t-e>All in `);
      expect(h).toContain(`href="/languages/${l}"`);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('keeps thin pages out of search engines', () => {
    for (const r of routes) {
      const d = r.data as { item?: string; lang: 'yi' | 'he' | 'en' };
      if (d.item) expect(r.sitemap).toBe(plan.get(d.lang)!.scopes.get(d.item)!.rows.length >= 10);
    }
  });
});
