/**
 * Bidi isolation: every data string the archive writes (titles, names, chips, series titles) sits
 * in an element that isolates its direction (`<bdi>`, an element with `dir`, or the chrome pair
 * `<t-e>`/`<t-h>`, which page.css isolates), so a Hebrew title in the English interface keeps its
 * own order and never reorders the punctuation around it. Truncation is CSS only: no text is cut.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import recording from '../../pages/recording';

const SITES = join(import.meta.dirname, '../../../../..');
const model = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'));
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
const ctx = createCtx(model, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });
const HEB = /[֐-׿]/;
const ISOLATING = new Set(['BDI', 'T-E', 'T-H']);

/** Hebrew text nodes of `html` that no isolating element contains. */
function unisolated(html: string): string[] {
  const doc = new new Window().DOMParser().parseFromString(`<!DOCTYPE html><body>${html}</body>`, 'text/html');
  const out: string[] = [];
  const walk = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!HEB.test(n.textContent ?? '')) continue;
    let e = n.parentElement;
    while (e && e !== doc.body && !ISOLATING.has(e.tagName) && !e.hasAttribute('dir')) e = e.parentElement;
    if (!e || e === doc.body) out.push((n.textContent ?? '').trim());
  }
  return out;
}

describe('bidi isolation in the archive', () => {
  const he = model.rows.find((r) => HEB.test(r.title) && r.speaker_id !== null && r.part_no !== null)!;

  it('a Hebrew title in a recording row of the English page is isolated, whole', () => {
    const row = ctx.recordingRow(he);
    expect(unisolated(row)).toEqual([]);
    expect(row).toContain(ctx.esc(he.title)); // not truncated in markup
    expect(row).toMatch(/<bdi lang="(he|yi)">/);
  });

  it('chips, series titles and a whole recording page leave no Hebrew text unisolated', () => {
    expect(unisolated(ctx.chips(he, { grouped: true }))).toEqual([]);
    for (const s of model.series) expect(unisolated(ctx.link(s))).toEqual([]);
    const page = recording.render({ path: `/r/${he.id}`, data: he.o } as never, model, ctx);
    const body = page.slice(page.indexOf('<body'), page.lastIndexOf('</body>')).replace(/<script\b[^]*?<\/script>/g, '');
    expect(unisolated(body.replace(/^<body[^>]*>/, ''))).toEqual([]);
  });

  it('page.css isolates the chrome pair', () => {
    const css = readFileSync(join(import.meta.dirname, '../page.css'), 'utf8');
    expect(css).toMatch(/t-e,\s*t-h\s*\{\s*unicode-bidi: isolate;/);
  });
});
