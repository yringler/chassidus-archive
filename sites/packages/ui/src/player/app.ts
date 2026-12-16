/**
 * Loaded by the player core only inside the Torah Learning Tools family app, on a tool with native audio
 * (`TLTFamily.audio`): plays through the app (`app-audio.ts`) and adds the download button (`download.ts`).
 * A separate chunk, so the archive's `player.js` stays small for everyone else.
 */
import { AppAudio, nativeAudioHost } from './app-audio';
import type { PlayerCore } from './core';
import { TltDownload, defineTltDownload } from './download';

export function adopt(core: PlayerCore, downloadBefore?: Element | null): void {
  const g = nativeAudioHost();
  if (!g) return;
  // Move the loaded track (if any) over, where it was and playing if it was.
  const old = core.audio;
  const track = core.track;
  const start = core.time;
  const autoplay = !old.paused;
  old.pause();
  const media = new AppAudio(g, window);
  // Page scripts watch the document for an <audio>'s `play` and `playing` (the archive's boot.js loads nav.js on the
  // first `playing`; nav.js pauses the other players on `play`): repeat them on the element the app replaced.
  if (old instanceof EventTarget && 'isConnected' in old) {
    const el = old as unknown as HTMLElement;
    for (const type of ['play', 'playing']) {
      media.addEventListener(type, () => {
        if (el.isConnected) el.dispatchEvent(new Event(type));
      });
    }
  }
  core.useMedia(media);
  if (track) core.load(track, { start, autoplay });
  if (!downloadBefore) return;
  defineTltDownload();
  const dl = document.createElement('tlt-download');
  dl.className = 'tlt-p-dl';
  downloadBefore.before(dl);
  if (dl instanceof TltDownload) dl.core = core;
}
