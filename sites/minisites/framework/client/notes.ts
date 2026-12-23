/**
 * The collections' side of `<tlt-notes>` (@tlt/ui/notes-element, docs/ai-notes-ux.md): what it asks of the player and the
 * page, the open panel in the address, and the way to the printed text.
 *
 * The address: `?class=<id>` is a panel opened by hand, so that it can be shared. Opening one is a step that Back undoes;
 * going on to the next class, and closing, change the address in place. What the setting opened by itself is not in it.
 */
import type { LangPolicy } from '@tlt/ui/lang';
import type { RecordingNotes } from '@tlt/data/types';
import type { OpenedBy, TltNotes } from '@tlt/ui/notes-element';
import type { FollowIndex } from '../shared/follow';
import { uiLang } from './i18n';
import type { MsPlayer } from './player';

export interface NotesPage {
  policy: Pick<LangPolicy, 'cookie'>;
  /** Plays a row of this page from a second. */
  play(li: Element, s: number): void;
  /** Goes to a page of this collection without a page load; false for any other address. */
  go(u: URL): boolean;
}

/** What `leave` tells the next page: this class was playing. */
const GO_ON = 'tlt:ms-go-on';

/** Whether the visitor came here with this class playing. Asked once. */
export function wasPlaying(id: string): boolean {
  try {
    const was = sessionStorage.getItem(GO_ON);
    sessionStorage.removeItem(GO_ON);
    return was === id;
  } catch {
    return false;
  }
}

const html = document.documentElement;
const onTextPage = (): boolean => document.querySelector('[data-ms-follow]') !== null;
const classInAddress = (): string | null => new URL(location.href).searchParams.get('class');

export interface NotesControl {
  /** Opens or closes the panel to match the address. `quiet`: because the page changed, not because the visitor closed it. */
  sync(quiet: boolean): void;
  /** The class's place in the text now, when it is the one in the player. */
  text(id: string): string | null;
  goText(href: string): void;
}

export function initNotes(player: MsPlayer, page: NotesPage): NotesControl {
  const el: TltNotes = player.notes;
  let by: OpenedBy = 'row';
  let index: FollowIndex | null = null;
  let asked = false;

  const row = (id: string): HTMLElement | null => document.getElementById(`r${id}`);
  const lite = (id: string) => player.queue.find((r) => r.id === id);
  const archive = html.dataset['archive'] ?? '/';

  /** The index is 100 KB for every class of Tanya: only a class that is in it is worth it. */
  function askIndex(): void {
    const url = html.dataset['follow'];
    if (asked || !url || !player.row?.f) return;
    asked = true;
    void fetch(url).then((r) => (r.ok ? (r.json() as Promise<FollowIndex>) : null)).catch(() => null).then((x) => {
      index = x;
      asked = x !== null;
      el.update();
    });
  }

  /** The page of the chapter he is in now; before his first place, of the one he comes to first. */
  function text(id: string): string | null {
    const r = player.row;
    if (!r?.f || r.id !== id) return null;
    const at = index?.at[id];
    // On a text page this class reads from, the page itself says where he is.
    if (onTextPage() && (!at || at.some(([, p]) => index?.pages[p] === location.pathname))) return null;
    const now = at?.filter(([s]) => s <= player.core.time).pop() ?? at?.[0];
    return `${(now && index?.pages[now[1]]) ?? r.f}?with=${encodeURIComponent(id)}`;
  }

  function goText(href: string): void {
    const u = new URL(href, location.href);
    if (page.go(u)) return;
    // Another collection is another page: the class goes on there from the same second.
    u.searchParams.set('t', String(Math.floor(player.core.time)));
    try {
      if (player.on) sessionStorage.setItem(GO_ON, player.currentId ?? '');
    } catch {
      /* it waits there, paused */
    }
    location.href = u.href;
  }

  el.host = {
    policy: page.policy,
    lang: uiLang,
    current: () => (player.hidden ? null : player.currentId),
    time: () => player.core.time,
    has: (id) => lite(id)?.n ?? (row(id)?.dataset['n'] === undefined ? null : Number(row(id)?.dataset['n'])),
    load: async (id) => {
      const base = html.dataset['notes'];
      const r = base ? await fetch(`${base}${encodeURIComponent(id)}.json`) : null;
      return r?.ok ? ((await r.json()) as RecordingNotes) : null;
    },
    title: (id) => lite(id)?.t ?? row(id)?.querySelector('.ms-row-t')?.textContent ?? '',
    play: (id, s) => {
      const li = row(id);
      const i = player.queue.findIndex((r) => r.id === id);
      if (player.currentId === id) {
        player.hidden = false;
        player.core.seek(s);
        void player.core.play();
      } else if (li?.matches('.ms-row:not(.ms-row-linkonly)')) page.play(li, s);
      else if (i >= 0) player.playQueue(player.queue, i, { start: s });
      else return false;
      return true;
    },
    page: (id, s) => `${archive}r/${encodeURIComponent(id)}${s === undefined ? '' : `?t=${Math.floor(s)}`}`,
    text,
    goText: (href, e) => {
      e.preventDefault();
      goText(href);
    },
    about: `${archive}about#ai-notes`,
    report: html.dataset['report'] ?? null,
    bottom: () => (player.hidden ? 0 : player.offsetHeight),
    shown: (id, how) => {
      by = how;
      top();
      const was = classInAddress();
      if (id === was || (how === 'auto' && !was)) return;
      const u = new URL(location.href);
      if (id) u.searchParams.set('class', id);
      else u.searchParams.delete('class');
      if (id && !was) history.pushState({ ms: 1 }, '', u);
      else history.replaceState(history.state, '', u);
    },
  };

  /** The panel begins under the site's header, for as much of it as is on the screen. */
  function top(): void {
    if (el.shown) html.style.setProperty('--tlt-notes-top', `${Math.max(0, document.querySelector('.ms-header')?.getBoundingClientRect().bottom ?? 0)}px`);
  }
  addEventListener('scroll', top, { passive: true });
  new ResizeObserver(() => {
    html.style.setProperty('--ms-dock', `${player.offsetHeight}px`);
    top();
    el.update();
  }).observe(player);
  player.addEventListener('ms-track', askIndex);

  return {
    text,
    goText,
    sync(quiet) {
      const id = classInAddress();
      if (id) el.open(id, 'link');
      else if (el.shown && (by !== 'auto' || onTextPage())) el.close(quiet);
    },
  };
}
