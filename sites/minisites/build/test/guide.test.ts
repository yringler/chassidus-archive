/** The `guide` module on a guide of a whole sefer (docs/minisites/shaar-hayichud.md): its words phrase by phrase, and what a long one leaves out. */
import { describe, expect, it } from 'vitest';
import type { Guide, GuideBlock, GuideChapter } from '@tlt/data/types';
import guide from '../../framework/modules/guide/index';
import type { SiteCtx } from '../context';

const audio = [{ id: 'd-1', s: 5, e: 9, role: 'main' as const }];
const block = (key: string, more: Partial<GuideBlock>): GuideBlock => ({ key, kind: 'explanation', title: null, question: null, text: null, source: null, audio, ...more });
const chapter = (n: number): GuideChapter => ({
  n, sid: `sec:x:${n}`, title: [`About ${n}`, null], line: null, overview: ['O', null], links: [], seconds: 60, questions: [], terms: [],
  sections: [{ key: 's1', on_text: true, title: ['S', null], summary: ['Sum', null], in_maamar: null, opening: null, starts: { id: 'd-1', s: 5 },
    blocks: [block('s1-1', { kind: 'text', phrases: [{ he: 'אור <א>', tr: 'the *ohr*' }, { he: 'ב', tr: null }] }), block('s1-2', { kind: 'mashal', title: ['A king', null], text: ['T', null] })] }],
});
const made = (n: number): Guide => ({
  id: 'g', site: 's', slug: 'g', speaker_id: 1, piece_sid: 'work:x', title: ['X', 'איקס'], line: ['L', null], overview: ['O', null], links: [], classes: [{ id: 'd-1', n: 1, title: ['C', null], rough: false }],
  chapters: Array.from({ length: n }, (_, i) => chapter(i + 1)),
});
const ctxOf = (g: Guide): SiteCtx => ({
  site: { slug: 's' }, base: '/s', model: { guides: [g], follow: new Map() }, rows: [], cache: (_k: string, f: () => unknown) => f(), href: (m: string, _q: unknown, v: { n?: string }) => (m === 'site:section' ? `/s/chapters/${v.n}/` : null),
  archiveUrl: (id: string) => `https://a/r/${id}`, list: () => '<ul class="rows"></ul>', stats: () => ({ h: 1 }), t: (k: string) => k, b: (x: { en: string }) => x.en,
}) as unknown as SiteCtx;
const at = (g: Guide, path: string): string[] => guide.pages({ path, module: 'guide' }, ctxOf(g)).map((p) => guide.render(p, { path, module: 'guide' }, ctxOf(g)));

describe('a guide on a sefer', () => {
  it('has the words of the sefer with the translation, and a phrase he only reads with none', () => {
    const [html] = at(made(1), '/guides/:guide/:chapter/') as [string];
    expect(html).toContain('<li><span lang="he" dir="rtl">אור &lt;א&gt;</span><span lang="en" dir="ltr">the <i>ohr</i></span></li><li><span lang="he" dir="rtl">ב</span></li>');
    expect(html).toContain('data-ms-seek="5"');
    expect(html).toContain('href="/s/chapters/1/"');
    expect(html).not.toContain('gd-q"');          // no questions, no heading for them
  });
  it('titles a page in the language it has', () => {
    const [p] = guide.pages({ path: '/guides/:guide/:chapter/', module: 'guide' }, ctxOf(made(1)));
    expect(p?.title).toEqual({ en: 'About 1 (X, 1)', he: 'About 1 (איקס, א)' });
  });
  it('is printed whole and lists its meshalim only up to 12 chapters', () => {
    expect(at(made(12), '/guides/:guide/print/')).toHaveLength(1);
    expect(at(made(13), '/guides/:guide/print/')).toHaveLength(0);
    expect((at(made(12), '/guides/:guide/') as [string])[0]).toContain('A king');
    const [long] = at(made(13), '/guides/:guide/') as [string];
    expect(long).not.toMatch(/A king|\/print\//);
  });
});
