/**
 * Collection links on a speaker page: the archive reads the collection's registry (`dist/mini/sites.json`,
 * `RegistryEntry.speaker_pages`) and links each speaker's page to every collection page dedicated to him
 * (`Model.miniPages`, `pages/speakers.ts` `miniBlock`). Fixture registry written to a temp file here.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Registry } from '@tlt/data/types';
import { createCtx } from '../ctx';
import { loadModel, miniPagesOf } from '../model';
import speakers from '../../pages/speakers';

const SITES = join(import.meta.dirname, '../../../../..');
const FIX = join(SITES, 'packages/data/fixtures/v1');
const base = loadModel(FIX, join(SITES, 'config'));
const sp = base.speakers.find((s) => s.recordings > 0 && s.name_en)!;
const card = { wa: { theme: 'default', palette: 'default', brand: 'indigo', scheme: 'light' }, vars: {} } as const;
const entry = (slug: string, name: string, pages: Registry['sites'][number]['speaker_pages']) => ({
  slug, name: { en: name, he: name }, short_name: { en: name, he: name }, tagline: { en: '', he: '' }, group: 'voices' as const,
  recordings: 1, hours: 1, card, featured: null, ui_langs: ['en' as const], ...(pages ? { speaker_pages: pages } : {}),
});
const reg: Registry = {
  schema: 1, build: base.manifest.build,
  sites: [
    entry('rambam', 'Rambam', [{ speaker: sp.id, path: '/rambam/teachers/' + sp.id + '/', title: { en: 'His Rambam', he: 'הרמב"ם שלו' } }]),
    entry('his-site', 'His Site', [{ speaker: sp.id, path: '/his-site/', title: { en: 'His Site', he: 'His Site' } }]),
    entry('other', 'Other', undefined),
  ],
};
const dir = mkdtempSync(join(tmpdir(), 'mini-links-'));
const file = join(dir, 'sites.json');
writeFileSync(file, JSON.stringify(reg));
const model = loadModel(FIX, join(SITES, 'config'), file);
const urls = new Map(['archive.css', 'player.js', 'favicon.svg', 'lang.js', 'boot.js'].map((n) => [n, `/assets/${n}`]));
const ctx = createCtx(model, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' });
const render = (m: typeof model) =>
  speakers.render({ path: sp.path, data: { kind: 'speaker', id: sp.id } } as never, m, createCtx(m, { urls, snippet: '', htmlClass: 'shiurim-archive', icon: () => '', langSwitch: '' }));

describe('collection links on a speaker page', () => {
  it('reads the registry by speaker, in site order', () => {
    const m = miniPagesOf(file);
    expect([...m.keys()]).toEqual([sp.id]);
    expect(m.get(sp.id)!.map((p) => p.slug)).toEqual(['his-site', 'rambam']);
    expect(miniPagesOf(join(dir, 'none.json')).size).toBe(0);
    expect(miniPagesOf(null).size).toBe(0);
  });

  it('links every page, naming the site and, for a topic site, the page', () => {
    const host = `https://${model.site.sites.mini.host}`;
    const h = render(model);
    expect(h).toContain('On the collections site:');
    expect(h).toContain(`href="${host}/rambam/teachers/${sp.id}/"`);
    expect(h).toContain(`href="${host}/his-site/"`);
    expect(h).toMatch(/Rambam.*: .*His Rambam/);
    void ctx;
  });

  it('shows nothing without a registry', () => {
    expect(render(base)).not.toContain('On the collections site');
    expect(base.miniPages(sp.id)).toEqual([]);
  });
});
