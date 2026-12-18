/**
 * wechter site modules over the fixture: `site:toc` and `site:section` with `facet: "parsha"` (the
 * `/parsha/` door), the work mode of both unchanged, and `site:groups` (every row in exactly one group,
 * series subheadings, the year split).
 */
import { describe, expect, it } from 'vitest';
import type { RouteConfig } from '../../../build/config';
import { SiteCtx } from '../../../build/context';
import { loadModel } from '../../../build/data';
import { FIXTURE_DATA } from '../../../build/paths';
import toc from '../modules/toc';
import section from '../modules/section';
import groups, { grouped, yearKeys } from '../modules/groups';

const model = loadModel(FIXTURE_DATA);
const route = (path: string, module: string, params: Record<string, unknown>, title?: { he: string; en: string }) => ({ path, module, params, ...(title ? { title } : {}) }) as unknown as RouteConfig;

const parshaToc = route('/parsha/', 'site:toc', { facet: 'parsha' }, { he: 'על הפרשה', en: 'On the parsha' });
const parshaSec = route('/parsha/:n/', 'site:section', { facet: 'parsha', group: 'work', elsewhere: [{ href: '/parsha/:n/', label: { he: 'כולם', en: 'Everyone' } }] });
const toToc = route('/torah-or/', 'site:toc', { work: 'work:torah_or', hide_empty: true });
const toSec = route('/torah-or/:n/', 'site:section', { work: 'work:torah_or', group: 'series' });
const routes = [parshaToc, parshaSec, toToc, toSec];
const ctx = new SiteCtx({ slug: 'wechter', name: { he: 'ו', en: 'W' } } as never, model, model.rows, { cycle: new Map() }, [], routes, { contentDir: '.' });
const withParsha = model.rows.filter((r) => r.parsha.length);

describe('wechter site:toc with facet "parsha"', () => {
  const page = toc.pages(parshaToc, ctx)[0]!;
  const html = toc.render(page, parshaToc, ctx);
  it('makes one page with the route title, counting every row with a parsha', () => {
    expect(toc.pages(parshaToc, ctx)).toHaveLength(1);
    expect(page.title.en).toBe('On the parsha');
    expect(withParsha.length).toBeGreaterThan(0);
    expect(html).toContain(`<span class="ms-stats">${withParsha.length} `);
  });
  it('groups the parshiyos under their Chumash, in Chumash order, each linking its facet page', () => {
    expect(html.indexOf('id="c-bereishis"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="c-bereishis"')).toBeLessThan(html.indexOf('id="c-shemos"'));
    expect(html).toContain('href="/wechter/parsha/bereishis/"');
    expect(html).toContain('data-sid="parsha:noach"');
    // Bereishis before Noach (Subject.ord), not alphabetical by key.
    expect(html.indexOf('data-sid="parsha:bereishis"')).toBeLessThan(html.indexOf('data-sid="parsha:noach"'));
    // Only parshiyos with rows.
    const used = new Set(withParsha.flatMap((r) => r.parsha));
    for (const m of html.matchAll(/data-sid="(parsha:[^"]+)"/g)) expect(used.has(m[1]!)).toBe(true);
  });
  it('leaves the work mode as it was (cells link to the work section route)', () => {
    const w = toc.render(toc.pages(toToc, ctx)[0]!, toToc, ctx);
    expect(w).toContain('href="/wechter/torah-or/bereishis/"');
    expect(w).not.toContain('id="c-bereishis"');
  });
});

describe('wechter site:section with facet "parsha"', () => {
  const pages = section.pages(parshaSec, ctx);
  it('makes a page per parsha with rows, holding exactly its rows', () => {
    const used = new Set(withParsha.flatMap((r) => r.parsha));
    expect(pages.map((p) => p.path).sort()).toEqual([...used].map((s) => `/parsha/${ctx.sectionKey(s)}/`).sort());
    const b = pages.find((p) => p.path === '/parsha/bereishis/')!;
    const html = section.render(b, parshaSec, ctx);
    const mine = withParsha.filter((r) => r.parsha.includes('parsha:bereishis'));
    for (const r of mine) expect(html).toContain(`data-id="${r.id}"`);
    expect((html.match(/data-id="/g) ?? []).length).toBe(mine.length);
  });
  it('groups by sefer, links the sefer section page, prev / next and elsewhere', () => {
    const b = pages.find((p) => p.path === '/parsha/bereishis/')!;
    const html = section.render(b, parshaSec, ctx);
    expect(html).toContain('href="/wechter/torah-or/bereishis/"');
    expect(html).toContain('class="ms-sibs"');
    expect(html).toContain('href="/parsha/bereishis/"');
  });
  it('refuses another group', () => {
    const bad = route('/parsha/:n/', 'site:section', { facet: 'parsha', group: 'speaker' });
    const c2 = new SiteCtx({ slug: 'wechter' } as never, model, model.rows, { cycle: new Map() }, [], [parshaToc, bad], { contentDir: '.' });
    const p = section.pages(bad, c2)[0]!;
    expect(() => section.render(p, bad, c2)).toThrow(/group must be "work"/);
  });
  it('leaves the work mode as it was', () => {
    const w = section.pages(toSec, ctx);
    expect(w.some((p) => p.path === '/torah-or/bereishis/')).toBe(true);
  });
});

describe('wechter site:groups', () => {
  const doors = [
    { key: 'to', label: { he: 'תו', en: 'TO' }, where: { has: ['work', 'work:torah_or'] } },
    { key: 'rest', label: { he: 'שאר', en: 'Rest' } },
  ];
  it('puts every row in exactly one group (door: first match wins)', () => {
    const g = grouped(ctx, model.rows, { by: ['door'], doors });
    expect(g.reduce((a, x) => a + x.rows.length, 0)).toBe(model.rows.length);
    expect(new Set(g.flatMap((x) => x.rows.map((r) => r.id))).size).toBe(model.rows.length);
    expect(g[0]!.group.key).toBe('to');
  });
  it('cascades levels: a parsha group of at least min rows, the rest by the next level or Other', () => {
    const g = grouped(ctx, model.rows, { by: ['parsha', 'work'], min: 2 });
    expect(g.reduce((a, x) => a + x.rows.length, 0)).toBe(model.rows.length);
    for (const x of g.filter((y) => y.group.level === 'parsha')) {
      for (const r of x.rows) expect(r.parsha).toContain(x.group.key);
    }
  });
  it('splits by year with an undated page, and renders closed groups', () => {
    const r = route('/years/:year/', 'site:groups', { split: 'taught', by: ['door'], doors });
    const c2 = new SiteCtx({ slug: 'wechter', name: { he: 'ו', en: 'W' } } as never, model, model.rows, { cycle: new Map() }, [], [r], { contentDir: '.' });
    const pages = groups.pages(r, c2);
    const keys = yearKeys(model.rows);
    expect(pages.filter((p) => !p.path.includes('/page/')).map((p) => p.vars['year'])).toEqual(keys);
    const total = pages.filter((p) => !p.path.includes('/page/')).reduce((a, p) => a + (p.data as { rows: unknown[] }).rows.length, 0);
    expect(total).toBe(model.rows.length);
    const html = groups.render(pages[0]!, r, c2);
    expect(html).toContain('ms-pagehead');
  });
});
