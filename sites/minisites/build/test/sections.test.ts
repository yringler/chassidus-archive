/** The section components (DESIGN C1–C9) and the build's pass over <main> (build/sections.ts). */
import { describe, expect, it } from 'vitest';
import type { SiteCtx } from '../context';
import { compactLists, finishMain } from '../sections';
import { STRINGS, type StringKey } from '../../framework/shared/i18n';
import { crumbs, group, monthGrid, partStrip, sections, siblings, whoTable, yearCalGrid, yearGrid } from '../../framework/modules/util';

const ctx = {
  base: '/s',
  t: (k: StringKey) => STRINGS[k][0],
  subject: () => undefined,
  isRebbe: (id: number | null) => id === 87,
  speakerHtml: (id: number | null) => (id === null ? 'Unattributed' : `T${id}`),
} as unknown as SiteCtx;

const row = (i: number) => `<li class="ms-row" id="r${i}">x</li>`;
const list = (n: number, from = 0) => `<ul class="ms-list" data-ms-list>${Array.from({ length: n }, (_, i) => row(from + i)).join('')}</ul>`;

describe('group()', () => {
  it('leaves open and level to the build when not given, honours them when given', () => {
    expect(group('A', 'b')).toContain('data-sec-auto open');
    expect(group('A', 'b')).toContain('<h2 class="ms-group-t" data-lv>');
    expect(group('A', 'b', { open: false, level: 3, id: 'g-a' })).toMatch(/^<details class="ms-group" data-sec id="g-a"><summary><h3 class="ms-group-t">A<\/h3>/);
    expect(group('A', '')).toBe('');
  });
});

describe('finishMain', () => {
  it('closes auto groups on a long page, gives ids, nests h3, adds Expand all', () => {
    const html = group('One', list(15)) + group('Two', list(15, 100)) + group('Three', group('Inner', list(2, 300)));
    const out = finishMain(ctx, html);
    expect(out).not.toContain('data-sec-auto');
    // The three top groups close; the lone inner group stays open inside its closed parent.
    expect(out.match(/<details[^>]*\sopen/g) ?? []).toHaveLength(1);
    expect(out).toContain('id="g-one"');
    expect(out).toContain('<h3 class="ms-group-t">Inner</h3>');
    expect(out).toContain('data-sec-all');
  });
  it('keeps a short page open', () => {
    const out = finishMain(ctx, group('One', list(2)) + group('Two', list(2, 10)));
    expect(out.match(/<details[^>]*\sopen/g) ?? []).toHaveLength(2);
  });
  it('adds an index with true counts for more than 8 groups, and t-<sp> ids for teachers', () => {
    const html = Array.from({ length: 9 }, (_, i) => group(`G${i}`, list(3, i * 10), { sp: i + 1 })).join('');
    const out = finishMain(ctx, html);
    expect(out).toContain('data-sec-index');
    for (let i = 1; i <= 9; i++) expect(out).toContain(`<a href="#t-${i}">`);
    expect(out).toContain('data-n="3"');
    expect(out.indexOf('data-sec-index')).toBeLessThan(out.indexOf('<details'));
  });
});

describe('compactLists', () => {
  it('marks every list once the page has more than 8 rows', () => {
    expect(compactLists(list(4) + list(4, 10))).not.toContain('ms-list-c');
    expect(compactLists(list(5) + list(5, 10)).match(/ms-list-c/g)).toHaveLength(2);
  });
});

describe('components', () => {
  it('sections(): closed over the trigger, index over 8, out-links', () => {
    const secs = Array.from({ length: 10 }, (_, i) => ({ id: `g-${i}`, label: `S${i}`, count: 5, body: list(5, i * 10) }));
    const out = sections(ctx, [...secs, { id: 'g-x', label: 'X', count: 40, href: '/s/x/' }]);
    expect(out).toContain('data-sec-index');
    expect(out).toContain('<a href="/s/x/" data-sec-out>');
    expect(out.match(/<details[^>]*\sopen/g) ?? []).toHaveLength(0);
  });
  it('crumbs(), siblings()', () => {
    expect(crumbs(ctx, [{ href: '/s/', label: 'S' }], 'Here')).toBe('<nav class="ms-crumbs" aria-label="Breadcrumb" data-he-label="נתיב"><ol><li><a href="/s/">S</a></li><li aria-current="page">Here</li></ol></nav>');
    const sib = siblings(ctx, { label: 'Chapters', prev: { href: '/s/1/', label: '1' }, next: null, at: [2, 3], strip: [1, 2, 3].map((n) => ({ href: `/s/${n}/`, label: `${n}`, n, current: n === 2 })) });
    expect(sib).toContain('rel="prev"');
    expect(sib).toContain('aria-current="page"');
    expect(sib).toContain('2 of 3');
  });
  it('grids: 30 day cells, years by decade, part ranges', () => {
    const m = monthGrid(ctx, '03', new Map([[19, { n: 12, href: '#d-03-19' }]]));
    expect(m.match(/<li/g)).toHaveLength(30);
    expect(m).toContain('data-grid="month"');
    expect(m).toContain('href="#d-03-19"');
    expect(yearCalGrid(ctx, new Map([['03-19', { n: 1, href: '#x' }]]))).toContain('data-grid="year"');
    const y = yearGrid(ctx, new Map([[5739, { n: 2, href: '#y-5739' }], [5752, { n: 1, href: '#y-5752' }]]));
    expect(y.match(/<li><span class="ms-grid-m">/g)).toHaveLength(2);
    const p = partStrip(ctx, 45);
    expect(p.ranges.map((r) => [r.from, r.to])).toEqual([[1, 15], [16, 30], [31, 45]]);
    expect(p.strip).toContain('href="#p-16"');
  });
  it('whoTable(): sorted by classes, singles folded when asked', () => {
    const t = whoTable(ctx, [
      { sp: 1, langs: ['yi'], classes: 3, hours: 2, href: '#t-1' },
      { sp: 2, langs: ['he'], classes: 9, hours: 5, href: '#t-2' },
      { sp: 3, langs: ['he'], classes: 1, hours: 1, href: '#t-one' },
      { sp: 4, langs: ['en'], classes: 1, hours: 1, href: '#t-one' },
    ], { singles: '#t-one' });
    expect(t.indexOf('T2')).toBeLessThan(t.indexOf('T1'));
    expect(t).not.toContain('T3');
    expect(t).toContain('href="#t-one"');
  });
  it('whoTable(): the Rebbe is in a body of his own above the teachers, however few his recordings', () => {
    const t = whoTable(ctx, [
      { sp: 2, langs: ['he'], classes: 9, hours: 5, href: '#t-2' },
      { sp: 87, langs: ['yi'], classes: 1, hours: 1, href: '#t-87' },
    ], { singles: '#t-one' });
    const his = /<tbody class="ms-who-rebbe">.*?<\/tbody>/s.exec(t)?.[0] ?? '';
    expect(his).toContain('T87');
    expect(his).not.toContain('T2');
    expect(t.indexOf('T87')).toBeLessThan(t.indexOf('T2'));
  });
});
