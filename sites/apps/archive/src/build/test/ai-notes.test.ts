/**
 * What the archive shows of the texts made from transcripts (docs/ai-notes-ux.md), on the fixture with invented notes and
 * aids: the line under the player, what the "AI notes" setting hides and what stands in its place, and the study aids.
 */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Aid, NoteSection, RecordingNotes } from '@tlt/data/types';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import type { Model } from '../contract';
import about from '../../pages/about';
import recording from '../../pages/recording';
import seforim from '../../pages/seforim';

const SITES = join(import.meta.dirname, '../../../../..');
const base = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
const host = `https://${base.site.sites.mini.host}`;

const r = base.rows.find((x) => x.play && x.canonical)!;
const section = base.subjects.find((s) => s.facet === 'section' && s.recordings > 0)!;
const part = (k: number): NoteSection => ({ s: k * 60, e: k * 60 + 59, title: [`Part ${k}`, `חלק ${k}`], gist: [null, null] }) as unknown as NoteSection;
const notes = (n: number): RecordingNotes =>
  ({ id: r.id, title: ['A title', 'כותרת'], summary: ['A summary.', 'תקציר.'], line: null, questions: [], outline: Array.from({ length: n }, (_, k) => part(k + 1)), moments: [], sessions: [], langs: ['en', 'he'], map: false, rough: false }) as unknown as RecordingNotes;
const text: Aid = { kind: 'text', href: `/tanya/part/1/text/?with=${r.id}`, name: ['Follow', 'לעקוב'], line: ['The text.', 'הטקסט.'] };
const guide: Aid = { kind: 'guide', href: '/a-site/guides/x/', name: ['Guide', 'מדריך'], line: ['Chapter by chapter', 'פרק אחר פרק'] };

const recordingPage = (over: Partial<Model>): string => {
  const model = { ...base, ...over };
  return recording.render({ path: `/r/${r.id}`, data: r.o }, model, createCtx(model, { urls, snippet: '', htmlClass: '', icon: () => '', langSwitch: '' }));
};

describe('the line under the player', () => {
  it('has its place and its words before anything plays, and leads to the outline without a script', () => {
    const h = recordingPage({ notes: () => notes(3) });
    const line = /<a class="cn-now"[^>]*>.*?<\/a>/.exec(h)![0];
    expect(line).toContain('href="#outline-h"');
    expect(line).not.toContain(' hidden');
    expect(line).toContain('3 parts');
    expect(h).toContain('id="outline-h"');
  });

  it('stays with the player while the source and the download stay in the page', () => {
    expect(recordingPage({ notes: () => notes(3) })).toMatch(/<\/tlt-player><a class="cn-now".*?<\/a><\/section><p class="listen-meta">/);
  });

  it('is not there without notes', () => {
    const h = recordingPage({});
    expect(h).not.toContain('cn-now');
    expect(h).not.toContain('data-ai-part');
  });
});

describe('the setting', () => {
  it('hides the notes and the line, and one line with "Turn on" stands in their place', () => {
    const h = recordingPage({ notes: () => notes(3) });
    expect(h).toMatch(/<a class="cn-now"[^>]* data-ai-part>/);
    expect(h).toMatch(/<section class="cn"[^>]* data-ai-part>/);
    expect(h.match(/data-ai-off/g)).toHaveLength(1);
    expect(h).toContain('data-tlt-ai-go="on"');
  });

  it('is offered at the end of the notice, at the foot of the notes, and in the footer', () => {
    const h = recordingPage({ notes: () => notes(3) });
    expect(/<p class="cn-by".*?<\/p>/.exec(h)![0]).toMatch(/data-tlt-ai-go="off">.*<\/button><\/p>$/);
    expect(h.match(/data-tlt-ai-set/g)).toHaveLength(2);
    expect(recordingPage({}).match(/data-tlt-ai-set/g)).toHaveLength(1);
  });

  it('is explained on the About page, at the address the notices link to', () => {
    const ctx = createCtx(base, { urls, snippet: '', htmlClass: '', icon: () => '', langSwitch: '' });
    const h = about.render({ path: '/about', data: 'about' }, base, ctx);
    expect(h.slice(h.indexOf('id="ai-notes"'), h.indexOf('</main>'))).toContain('data-tlt-ai-set');
  });
});

describe('study aids', () => {
  it('are rows under the player that lead to the collections, with the tag on what AI wrote only', () => {
    const h = recordingPage({ aids: { subjects: {}, pieces: {}, books: [], recordings: { [r.id]: [text, guide] } } });
    const list = /<ul class="aids">.*?<\/ul>/.exec(h)![0];
    const [a, b] = list.split('</li>');
    expect(a).toContain(`href="${host}${text.href}"`);
    expect(a).not.toContain('cn-ai');
    expect(b).toContain(`href="${host}${guide.href}"`);
    expect(b).toContain('cn-ai');
    expect(h.indexOf('class="aids"')).toBeGreaterThan(h.indexOf('</tlt-player>'));
  });

  it("are under the title of their subject's page, and nowhere when there are none", () => {
    const page = (m: Model): string =>
      seforim.render({ path: section.path, data: { item: section.i, page: 1, pages: 1 } }, m, createCtx(m, { urls, snippet: '', htmlClass: '', icon: () => '', langSwitch: '' }));
    const h = page({ ...base, aids: { subjects: { [section.sid]: [guide] }, pieces: {}, books: [], recordings: {} } });
    expect(h.indexOf('class="aids"')).toBeGreaterThan(h.indexOf('</h1>'));
    expect(h.indexOf('class="aids"')).toBeLessThan(h.indexOf('<section'));
    expect(page(base)).not.toContain('class="aids"');
  });
});
