/**
 * In-page playback resolution (docs/data-layer.md#audio-policy, owner decision 6: `play`
 * everywhere, `alts` as the fallback). The client never builds an audio URL: it only orders
 * the `play` and `alts` the pipeline resolved under the audio policy.
 */
import type { AudioIndex, AudioMode, AudioSource, PlaySource, RecordingDetail, SourceLink } from '@tlt/data/types';

export interface Playback {
  /** What to try, in order: `play`, then `alts`. Empty means no player: show `link`. */
  sources: PlaySource[];
  /** The source site's page; shown on every recording, and instead of a player when `sources` is empty. */
  link: SourceLink | null;
  /** Offer a download of `sources[0]` (every source since owner decision 15; the committed fixture predates it: R2 only). */
  download: boolean;
}

const httpsUrl = (u: string | null | undefined): u is string => typeof u === 'string' && u.startsWith('https://');

/**
 * The sources to try for a detail row. A row whose `play` is null gets no player even if it
 * has `alts` (the pipeline already skipped every file it could not use). With `modes`
 * (`manifest.audio`), sources of a source not in `play` mode are dropped too; non-https URLs
 * and repeats always are.
 */
export function playback(
  row: Pick<RecordingDetail, 'play' | 'alts' | 'link' | 'download'>,
  modes?: Partial<Record<AudioSource, AudioMode>>,
): Playback {
  const seen = new Set<string>();
  const sources = (row.play ? [row.play, ...row.alts] : []).filter(
    (s) => httpsUrl(s.url) && (!modes || modes[s.src] === 'play') && !seen.has(s.url) && !!seen.add(s.url),
  );
  return {
    sources,
    link: row.link && httpsUrl(row.link.url) ? row.link : null,
    download: row.download && sources[0] === row.play,
  };
}

/** The source to try after `failedUrl` fails (the first one when null), or null when none is left. */
export function nextSource(p: Playback, failedUrl: string | null): PlaySource | null {
  const i = failedUrl === null ? -1 : p.sources.findIndex((s) => s.url === failedUrl);
  if (failedUrl !== null && i < 0) return null;
  return p.sources[i + 1] ?? null;
}

/** From `recordings/audio.json`: one row's play URL and source link, when the detail row is not loaded. */
export function audioAt(a: AudioIndex, o: number): { play: string | null; link: string | null } {
  const join = (bases: string[], b: number | null | undefined, u: string | null | undefined) => {
    const base = b == null || u == null ? undefined : bases[b];
    const url = base === undefined ? null : base + u;
    return httpsUrl(url) ? url : null;
  };
  return { play: join(a.play_bases, a.pb[o], a.pu[o]), link: join(a.link_bases, a.lb[o], a.lu[o]) };
}
