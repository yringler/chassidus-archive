import { describe, expect, it } from 'vitest';
import { DataError, loadDetail, loadIndex, loadManifest, loadSlice, openData } from '../src/load';
import { fixtureFetch, fx } from './fixture';

const base = 'fixture:/v1';

describe('loader', () => {
  it('loads the manifest, then pins every request to its build', async () => {
    const log: string[] = [];
    const d = openData({ base, fetch: fixtureFetch(log) });
    const [idx, again] = await Promise.all([d.index(), d.index()]);
    expect(idx).toBe(again);
    expect(idx.n).toBe(58);
    const build = (await d.manifest()).build;
    expect(log).toEqual([`${base}/manifest.json`, `${base}/recordings/index.json?b=${build}`]);

    const r = await d.detail(40);
    expect(r?.id).toBe('1002190');
    expect(await d.detail(41)).toMatchObject({ o: 41 });
    expect(log.filter((u) => u.includes('detail/000.json'))).toHaveLength(1);
    expect(await d.detail(499)).toBeNull();

    expect((await d.slice('speaker', 8)).speaker_id).toBe(8);
    expect((await d.slice('work', 'tanya')).sid).toBe('work:tanya');
    expect((await d.entities()).length).toBe(fx.entities.length);
    expect((await d.audio()).n).toBe(58);
    expect((await d.json<unknown[]>('units.json')).length).toBe(8);
  });

  it('standalone loaders', async () => {
    const src = { base: base + '/', fetch: fixtureFetch() };
    expect((await loadManifest(src)).schema).toBe(1);
    expect((await loadIndex(src)).id).toEqual(fx.index.id);
    expect((await loadDetail(src, 57))?.id).toBe('g-1wrgxxg6');
    expect((await loadSlice(src, 'work', 'tanya')).rows.length).toBeGreaterThan(0);
  });

  it('fails clearly on a missing file, a wrong schema or a short column', async () => {
    const d = openData({ base, fetch: fixtureFetch() });
    await expect(d.slice('speaker', 12345)).rejects.toThrow(/HTTP 404/);
    const fake = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body });
    await expect(loadManifest({ base, fetch: fake({ schema: 2, build: 'x' }) })).rejects.toBeInstanceOf(DataError);
    await expect(loadIndex({ base, fetch: fake({ ...fx.index, t: [] }) })).rejects.toThrow(/column t/);
  });
});
