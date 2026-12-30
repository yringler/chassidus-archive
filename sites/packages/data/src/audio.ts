/**
 * The audio policy (docs/data-layer.md#audio-policy, config/audio-policy.json):
 * which hosts each source serves audio from, and per-row resolution of `play`,
 * `alts` and `link`. A source not in `play` mode never has a URL of its files written.
 */
import type { AudioMode, AudioPolicy, AudioSource, PlaySource, RecordingId } from './types';

/** Hosts each source serves audio files from (the R2 host comes from `config/site.json`). */
export function audioHosts(r2Host: string): Record<AudioSource, string[]> {
  return {
    // the linked sources' own hosts, the owner's too (../linked/README.md): Emunas and shaarhayichudresources.com
    r2: [r2Host, 'media.emunas.com', 'media.shaarhayichudresources.com'],
    hm: ['media.heichalapp.com'],
    otzer: ['us-east-1.linodeobjects.com', 'otzerhachassidus.com'],
    // zichronos.app's audio (pipeline d1-11): the Spotify feed's anchor.fm URLs (they redirect to cloudfront),
    // the site's own archive files, and one megaphone file.
    zichronos: ['anchor.fm', 'audio.zichronos.app', 'traffic.megaphone.fm'],
  };
}

/**
 * Text that must not appear in any output file while a source is not in `play` mode.
 * otzerhachassidus.com is also otzer's link and PDF host, so only its audio uploads count.
 */
export const AUDIO_MARKERS: Record<Exclude<AudioSource, 'r2'>, RegExp> = {
  hm: /media\.heichalapp\.com/,
  otzer: /linodeobjects\.com|otzerhachassidus\.com\/wp-content\/uploads\/[^"]*\.(?:mp3|wav|m4a|ogg)/i,
  zichronos: /anchor\.fm\/s\/|audio\.zichronos\.app|traffic\.megaphone\.fm/,
};

/** The row's own audio file, before policy. */
export interface OwnFile {
  src: AudioSource;
  url: string;
  mime: string;
  kbps: number | null;
}

export function modes(policy: AudioPolicy): Record<AudioSource, AudioMode> {
  return { r2: policy.sources.r2.mode, hm: policy.sources.hm.mode, otzer: policy.sources.otzer.mode, zichronos: policy.sources.zichronos.mode };
}

/** Apply the policy's prefix rewrites. */
export function rewrite(policy: AudioPolicy, url: string): string {
  for (const r of policy.rewrite ?? []) if (url.startsWith(r.from)) return r.to + url.slice(r.from.length);
  return url;
}

/** True for an `https:` URL on one of the given hosts. */
export function onHosts(url: string, hosts: readonly string[]): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && hosts.includes(u.hostname);
  } catch {
    return false;
  }
}

/**
 * `play` and `alts` of a row: the playable files of the row and of its tier-A cluster
 * siblings (row first, then ordinal order), sorted by the policy's `prefer` (stable),
 * one per URL.
 */
export function resolvePlay(
  policy: AudioPolicy,
  members: { id: RecordingId; file: OwnFile | null }[],
  allowed: Record<AudioSource, string[]>,
): { play: PlaySource | null; alts: PlaySource[] } {
  const cands: PlaySource[] = [];
  for (const m of members) {
    const f = m.file;
    if (!f || policy.sources[f.src].mode !== 'play') continue;
    const url = rewrite(policy, f.url);
    const hosts = [...allowed[f.src], ...(policy.rewrite ?? []).map((r) => hostOf(r.to))];
    if (!onHosts(url, hosts)) continue;
    cands.push({ src: f.src, url, mime: f.mime, kbps: f.kbps, id: m.id });
  }
  const rank = (s: AudioSource): number => {
    const i = policy.prefer.indexOf(s);
    return i < 0 ? policy.prefer.length : i;
  };
  cands.sort((a, b) => rank(a.src) - rank(b.src));
  const seen = new Set<string>();
  const out = cands.filter((c) => !seen.has(c.url) && (seen.add(c.url), true));
  const [play, ...alts] = out;
  return { play: play ?? null, alts };
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}
