// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FromShell, ToShell } from '../../src/family/contract';
import { TltDownload, defineTltDownload, downloadsAllowed, resetDownloadState } from '../../src/player/download';
import type { Track } from '../../src/player/core';

const track: Track = { id: '5411', title: 'Tanya 1', sources: [{ url: 'https://chassidus.torahlearningtools.com/a/1.mp3' }] };
let posts: ToShell[] = [];

function inApp(settings: Record<string, unknown> = { downloads: true, backgroundAudio: true }): void {
  (window as unknown as { TLTFamily: unknown }).TLTFamily = {
    contract: 1,
    shell: { platform: 'ios', version: '1.1.0' },
    tool: 'shiurim',
    settings,
    time: null,
    audio: { version: 1 },
    post: (m: ToShell) => void posts.push(m),
  };
}

const push = (d: FromShell) => window.dispatchEvent(new CustomEvent('tltfamily', { detail: d }));

function mount(): { el: TltDownload; button: () => HTMLButtonElement | null } {
  defineTltDownload();
  const el = document.createElement('tlt-download') as TltDownload;
  document.body.append(el);
  el.track = track;
  return { el, button: () => el.shadowRoot?.querySelector('button') ?? null };
}

beforeEach(() => {
  posts = [];
  resetDownloadState();
});

afterEach(() => {
  delete (window as unknown as { TLTFamily?: unknown }).TLTFamily;
  document.body.replaceChildren();
});

describe('<tlt-download>', () => {
  it('stays hidden and silent outside the app', () => {
    const { el, button } = mount();
    expect(el.hidden).toBe(true);
    expect(button()).toBeNull();
    expect(downloadsAllowed()).toBe(false);
  });

  it('stays hidden when the parent turned downloads off', () => {
    inApp({ downloads: false, backgroundAudio: true });
    const { el } = mount();
    expect(el.hidden).toBe(true);
  });

  it('asks the app for the state, downloads on a click, and follows the pushed state', () => {
    inApp();
    const { el, button } = mount();
    expect(el.hidden).toBe(false);
    expect(posts).toEqual([{ type: 'audio.query' }]);
    expect(button()!.textContent).toContain('Download');

    button()!.click();
    expect(posts[1]).toMatchObject({ type: 'audio.download', track: { id: '5411', title: 'Tanya 1' } });
    expect(button()!.dataset['s']).toBe('queued');

    push({ type: 'audio.downloads', items: [{ id: '5411', status: 'downloading', progress: 0.4 }] });
    expect(button()!.textContent).toContain('40%');

    push({ type: 'audio.downloads', items: [{ id: '5411', status: 'done', progress: 1 }] });
    expect(button()!.textContent).toContain('Downloaded');

    // Removing asks once more.
    button()!.click();
    expect(button()!.textContent).toContain('Remove?');
    expect(posts).toHaveLength(2);
    button()!.click();
    expect(posts[2]).toEqual({ type: 'audio.remove', id: '5411' });
  });

  it('a button that is moved while asking "Remove?" asks again', () => {
    inApp();
    const { el, button } = mount();
    push({ type: 'audio.downloads', items: [{ id: '5411', status: 'done', progress: 1 }] });
    button()!.click();
    expect(button()!.textContent).toContain('Remove?');
    el.remove();
    document.body.append(el);
    expect(button()!.textContent).toContain('Downloaded');
    button()!.click();
    expect(posts.some((p) => p.type === 'audio.remove')).toBe(false);
  });

  it('shows up when the app injects TLTFamily late', () => {
    const { el } = mount();
    expect(el.hidden).toBe(true);
    inApp();
    push({ type: 'attached' } as FromShell);
    expect(el.hidden).toBe(false);
  });

  it('a failed download offers to try again', () => {
    inApp();
    const { button } = mount();
    push({ type: 'audio.downloads', items: [{ id: '5411', status: 'failed', progress: null }] });
    expect(button()!.textContent).toContain('Try again');
  });

  it('is hidden for a track with no sources', () => {
    inApp();
    const { el } = mount();
    el.track = { id: 'x', sources: [] };
    expect(el.hidden).toBe(true);
  });
});
