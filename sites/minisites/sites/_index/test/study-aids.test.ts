// The study aids page, its card, the descriptions and the sitemap (../study-aids.ts, ../describe.ts, ../sitemap.ts), on
// made-up aids: what is there is shown and linked, and a part with nothing in it is on neither the page nor the card.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe as group, expect, it } from 'vitest';
import type { StudyAids } from '@tlt/data/aids';
import type { Aid, Guide, Subject } from '@tlt/data/types';
import { describe as describePages, withDescription } from '../describe';
import type { Shell } from '../shell';
import { builtPages, writeSitemap } from '../sitemap';
import { aidsCard, descriptions, gather, renderStudyAids } from '../study-aids';

const aid = (kind: Aid['kind'], href: string): Aid => ({ kind, href, name: ['Name', 'שם'], line: ['A line', 'שורה'] });
const sub = (sid: string, label_en: string | null, label_he: string, x: Partial<Subject> = {}): Subject => ({ sid, label_en, label_he, parent: null, n: null, ord: null, ...x }) as Subject;
const subjects = [
  sub('w:b', 'Part Two', 'חלק ב', { ord: 2 }), sub('w:a', 'Part One', 'חלק א', { ord: 1 }),
  sub('s:b1', 'Chapter 1', 'פרק א', { parent: 0, n: 1, ord: 1 }), sub('s:a2', 'Chapter 2', 'פרק ב', { parent: 1, n: 2, ord: 9 }), sub('s:a0', 'Opening', 'פתיחה', { parent: 1, ord: 1 }),
  sub('p:1', null, 'מאמר'),
  // a book with a list of its own, whose chapters' pages are not under the list's address (the Rambam)
  sub('w:c', 'Book', 'ספר'), sub('s:c', 'Halachos', 'הלכות', { parent: 6 }), sub('s:c1', 'Chapter 1', 'פרק א', { parent: 7, n: 1, ord: 1 }),
];
const texts = { 's:b1': [aid('text', '/t/b/1/text/')], 's:a2': [aid('text', '/t/a/2/text/')], 's:a0': [aid('text', '/t/a/0/text/')], 's:c1': [aid('text', '/c/h/1/text/')] };
const study = (over: Partial<StudyAids> = {}): StudyAids => ({
  aids: { subjects: { ...texts, 'p:1': [aid('guide', '/x/guides/g/'), aid('side', '/m/1/passages/')] }, pieces: {}, recordings: {}, books: [{ work: 'w:c', href: '/t/list/', texts: 12, unit: ['maamarim', 'מאמרים'] }] },
  notes: 1200, stories: { told: 3, tellers: 2 }, parts: ['search', 'guides', 'side', 'text', 'stories', 'notes'], ...over,
});
const guides = [{ piece_sid: 'p:1', classes: [{ id: 'r1' }] }] as unknown as Guide[];
const shell: Shell = { css: 'x.css', js: 'x.js', icon: 'x.svg', lang: '', meta: '{}', hosts: { home: 'h.example', archive: 'a.example', explore: 'e.example', mini: { en: 'Collections', he: 'אוספים' } } };
const basi = { maamarim: [{ piece: 'p:1', year: 5711, chapter: 1 }] } as unknown as Parameters<typeof gather>[3];

const tmp = mkdtempSync(join(tmpdir(), 'tlt-aids-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

group('the study aids page', () => {
  const s = study();
  const g = gather(s, subjects, guides, basi);
  const html = renderStudyAids({ ...shell, study: s }, s, g);
  it('groups the texts by part, both in the order of the book', () => {
    expect(g.texts.map((p) => [p.name.en, p.items.map((x) => x.aid.href)])).toEqual([['Part One', ['/t/a/0/text/', '/t/a/2/text/']], ['Part Two', ['/t/b/1/text/']]]);
  });
  it('names a maamar of the Basi LeGani series by its year, another by its label', () => {
    expect(g.guides[0]?.name.en).toBe('Basi LeGani 5711');
    expect(gather(s, subjects, guides, null).guides[0]?.name.en).toBe('מאמר');
  });
  it('links every aid, the stories, an example, and a search that works without a script', () => {
    expect(html).toContain('12 maamarim');
    for (const h of ['/t/list/', '/x/guides/g/', '/m/1/passages/', '/t/b/1/text/', 'https://e.example/stories/told', 'https://a.example/r/r1#ai-notes']) expect(html).toContain(`href="${h}"`);
    expect(html).toMatch(/<form [^>]*action="https:\/\/e\.example\/search" method="get">/);
    expect(html).toContain('1,200');
  });
  it('has the notice, the way back, and a heading for each link at the top', () => {
    expect(html).toContain('Expect mistakes.');
    expect(html).toContain('href="/"');
    for (const [, id] of html.matchAll(/class="ix-pill" href="#(\w+)"/g)) expect(html).toContain(`<section id="${id}"`);
  });
  it('leaves out a part with nothing in it, on the page and on the card', () => {
    const few = study({ parts: ['text'] });
    const only = renderStudyAids({ ...shell, study: few }, few, g);
    expect(only.match(/<section id="/g)).toHaveLength(1);
    expect(aidsCard(few).match(/href="\/study-aids\/#/g)).toHaveLength(1);
    expect(aidsCard(study({ parts: [] }))).toBe('');
    expect(aidsCard()).toBe('');
  });
  it('describes each page once, and says when one is missing', () => {
    const d = descriptions(g);
    expect(d.get('/t/a/2/text/')).toBe('Tanya, Part One, Chapter 2: the printed text, to follow while listening to recorded classes.');
    const once = withDescription('<head><title>x</title></head>', 'a "b"');
    expect(once).toContain('<meta name="description" content="a &quot;b&quot;">');
    expect(withDescription(once, 'other')).toBe(once);
    expect(describePages(tmp, new Map([['/none/', 'x']]))).toEqual([expect.stringMatching(/^1 study aids have no page/)]);
  });
});

group('the sitemap', () => {
  it('lists the pages, without noindex pages, print sheets and data folders', () => {
    const put = (p: string, head = '') => { mkdirSync(join(tmp, 'mini', p), { recursive: true }); writeFileSync(join(tmp, 'mini', p, 'index.html'), `<head>${head}</head>`); };
    put(''); put('a/b'); put('a/page/3', '<meta name="robots" content="noindex">'); put('a/b/print'); put('_x');
    expect(builtPages(join(tmp, 'mini'))).toEqual(['/', '/a/b/']);
    writeSitemap(join(tmp, 'mini'), 'c.example');
    expect(readFileSync(join(tmp, 'mini/sitemap.xml'), 'utf8')).toContain('<loc>https://c.example/a/b/</loc>');
    expect(readFileSync(join(tmp, 'mini/robots.txt'), 'utf8')).toBe('User-agent: *\nAllow: /\nSitemap: https://c.example/sitemap.xml\n');
  });
});
