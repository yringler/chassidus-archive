/** A speaker's own websites (`Speaker.sites`) on his archive page: buttons under his name, and `sameAs` for search engines. */
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Speaker } from '@tlt/data/types';
import { createCtx } from '../ctx';
import { loadModel } from '../model';
import speakers from '../../pages/speakers';

const SITES = join(import.meta.dirname, '../../../../..');
const model = loadModel(join(SITES, 'packages/data/fixtures/v1'), join(SITES, 'config'), null);
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
const sp = model.speakers.find((s) => s.role !== 'rebbe' && s.recordings > 0)!;
const render = (sites?: Speaker['sites']) => {
  const { sites: _, ...rest } = sp;
  const own: Speaker = sites ? { ...rest, sites } : rest;
  const m = { ...model, speaker: (id: number) => (id === sp.id ? own : model.speaker(id)) } as typeof model;
  return speakers.render({ path: sp.path, data: { kind: 'speaker', id: sp.id } } as never, m, createCtx(m, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' }));
};
const web = { kind: 'website', url: 'https://www.example.org/', name: { en: "Rabbi X's <site>", he: 'האתר' } } as const;
const tube = { kind: 'youtube', url: 'https://www.youtube.com/@x', name: { en: 'The channel', he: 'הערוץ' } } as const;

describe("a speaker's own websites", () => {
  it('shows each one between his name and his totals, the host only for a website', () => {
    const h = render([web, tube]);
    expect(h).toContain('His own sites:');
    expect(h).toContain(`href="${web.url}"`);
    expect(h).toContain(`href="${tube.url}"`);
    expect(h).toContain('>example.org</span>');
    expect(h).not.toContain('>youtube.com</span>');
    expect(h).not.toContain('<site>');
    expect(h.indexOf('own-sites')).toBeGreaterThan(h.indexOf('<h1'));
    expect(h.indexOf('own-sites')).toBeLessThan(h.indexOf('class="lede"'));
    expect(h).toContain('"sameAs":["https://www.example.org/","https://www.youtube.com/@x"]');
  });

  it('says "site" for one, and nothing for none', () => {
    expect(render([web])).toContain('His own site:');
    expect(render()).not.toContain('own-sites');
    expect(render()).not.toContain('sameAs');
  });
});
