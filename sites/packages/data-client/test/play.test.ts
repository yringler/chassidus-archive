import { describe, expect, it } from 'vitest';
import { audioAt, nextSource, playback } from '../src/play';
import { fx, row } from './fixture';

describe('playback', () => {
  it('plays `play` first and falls back to `alts` (owner decision 6: play everywhere)', () => {
    const p = playback(row('5036'));
    expect(p.sources.map((s) => [s.src, s.id])).toEqual([['r2', 'g-4x84no'], ['hm', '5036']]);
    expect(p.link?.url).toBe('https://chassidus-content.com/yi/player/5036');
    expect(nextSource(p, null)).toBe(p.sources[0]);
    expect(nextSource(p, p.sources[0]!.url)).toBe(p.sources[1]);
    expect(nextSource(p, p.sources[1]!.url)).toBeNull();
    expect(nextSource(p, 'https://elsewhere/')).toBeNull();

    const otzerCopy = playback(row('1002190'));
    expect(otzerCopy.sources.map((s) => s.src)).toEqual(['hm', 'otzer']);
    expect(otzerCopy.link?.src).toBe('otzer');
  });

  it('gives a dead HM file no player and keeps its source link', () => {
    const p = playback(row('2155'));
    expect(p.sources).toEqual([]);
    expect(p.link?.url).toBe('https://chassidus-content.com/yi/player/2155');
    expect(nextSource(p, null)).toBeNull();
  });

  it('every playable fixture row has a source and a link; download only for R2', () => {
    for (const r of fx.rows) {
      const p = playback(r);
      expect(p.sources.length > 0).toBe(fx.index.pl[r.o] === 1);
      expect(p.link).not.toBeNull();
      expect(p.download).toBe(p.sources[0]?.src === 'r2');
      expect(new Set(p.sources.map((s) => s.url)).size).toBe(p.sources.length);
    }
  });

  it('drops sources whose mode is not play, and unsafe URLs', () => {
    const r = row('5036');
    expect(playback(r, { r2: 'link', hm: 'play', otzer: 'play' }).sources.map((s) => s.src)).toEqual(['hm']);
    const p = playback(r, { r2: 'link', hm: 'link', otzer: 'link' });
    expect(p.sources).toEqual([]);
    expect(p.download).toBe(false);
    const bad = { ...r, play: { ...r.play!, url: 'javascript:alert(1)' }, link: { src: 'hm' as const, url: 'http://x/' } };
    expect(playback(bad).sources.map((s) => s.src)).toEqual(['hm']);
    expect(playback(bad).link).toBeNull();
  });

  it('audio.json gives the same play URL and link as the detail rows', () => {
    for (const r of fx.rows) {
      expect(audioAt(fx.audio, r.o)).toEqual({ play: r.play?.url ?? null, link: r.link?.url ?? null });
    }
  });
});
