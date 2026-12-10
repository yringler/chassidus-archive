import { describe, expect, it, vi } from 'vitest';
import { PlayerCore, PositionStore, formatTime, timeFromUrl, type KeyValueStorage, type Track } from '../../src/index';

/** A scripted stand-in for HTMLAudioElement: the tests drive its events. */
class FakeAudio extends EventTarget {
  srcAttr: string | null = null;
  currentTime = 0;
  duration = NaN;
  paused = true;
  ended = false;
  readyState = 0;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  preload = 'none';
  failPlay: string | null = null;
  get src(): string {
    return this.srcAttr ?? '';
  }
  set src(v: string) {
    this.srcAttr = v;
    this.currentTime = 0;
    this.readyState = 0;
    this.duration = NaN;
    this.paused = true;
  }
  getAttribute(n: string): string | null {
    return n === 'src' ? this.srcAttr : null;
  }
  async play(): Promise<void> {
    if (this.failPlay) {
      const e = new Error('refused');
      e.name = this.failPlay;
      throw e;
    }
    this.paused = false;
    this.fire('playing');
  }
  pause(): void {
    this.paused = true;
    this.fire('pause');
  }
  fire(type: string): void {
    this.dispatchEvent(new Event(type));
  }
  meta(duration: number): void {
    this.duration = duration;
    this.readyState = 4;
    this.fire('loadedmetadata');
  }
  to(t: number): void {
    this.currentTime = t;
    this.fire('timeupdate');
  }
}

function memory(): KeyValueStorage & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

function setup(track: Partial<Track> = {}) {
  const audio = new FakeAudio();
  const storage = memory();
  const core = new PlayerCore(audio as unknown as HTMLAudioElement, { store: new PositionStore('tlt:', storage), mediaSession: false });
  const t: Track = { id: '42', title: 'T', sources: [{ url: 'https://a.example/1.mp3', src: 'r2' }], ...track };
  return { audio, storage, core, t };
}

