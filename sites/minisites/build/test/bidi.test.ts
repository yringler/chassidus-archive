/**
 * Bidi isolation: every Hebrew data string must sit in its own isolate (an element with `dir`,
 * or <bdi>) so an English page can't reorder its quotes and dots, and nothing may cut a
 * string and append "…" (truncation is CSS text-overflow only).
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import { afterAll, describe, expect, it } from 'vitest';
import { renderRow, type RowData } from '../../framework/shared/row';
import { toHtml } from '../../framework/shared/vnode';
import { STRINGS } from '../../framework/shared/i18n';
import { ROW_LABELS } from '../context';
import { validateSite } from '../config';
import { loadModel } from '../data';
import { deriveCycle, deriveDays } from '../derive';
import { fontRegistry } from '../fonts';
import { generateSite } from '../generate';
import { FIXTURE_DATA, MINI_ROOT } from '../paths';

/** The page minus the chrome strings (which may end in … by design, e.g. "Finding today…"). */
function chromeless(html: string): string {
  let h = html;
  for (const x of Object.values(STRINGS).flat().sort((a, b) => b.length - a.length)) h = h.split(x).join('');
  return h;
}

const TITLE = `ובפרטות בחי'... "ח" לא תעשה`;

/** Hebrew text nodes whose nearest isolating ancestor is <html>/<body> (i.e. none). */
function unisolated(html: string): string[] {
  const w = new Window();
  w.document.write(html.replace(/<script[\s\S]*?<\/script>/g, ''));
  const out: string[] = [];
  const it = w.document.createTreeWalker(w.document.body, 4);
  for (let t = it.nextNode(); t; t = it.nextNode()) {
    if (!/[א-ת]/.test(t.textContent ?? '')) continue;
    let e = t.parentElement;
    while (e && !e.hasAttribute('dir') && e.tagName !== 'BDI') e = e.parentElement;
    if (!e || e.tagName === 'HTML' || e.tagName === 'BODY') out.push(`${t.parentElement?.className ?? ''}: ${(t.textContent ?? '').trim()}`);
  }
  w.close();
  return out;
}

const row: RowData = { id: '13825', t: TITLE, s: ['שונים', 'Various'], sp: 211, d: 921, l: 'yi', p: { u: 'https://x.test/a.mp3', m: 'audio/mpeg' }, a: [], k: 'https://x.test/p', r: 'https://x.test/r/13825', x: null };

describe('bidi isolation', () => {
  it('puts a Hebrew title in its own dir=auto isolate on an English page, unchanged', () => {
    const html = `<!doctype html><html lang="en" dir="ltr" data-ui="en"><body><ul>${toHtml(renderRow(row, ROW_LABELS))}</ul></body></html>`;
    expect(unisolated(html)).toEqual([]);
    const w = new Window();
    w.document.write(html);
    const t = w.document.querySelector('.ms-row-t');
    expect(t?.getAttribute('dir')).toBe('auto');
    expect(t?.textContent).toBe(TITLE);
    w.close();
  });

  const out = mkdtempSync(join(tmpdir(), 'ms-bidi-'));
  afterAll(() => rmSync(out, { recursive: true, force: true }));
  it('leaves no Hebrew text outside an isolate on any story page', () => {
    const model = loadModel(FIXTURE_DATA);
    const dev = join(MINI_ROOT, 'build/dev');
    const site = validateSite(JSON.parse(readFileSync(join(dev, 'story-site.json'), 'utf8')), new Set(Object.keys(fontRegistry())), 'story-site.json');
    const b = generateSite(site, dev, { model, env: { cycle: deriveCycle(model) }, days: deriveDays(model), out, js: 'x.js', langSnippet: '' });
    const bad: string[] = [];
    for (const f of b.files) if (f.endsWith('.html')) for (const u of unisolated(readFileSync(f, 'utf8'))) bad.push(`${f.slice(out.length)} ${u}`);
    expect(bad.slice(0, 10)).toEqual([]);
    for (const f of b.files) if (f.endsWith('.html')) expect(chromeless(readFileSync(f, 'utf8'))).not.toMatch(/[א-ת]…/);
  }, 60_000);
});

describe('Hebrew numerals', () => {
  it('covers years past 5500', async () => {
    const { hebYear } = await import('../../framework/modules/course/index');
    expect(hebYear(5785)).toBe('תשפ״ה');
    expect(hebYear(5752)).toBe('תשנ״ב');
    expect(hebYear(5900)).toBe('תת״ק');
  });
});
