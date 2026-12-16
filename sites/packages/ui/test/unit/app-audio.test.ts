import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FromShell, TLTFamilyGlobal, ToShell } from '../../src/family/contract';
import { AppAudio, audioTrack, nativeAudioHost } from '../../src/player/app-audio';
import { adopt } from '../../src/player/app';
import { PlayerCore, PositionStore, type KeyValueStorage, type Track } from '../../src/index';

/** A stand-in for the app: a window that receives `tltfamily` events, and a global that records posts. */
function fakeApp(
  settings: Record<string, unknown> = {
    downloads: true,
    backgroundAudio: true,
  },
) {
  const w = new EventTarget() as unknown as Window;
  const posts: ToShell[] = [];
  const g = {
    contract: 1,
    shell: { platform: 'android', version: '1.1.0' },
    tool: 'shiurim',
    settings,
    time: null,
    audio: { version: 1 },
    post: (m: ToShell) => void posts.push(m),
  } as unknown as TLTFamilyGlobal;
  (w as unknown as { TLTFamily: TLTFamilyGlobal }).TLTFamily = g;
  const push = (d: FromShell) => w.dispatchEvent(new CustomEvent('tltfamily', { detail: d }));
  return { w, g, posts, push };
}

const track: Track = {
  id: '5411',
  title: 'Tanya 1',
  artist: 'Rabbi A',
  duration: 3600,
  sources: [
    {
      url: 'https://chassidus.torahlearningtools.com/a/5411.mp3',
      mime: 'audio/mpeg',
      src: 'r2',
    },
    { url: 'https://media.heichalapp.com/5411.mp3', src: 'hm' },
  ],
};

function memory(): KeyValueStorage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}

function coreWithApp() {
  const app = fakeApp();
  const audio = new AppAudio(app.g, app.w);
  const core = new PlayerCore(audio, {
    store: new PositionStore('tlt:', memory()),
    mediaSession: false,
    app: false,
  });
  return { ...app, audio, core };
}

const player = (session: string, state: string, position = 0, extra: Record<string, unknown> = {}): FromShell =>
  ({
    type: 'audio.player',
    session,
    id: '5411',
    state,
    position,
    duration: 3600,
    rate: 1,
    local: false,
    ...extra,
  }) as FromShell;

afterEach(() => vi.unstubAllGlobals());

describe('nativeAudioHost', () => {
  it('is the global only with contract 1 and audio version 1', () => {
    expect(nativeAudioHost(undefined)).toBeNull();
    expect(nativeAudioHost(new EventTarget() as unknown as Window)).toBeNull();
    const { w, g } = fakeApp();
    expect(nativeAudioHost(w)).toBe(g);
    (g as { audio?: unknown }).audio = undefined;
    expect(nativeAudioHost(w)).toBeNull();
  });
});

describe('audioTrack', () => {
  it('keeps the sources in order, drops what the app does not need, and strips the hash from the page', () => {
    expect(audioTrack(track, 'https://archive.shiurim.torahlearningtools.com/r/5411/#t')).toEqual({
      id: '5411',
      title: 'Tanya 1',
      artist: 'Rabbi A',
      duration: 3600,
      sources: [
        {
          url: 'https://chassidus.torahlearningtools.com/a/5411.mp3',
          mime: 'audio/mpeg',
        },
        { url: 'https://media.heichalapp.com/5411.mp3' },
      ],
      page: 'https://archive.shiurim.torahlearningtools.com/r/5411/',
    });
  });
});

describe('AppAudio under the player core', () => {
  it('sends nothing when a track is only shown, and loads it on the first play', async () => {
    const { core, posts, audio } = coreWithApp();
    core.load(track, { start: 42 });
    expect(posts).toEqual([]);
    await core.play();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      start: 42,
      type: 'audio.load',
      session: audio.session,
      url: track.sources[0]!.url,
      autoplay: true,
      rate: 1,
      track: { id: '5411', title: 'Tanya 1' },
    });
  });

  it('follows the app: metadata, playing, position, pause, end', async () => {
    const { core, push, audio } = coreWithApp();
    const states: string[] = [];
    core.addEventListener('state', () => states.push(core.state));
    core.load(track);
    await core.play();
    push(player(audio.session, 'playing', 10));
    expect(core.state).toBe('playing');
    expect(core.duration).toBe(3600);
    expect(core.time).toBe(10);
    push(player(audio.session, 'paused', 12));
    expect(core.state).toBe('paused');
    let next = 0;
    core.addEventListener('ended', () => next++);
    push(player(audio.session, 'ended', 3600));
    expect(core.state).toBe('ended');
    expect(states).toContain('playing');
  });

  it('turns controls into messages once loaded', async () => {
    const { core, posts, push, audio } = coreWithApp();
    core.load(track);
    await core.play();
    push(player(audio.session, 'playing', 5));
    posts.length = 0;
    core.pause();
    core.seek(100);
    core.speed = 1.5;
    void core.play();
    expect(posts).toEqual([
      { type: 'audio.control', session: audio.session, action: 'pause' },
      {
        type: 'audio.control',
        session: audio.session,
        action: 'seek',
        value: 100,
      },
      {
        type: 'audio.control',
        session: audio.session,
        action: 'rate',
        value: 1.5,
      },
      { type: 'audio.control', session: audio.session, action: 'play' },
    ]);
  });

  it('an error from the app falls back to the next source', async () => {
    const { core, posts, push, audio } = coreWithApp();
    core.load(track);
    await core.play();
    push(player(audio.session, 'error', 0));
    expect(core.index).toBe(1);
    const loads = posts.filter((p) => p.type === 'audio.load');
    expect(loads.map((p) => (p as { url: string }).url)).toEqual([track.sources[0]!.url, track.sources[1]!.url]);
  });

  it('ignores other sessions, and goes paused when replaced (idle)', async () => {
    const { core, push, audio } = coreWithApp();
    core.load(track);
    await core.play();
    push(player(audio.session, 'playing', 5));
    push(player('someone-else', 'paused', 99, { id: 'other' }));
    expect(core.state).toBe('playing');
    push(player(audio.session, 'idle', 0, { duration: null }));
    expect(core.state).toBe('paused');
  });

  it("takes over the app's session for the same recording after a navigation", () => {
    const { core, push, audio, posts } = coreWithApp();
    core.load(track);
    push(player('old-page', 'playing', 300));
    expect(audio.session).toBe('old-page');
    expect(core.state).toBe('playing');
    core.pause();
    expect(posts).toEqual([{ type: 'audio.control', session: 'old-page', action: 'pause' }]);
  });

  it("takes over without seeking back to the page's saved start when the data has no duration", () => {
    const { core, push, audio, posts } = coreWithApp();
    core.load({ ...track, duration: null }, { start: 295 });
    push(player('old-page', 'playing', 300));
    expect(audio.session).toBe('old-page');
    expect(core.time).toBe(300);
    expect(posts).toEqual([]);
  });

  it('plays again from the start after the end', async () => {
    const { core, push, audio, posts } = coreWithApp();
    core.load(track);
    await core.play();
    push(player(audio.session, 'playing', 3590));
    push(player(audio.session, 'ended', 3600));
    posts.length = 0;
    await core.play();
    expect(posts).toEqual([
      expect.objectContaining({
        type: 'audio.load',
        session: audio.session,
        start: 0,
      }),
    ]);
    push(player(audio.session, 'playing', 1));
    expect(core.time).toBe(1);
  });

  it('a new track releases the previous file unless it had ended', async () => {
    const { core, posts, push, audio } = coreWithApp();
    core.load(track);
    await core.play();
    push(player(audio.session, 'playing', 5));
    posts.length = 0;
    core.load({
      ...track,
      id: '2',
      sources: [{ url: 'https://chassidus.torahlearningtools.com/a/2.mp3' }],
    });
    expect(posts).toEqual([{ type: 'audio.control', session: audio.session, action: 'stop' }]);
  });
});