describe('PlayerCore', () => {
  it('plays, pauses and reports state', async () => {
    const { audio, core, t } = setup();
    const states: string[] = [];
    core.addEventListener('state', (e) => states.push((e as CustomEvent<string>).detail));
    core.load(t);
    expect(audio.src).toBe('https://a.example/1.mp3');
    await core.play();
    expect(core.state).toBe('playing');
    core.pause();
    expect(core.state).toBe('paused');
    expect(states).toEqual(['paused', 'loading', 'playing', 'paused']);
  });

  it('seeks, clamps and skips 15 back / 30 forward', () => {
    const { audio, core, t } = setup();
    core.load(t);
    audio.meta(100);
    core.seek(40);
    expect(audio.currentTime).toBe(40);
    core.back();
    expect(audio.currentTime).toBe(25);
    core.forward();
    expect(audio.currentTime).toBe(55);
    core.seek(500);
    expect(audio.currentTime).toBe(100);
    core.seek(-3);
    expect(audio.currentTime).toBe(0);
  });

  it('keeps a seek made before metadata and applies it on load', () => {
    const { audio, core, t } = setup();
    core.load(t);
    core.seek(30);
    expect(core.time).toBe(30);
    audio.meta(100);
    expect(audio.currentTime).toBe(30);
  });

  it('sets and remembers the speed', () => {
    const { audio, core, storage, t } = setup();
    core.load(t);
    core.speed = 1.5;
    expect(audio.playbackRate).toBe(1.5);
    expect(storage.m.get('tlt:speed')).toBe('1.5');
    core.speed = 9;
    expect(core.speed).toBe(3);
    const again = setup();
    again.storage.m.set('tlt:speed', '1.25');
    const c2 = new PlayerCore(again.audio as unknown as HTMLAudioElement, { store: new PositionStore('tlt:', again.storage), mediaSession: false });
    c2.load(again.t);
    expect(again.audio.playbackRate).toBe(1.25);
  });

  it('saves the position every 5 s and restores it', async () => {
    const { audio, core, storage, t } = setup();
    core.load(t);
    await core.play();
    audio.meta(600);
    audio.to(3);
    expect(storage.m.get('tlt:pos:42')).toBeUndefined();
    audio.to(6);
    expect(storage.m.get('tlt:pos:42')).toBe('6');
    audio.to(8);
    expect(storage.m.get('tlt:pos:42')).toBe('6');
    audio.to(123.7);
    core.pause();
    expect(storage.m.get('tlt:pos:42')).toBe('123');

    const b = setup();
    b.storage.m.set('tlt:pos:42', '123');
    const c2 = new PlayerCore(b.audio as unknown as HTMLAudioElement, { store: new PositionStore('tlt:', b.storage), mediaSession: false });
    c2.load(b.t);
    expect(c2.time).toBe(123);
    expect(b.audio.preload).toBe('metadata');
    b.audio.meta(600);
    expect(b.audio.currentTime).toBe(123);
  });

  it('an explicit start (?t=) wins over the saved position', () => {
    const { audio, core, storage, t } = setup();
    storage.m.set('tlt:pos:42', '123');
    core.load(t, { start: timeFromUrl('?t=754') ?? 0 });
    audio.meta(1000);
    expect(audio.currentTime).toBe(754);
  });

  it('marks a recording done at 95% and restarts it next time', async () => {
    const { audio, core, storage, t } = setup();
    core.load(t);
    await core.play();
    audio.meta(100);
    audio.to(96);
    expect(storage.m.get('tlt:done:42')).toBe('1');
    expect(storage.m.get('tlt:pos:42')).toBeUndefined();
    core.load({ ...t });
    expect(core.time).toBe(0);
  });

  it('announces and emits the next part, cancelable', async () => {
    const next = { id: '43', title: 'Part 2', href: '/r/43' };
    const { audio, core, t } = setup({ next });
    const seen: string[] = [];
    core.addEventListener('upcoming', (e) => seen.push('upcoming:' + (e as CustomEvent<{ id: string }>).detail.id));
    core.addEventListener('next', (e) => {
      seen.push('next:' + (e as CustomEvent<{ id: string }>).detail.id);
      e.preventDefault();
    });
    core.load(t);
    await core.play();
    audio.meta(100);
    audio.to(50);
    audio.to(86);
    audio.to(90);
    audio.ended = true;
    audio.fire('ended');
    expect(seen).toEqual(['upcoming:43', 'next:43']);
    expect(core.state).toBe('ended');
  });

  it('falls back through alts keeping the position, then fails with the source link', async () => {
    const link = { src: 'hm', url: 'https://chassidus-content.com/yi/player/1' };
    const { audio, core, t } = setup({
      sources: [
        { url: 'https://a.example/dead.mp3', src: 'hm' },
        { url: 'https://b.example/alt.mp3', src: 'otzer' },
      ],
      link,
    });
    const sources: number[] = [];
    let failed: unknown = null;
    core.addEventListener('source', (e) => sources.push((e as CustomEvent<{ index: number }>).detail.index));
    core.addEventListener('fail', (e) => (failed = (e as CustomEvent<{ link: unknown }>).detail.link));
    core.load(t, { start: 30 });
    await core.play();
    audio.fire('error');
    expect(sources).toEqual([1]);
    expect(audio.src).toBe('https://b.example/alt.mp3');
    expect(core.time).toBe(30);
    audio.fire('error');
    expect(core.state).toBe('error');
    expect(failed).toEqual(link);
  });

  it('a track with no sources fails at once (link-only row)', () => {
    const { core, t } = setup({ sources: [], link: { src: 'otzer', url: 'https://otzerhachassidus.com/play/' } });
    let n = 0;
    core.addEventListener('fail', () => n++);
    core.load(t);
    expect(core.state).toBe('error');
    expect(n).toBe(1);
  });

  it('treats a stalled load as a failure', async () => {
    vi.useFakeTimers();
    const { core, t } = setup({ sources: [{ url: 'https://a.example/slow.mp3' }, { url: 'https://b.example/ok.mp3' }] });
    const c = core as PlayerCore;
    c.load(t);
    const audio = c.audio as unknown as FakeAudio;
    audio.play = async () => {}; // never starts
    await c.play();
    vi.advanceTimersByTime(20001);
    expect(c.index).toBe(1);
    vi.useRealTimers();
  });

  it('a refused autoplay leaves the player paused, not failed', async () => {
    const { audio, core, t } = setup();
    audio.failPlay = 'NotAllowedError';
    core.load(t);
    await core.play();
    expect(core.state).toBe('paused');
  });
});

describe('helpers', () => {
  it('timeFromUrl', () => {
    expect(timeFromUrl('?t=754')).toBe(754);
    expect(timeFromUrl('?id=1&t=12:34')).toBe(754);
    expect(timeFromUrl('?t=1:02:03')).toBe(3723);
    expect(timeFromUrl('?t=abc')).toBeNull();
    expect(timeFromUrl('')).toBeNull();
  });
  it('formatTime', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(754)).toBe('12:34');
    expect(formatTime(3723)).toBe('1:02:03');
    expect(formatTime(NaN)).toBe('0:00');
  });
});
