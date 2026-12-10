import { describe, expect, it } from 'vitest';
import { Queue, QUEUE_KEY, type QueueItem } from '../../src/lib/queue.svelte';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const it_ = (id: string): QueueItem => ({ id, title: 't' + id, sp: null, d: 60, o: Number(id), b: 'x' });

describe('Queue', () => {
  it('adds, plays now, plays next, dedupes and persists', () => {
    const s = mem();
    const q = new Queue(s);
    q.add([it_('1'), it_('2')]);
    expect(q.at).toBe(-1);
    q.add([it_('3')], 'now');
    expect(q.items.map((x) => x.id)).toEqual(['3', '1', '2']);
    expect(q.current?.id).toBe('3');
    q.add([it_('2')], 'next');
    expect(q.items.map((x) => x.id)).toEqual(['3', '2', '1']);
    q.add([it_('1')], 'now');
    expect(q.items.map((x) => x.id)).toEqual(['3', '1', '2']);
    expect(q.current?.id).toBe('1');
    const r = new Queue(s);
    expect(r.items.map((x) => x.id)).toEqual(['3', '1', '2']);
    expect(r.current?.id).toBe('1');
    expect(JSON.parse(s.m.get(QUEUE_KEY)!).v).toBe(1);
  });
  it('moves and removes around the current item', () => {
    const q = new Queue(mem());
    q.add(['1', '2', '3', '4'].map(it_));
    q.jump(2);
    q.move(2, 0);
    expect(q.current?.id).toBe('3');
    expect(q.at).toBe(0);
    q.remove(1);
    expect(q.items.map((x) => x.id)).toEqual(['3', '2', '4']);
    q.clear();
    expect(q.items.map((x) => x.id)).toEqual(['3']);
  });
  it('re-adding the current item with `now` keeps it current', () => {
    const q = new Queue(mem());
    q.add([it_('1')], 'now');
    q.add([it_('1')], 'now');
    expect(q.items.map((x) => x.id)).toEqual(['1']);
    expect(q.at).toBe(0);
  });
});