describe('adopt (the chunk the core loads inside the app)', () => {
  it('moves a loaded track over to the app, keeping its position', () => {
    const app = fakeApp();
    vi.stubGlobal('window', app.w);
    const el = { paused: true, pause: vi.fn() } as unknown as HTMLAudioElement;
    const fakeEl = Object.assign(new EventTarget(), {
      src: '',
      currentSrc: '',
      currentTime: 0,
      duration: NaN,
      paused: true,
      ended: false,
      readyState: 0,
      playbackRate: 1,
      defaultPlaybackRate: 1,
      preload: 'none',
      getAttribute: () => null,
      play: async () => {},
      pause: el.pause,
    });
    const core = new PlayerCore(fakeEl, {
      store: new PositionStore('tlt:', memory()),
      mediaSession: false,
      app: false,
    });
    core.load(track, { start: 120 });
    adopt(core);
    expect(core.audio).toBeInstanceOf(AppAudio);
    expect((core.audio as AppAudio).track?.id).toBe('5411');
    expect(app.posts).toEqual([]);
    void core.play();
    expect(app.posts[0]).toMatchObject({ type: 'audio.load', start: 120 });
  });

  it('repeats play and playing on the replaced element, for page scripts that watch the document', async () => {
    const app = fakeApp();
    vi.stubGlobal('window', app.w);
    const seen: string[] = [];
    const fakeEl = Object.assign(new EventTarget(), {
      isConnected: true,
      src: '',
      currentSrc: '',
      currentTime: 0,
      duration: NaN,
      paused: true,
      ended: false,
      readyState: 0,
      playbackRate: 1,
      defaultPlaybackRate: 1,
      preload: 'none',
      getAttribute: () => null,
      play: async () => {},
      pause: () => {},
    });
    for (const t of ['play', 'playing']) fakeEl.addEventListener(t, () => seen.push(t));
    const core = new PlayerCore(fakeEl, {
      store: new PositionStore('tlt:', memory()),
      mediaSession: false,
      app: false,
    });
    core.load(track);
    adopt(core);
    await core.play();
    app.push(player((core.audio as AppAudio).session, 'playing', 1));
    expect(seen).toEqual(['play', 'playing']);
  });

  it('the core loads it when TLTFamily arrives late', async () => {
    const w = new EventTarget() as unknown as Window;
    vi.stubGlobal('window', w);
    const fakeEl = Object.assign(new EventTarget(), {
      src: '',
      currentSrc: '',
      currentTime: 0,
      duration: NaN,
      paused: true,
      ended: false,
      readyState: 0,
      playbackRate: 1,
      defaultPlaybackRate: 1,
      preload: 'none',
      getAttribute: () => null,
      play: async () => {},
      pause: () => {},
    });
    const core = new PlayerCore(fakeEl, {
      store: new PositionStore('tlt:', memory()),
      mediaSession: false,
    });
    const app = fakeApp();
    (w as unknown as { TLTFamily: unknown }).TLTFamily = app.g;
    w.dispatchEvent(new CustomEvent('tltfamily', { detail: { type: 'attached' } }));
    await vi.waitFor(() => expect(core.audio).toBeInstanceOf(AppAudio));
  });

  it('does nothing outside the app', () => {
    vi.stubGlobal('window', new EventTarget());
    const audio = { paused: true } as unknown as HTMLAudioElement;
    const core = { useMedia: vi.fn(), audio } as unknown as PlayerCore;
    adopt(core);
    expect(core.useMedia).not.toHaveBeenCalled();
  });
});
