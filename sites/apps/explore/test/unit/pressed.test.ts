/** The notes open by themselves (the setting "open when I press play") only on the visitor's own press, never as the queue goes on. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { player } from '../../src/lib/player.svelte';
import { queue } from '../../src/lib/queue.svelte';

// The files of the catalog are not here, and never come: these tests need only what is known at the press.
vi.stubGlobal('fetch', () => new Promise(() => {}));
const item = (id: string) => ({ id, title: id, sp: null, d: 60, o: 0, b: 'x' });

afterEach(() => {
  queue.clear();
  player.pressed = null;
});

describe('pressed', () => {
  it('is the queue item the visitor chose, and nothing once the queue goes on', () => {
    queue.add([item('a'), item('b')], 'end');
    void player.playAt(0).catch(() => {});
    expect(player.pressed).toBe('a');
    void player.next(true).catch(() => {});
    expect([queue.current?.id, player.pressed]).toEqual(['b', null]);
  });
  it('is set by play on the bar, not by pause', () => {
    queue.add([item('a')], 'end');
    queue.jump(0);
    player.state = 'playing';
    player.toggle();
    expect(player.pressed).toBeNull();
    player.state = 'paused';
    player.toggle();
    expect(player.pressed).not.toBeNull();
  });
});
