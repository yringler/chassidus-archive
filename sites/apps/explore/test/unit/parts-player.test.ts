/** Parts of recordings one after another (a playlist): each from its start to its end, and the queue waits. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { data } from '../../src/lib/data.svelte';
import { player } from '../../src/lib/player.svelte';
import { queue } from '../../src/lib/queue.svelte';

const ids = ['a', 'b', 'c'];
const part = (id: string, s: number, e: number) => ({ id, s, e, title: `part of ${id}` });
const list = { key: 'k', title: 'Joy', parts: [part('a', 100, 200), part('gone', 0, 60), part('b', 10, 90)] };
const settle = () => new Promise((r) => setTimeout(r));
/** The audio is at this second. */
const at = async (time: number) => {
  player.core.dispatchEvent(new CustomEvent('time', { detail: { time, duration: 1000 } }));
  await settle();
};

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(data, 'load').mockResolvedValue(undefined as never);
  vi.spyOn(data, 'ordinalOf').mockImplementation((id) => (ids.includes(id) ? ids.indexOf(id) : undefined));
  vi.spyOn(data, 'speaker').mockReturnValue(undefined as never);
  vi.spyOn(data, 'detail').mockImplementation(async (o) => ({ id: ids[o], o, title: `class ${ids[o]}`, duration_s: 1000, speaker_id: null, play: { src: 'x', url: 'https://x/a.mp3', mime: 'audio/mpeg' }, alts: [] }) as never);
  vi.spyOn(player, 'item').mockImplementation((o) => ({ id: ids[o]!, title: `class ${ids[o]}`, sp: null, d: 1000, o, b: 'x' }));
  queue.add([{ id: 'c', title: 'c', sp: null, d: 60, o: 2, b: 'x' }], 'end');
});
afterEach(() => {
  vi.restoreAllMocks();
  player.parts = null;
});

describe('parts', () => {
  it('go from one to the next at its end, past a class that is gone, and stop after the last', async () => {
    await player.playParts(list);
    expect(player.now).toMatchObject({ id: 'a', title: 'part of a' });
    expect(player.core.time).toBe(100);
    expect(player.core.track).toMatchObject({ part: true, album: 'Joy' });
    await at(199);
    expect(player.parts!.at).toBe(0);
    await at(200);
    expect([player.parts!.at, player.now!.id, player.span]).toEqual([2, 'b', expect.objectContaining({ s: 10, e: 90 })]);
    await at(90);
    expect(player.parts!.at).toBe(2);
    expect(queue.items.map((x) => x.id)).toEqual(['c']);
    // Play begins again.
    player.toggle();
    await settle();
    expect(player.parts!.at).toBe(0);
  });
  it('are gone back to, and end when something else is played', async () => {
    await player.playParts(list, 2);
    await at(12);
    await player.prev();
    expect(player.parts!.at).toBe(0);
    await player.play(2);
    expect([player.parts, player.now!.title]).toEqual([null, 'class c']);
  });
  it('save neither a place nor an end', async () => {
    await player.playParts(list);
    await at(150);
    player.core.state = 'playing';
    player.core.save(true);
    expect(player.position('a')).toBe(0);
  });
});
