/**
 * The text page's behaviour (`site:text`): marks where the playing class is, follows it down the page, and starts a class
 * from a paragraph. Its own chunk, loaded on a page that has `[data-ms-follow]`.
 *
 * It first loads the text with the classes' places in it, from the texts' Worker (`data-ms-text`, a `TextChapter`), and the classes
 * themselves from the site (`data-ms-follow`, a `FollowShard`).
 *
 * What is marked depends only on the class's current second, so seeking, going back and recaps need nothing special:
 *   reading now             the paragraph's bar, and a tint on the words
 *   within 3 minutes after  the bar, and a line under the words last read
 *   longer                  the bar alone, and how long ago
 *   before the first place, or in another chapter: nothing in the text; the status line says it
 * It never says that he is "explaining": all that is known is that he is not reading.
 *
 * The status line stands on the player, in one strip with the AI notes' line (`slot="state"` of <ms-player>).
 * `?with=<id>` chooses a class. With `&t=<second>` (the link from another host) it is also ready in the player, paused there.
 */
import type { FollowRead, TextChapter } from '@tlt/data/types';
import { FOLLOW, joinPlaces, lineName, marginOf, placeAt, printed, queueOf, startIn, whereIn, type FollowClass, type FollowKey, type FollowShard, type Place } from '../shared/follow';
import { clock } from '../shared/format';
import { timeFromUrl } from '@tlt/ui/player';
import { uiLang } from './i18n';
import { wasPlaying } from './notes';
import type { MsPlayer } from './player';
import { teacher } from './prefs';
import { liteOf, ns } from './store';

const POINTS = /[\u0591-\u05bd\u05bf-\u05c7]/g;

const L = (k: FollowKey, fill?: string): string => {
  const s = FOLLOW[k][uiLang() === 'he' ? 1 : 0];
  return fill === undefined ? s : s.replace('{}', fill);
};
const pick = (x: readonly [string | null, string | null], heFirst: boolean): string => (uiLang() === 'he') === heFirst ? (x[0] ?? x[1] ?? '') : (x[1] ?? x[0] ?? '');
const pref = {
  get: (k: string): string | null => { try { return localStorage.getItem(ns + k); } catch { return null; } },
  set: (k: string, v: string): void => { try { localStorage.setItem(ns + k, v); } catch { /* best effort */ } },
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const button = (text: string, on: () => void, cls = 'ms-btn'): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', on);
  return b;
};

const ltr = (s: string): string => `\u2066${s}\u2069`;
const who = (c: FollowClass): string => (c.r.s ? pick(c.r.s, true) : L('noTeacher'));

/** Runs the page until its `<main>` is swapped out. */
export async function initFollow(box: HTMLElement, player: MsPlayer): Promise<void> {
  const off = new AbortController();
  const on = { signal: off.signal };
  const $ = <T extends HTMLElement>(s: string): T => box.querySelector<T>(s) as T;
  const paras = new Map<number, { e: HTMLElement; p: HTMLElement; text: string; line: TextChapter['lines'][number] }>();
  const state = el('span');
  const back = button('', () => {
    following = true;
    scroll(true);
    tick();
  }, 'ms-tool');
  const status = el('div');
  status.slot = 'state';
  status.append(state, back);
  player.append(status);
  const sheet = $<HTMLDialogElement>('[data-f-sheet]');
  let points = pref.get('points') !== '0';
  let size = Number(pref.get('textsize') ?? 1) || 0;
  let data: { classes: FollowClass[]; chapters: FollowShard['chapters'] } = { classes: [], chapters: [] };
  let loaded = false;
  let sel: FollowClass | undefined;
  let following = true;
  let shown = '';
  /** The class waits in the player and has not been started here. */
  let held = false;
  let marked = 0;
  let panel: HTMLElement | null = null;
  let auto = 0;
  let lock: WakeLockSentinel | null = null;

  /** What paragraph `p` is called: by its number, or by its verse. */
  const nameOf = (p: number): string => {
    const x = paras.get(p);
    return x ? lineName(x.line, uiLang() === 'he' ? 1 : 0) : '';
  };

  const show = (s: string): string => (points ? s : s.replace(POINTS, ''));

  // --- the mark -------------------------------------------------------------------

  function paint(p: number, read?: FollowRead, how = ''): void {
    const x = paras.get(p);
    if (!x) return;
    if (!read || how === 'old') {
      x.p.textContent = show(x.text);
      return;
    }
    const m = el('mark', how === 'reading' ? 'is-now' : 'is-last', show(x.text.slice(read[2], read[3])));
    x.p.replaceChildren(show(x.text.slice(0, read[2])), m, show(x.text.slice(read[3])));
  }

  function clear(): void {
    if (!marked) return;
    const x = paras.get(marked);
    x?.e.classList.remove('is-here');
    x?.e.removeAttribute('aria-current');
    paint(marked);
    marked = 0;
  }

  /** Brings the place to a third of the way down, when it has left the middle of what can be seen. */
  function scroll(force = false): void {
    const x = paras.get(marked);
    if (!x) return;
    const r = (x.p.querySelector('mark') ?? x.e).getBoundingClientRect();
    const bottom = player.hidden ? innerHeight : player.getBoundingClientRect().top;
    if (!force && r.top > bottom * 0.12 && Math.min(r.bottom, r.top + 80) < bottom * 0.75) return;
    auto = Date.now() + 900;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || Math.abs(r.top) > 2 * innerHeight;
    scrollTo({ top: scrollY + r.top - bottom / 3, behavior: calm ? 'auto' : 'smooth' });
  }

  function tick(): void {
    if (!box.isConnected) {
      stop();
      return;
    }
    if (!loaded) return;
    const cur = player.currentId;
    const c = data.classes.find((x) => x.r.id === cur);
    let line = '';
    let link: string | null = null;
    let again: number | null = null;
    let key = '';
    let place: Place | null = null;
    if (c && c === sel) {
      place = placeAt(c, player.core.time);
      if (place.k === 'here') {
        const old = place.how === 'old' ? ` · ${L('ago', String(Math.floor(place.ago / 60)))}` : '';
        line = `${L(place.how === 'reading' ? 'reading' : 'lastRead')} · ${nameOf(place.p)}${old}`;
        key = `${place.p}|${place.read[0]}|${place.how}`;
      } else if (place.k === 'away') {
        const ch = data.chapters[place.chapter];
        line = L('nowIn', ch ? pick(ch.l, false) : '');
        link = ch?.h ?? null;
        again = place.back;
        key = `away${place.chapter}|${place.back}`;
      } else {
        line = L('notYet', `\u2066${clock(place.first)}\u2069`);
        key = 'before';
      }
    } else if (cur && !player.hidden) line = L('other');
    const full = `${line}|${link}|${again}`;
    if (state.dataset['now'] !== full) {
      state.dataset['now'] = full;
      state.textContent = line;
      if (c && again !== null) {
        const s = again;
        state.append(' · ', button(L('backAt', ltr(clock(s))), () => play(c, s), 'tn-back'));
        if (link) state.append(' ·');
      }
      if (link) {
        const a = el('a', '', L('open'));
        a.href = `${link}?with=${encodeURIComponent(cur ?? '')}`;
        state.append(' ', a);
      }
    }
    status.hidden = !line;
    // The panel under a paragraph sticks 3.5rem above this (theme.css, from when the status line stood on top of the player).
    box.style.setProperty('--tn-player', player.hidden ? '-3rem' : `calc(${player.offsetHeight}px - 3rem)`);
    if (key !== shown) {
      shown = key;
      const p = place?.k === 'here' ? place.p : 0;
      if (p !== marked) clear();
      if (place?.k === 'here') {
        marked = p;
        paras.get(p)?.e.classList.add('is-here');
        paras.get(p)?.e.setAttribute('aria-current', 'location');
        paint(p, place.read, place.how);
        if (following && place.how === 'reading') scroll();
      }
    }
    const lost = !following && marked > 0;
    if (back.hidden === lost) back.hidden = !lost;
    void awake(!!c && c === sel && following && player.core.state === 'playing');
  }

  /** The screen stays on while a class plays and the page follows it. */
  async function awake(want: boolean): Promise<void> {
    if (want === !!lock || document.hidden || !('wakeLock' in navigator)) return;
    if (!want) {
      void lock?.release();
      lock = null;
      return;
    }
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => (lock = null));
    } catch {
      /* the browser said no (battery saver) */
    }
  }

  // --- choosing and playing ---------------------------------------------------------

  const queue = (c: FollowClass): FollowClass[] => queueOf(data.classes, c);

  /** Plays a class picked with no paragraph: from where it comes to this chapter, or on when it is playing here. */
  function pickClass(c: FollowClass): void {
    const here = player.currentId === c.r.id && placeAt(c, player.core.time).k === 'here';
    play(c, here ? undefined : (startIn(whereIn(c)) ?? undefined));
  }

  function play(c: FollowClass, at?: number): void {
    choose(c);
    following = true;
    shown = '';
    if (player.currentId === c.r.id) {
      if (at !== undefined) player.core.seek(at);
      void player.core.play();
    } else {
      const q = queue(c);
      player.playQueue(q.map((x) => liteOf(x.r)), q.indexOf(c), at === undefined ? {} : { start: at });
    }
    tick();
    scroll(true);
  }

  function choose(c: FollowClass | undefined): void {
    if (c === sel) return;
    sel = c;
    clear();
    shown = '';
    const u = new URL(location.href);
    if (c) u.searchParams.set('with', c.r.id);
    else u.searchParams.delete('with');
    u.searchParams.delete('t');
    history.replaceState(history.state, '', u);
    label();
  }

  const range = (c: FollowClass): string => {
    const verses = paras.get(1)?.line.verse !== undefined;
    const ps = c.v.map((v) => (verses ? (paras.get(v[2])?.line.verse ?? 1) : v[2]));
    const [a, b] = [Math.min(...ps), Math.max(...ps)];
    return a === b ? `${L(verses ? 'verse' : 'paragraph')} ${a}` : `${L(verses ? 'verses' : 'paragraphs')} \u2066${a}–${b}\u2069`;
  };

  /** Where in the class this chapter is, for its row in the list (a string) or for the line over the text (with the link). Null when it is all here. */
  function where(c: FollowClass, line: boolean): (string | HTMLElement)[] | null {
    const w = whereIn(c);
    if (w.k === 'all') return null;
    const [before = '', after = ''] = L(line ? `${w.k}Line` : w.k, ltr(clock(w.at))).split('{c}');
    const ch = data.chapters[w.chapter];
    const name = ch ? pick(ch.l, false) : '';
    if (!line || !ch?.h) return [before, name, after];
    const a = el('a', '', name);
    a.href = `${ch.h}?with=${encodeURIComponent(c.r.id)}`;
    return [before, a, after];
  }

  /** The words that depend on the class and the interface language. */
  function label(): void {
    if (!loaded) return;
    back.textContent = L('back');
    const line = $('[data-f-class]');
    line.replaceChildren();
    const n = el('span', 'ms-n', String(data.classes.length));
    $('[data-f-choose]').replaceChildren(sel ? L('change') : L('choose'), ' ', n);
    if (sel) {
      const c = sel;
      const name = el('strong', '', who(c));
      name.dir = 'auto';
      const title = el('bdi', '', c.r.t);
      line.append(name, ' · ', title, ' · ', el('span', '', range(c)), ' ');
      if (held) line.append(button(L('playFrom', `\u2066${clock(player.core.time)}\u2069`), () => play(c)));
      else if (player.currentId !== c.r.id) line.append(button(`${L('playFrom', `\u2066${clock(c.v[0]?.[0])}\u2069`)}`, () => play(c, c.v[0]?.[0])));
    }
    const about = $('[data-f-where]');
    const said = sel ? where(sel, true) : null;
    about.hidden = !said;
    about.replaceChildren(...(said ?? []));
    if (said && sel && startIn(whereIn(sel)) !== null) {
      const c = sel;
      about.append(' ', button(L('start'), () => play(c, 0), 'tn-back'));
    }
    const read = new Map<number, number>();
    for (const v of sel?.v ?? []) read.set(v[2], (read.get(v[2]) ?? 0) + 1);
    for (const [p, x] of paras) {
      const n = read.get(p) ?? 0;
      x.e.classList.toggle('is-read', n > 0);
      x.e.classList.toggle('is-unread', !!sel && !n);
      x.e.querySelector('.tn-pn')?.setAttribute('aria-label', `${nameOf(p)}${sel ? `, ${L(n ? 'read' : 'notRead')}` : ''}`);
    }
    // A verse's number stands for its comments too: the links are to verses only.
    const links = [...box.querySelectorAll<HTMLAnchorElement>('.tn-nums a')].map((a) => ({ a, p: Number(a.hash.slice(2)) }));
    const reads = [...read.keys()];
    links.forEach(({ a, p }, i) => a.classList.toggle('is-read', reads.some((r) => r >= p && r < (links[i + 1]?.p ?? Infinity))));
  }

  // --- the panel under a paragraph ----------------------------------------------------

  function closePanel(): void {
    panel?.previousElementSibling?.querySelector('.tn-pn')?.setAttribute('aria-expanded', 'false');
    panel?.remove();
    panel = null;
  }

  function openPanel(p: number): void {
    const x = paras.get(p) as { e: HTMLElement };
    const same = panel?.previousElementSibling === x.e;
    closePanel();
    if (same) return;
    panel = el('div', 'tn-panel');
    panel.dir = uiLang() === 'he' ? 'rtl' : 'ltr';
    panel.lang = uiLang();
    if (sel) {
      const c = sel;
      const mine = c.v.filter((v) => v[2] === p);
      if (mine.length) for (const v of mine) panel.append(button(L('playFrom', `\u2066${clock(v[0])}\u2069`), () => play(c, v[0])));
      else panel.append(el('span', '', L('notRead')));
    }
    const n = data.classes.filter((c) => c.v.some((v) => v[2] === p)).length;
    if (n) panel.append(button(`${L(paras.get(p)?.line.verse === undefined ? 'others' : 'othersVerse')} (${n})`, () => openSheet(p)));
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      closePanel();
      x.e.querySelector<HTMLElement>('.tn-pn')?.focus();
    });
    x.e.after(panel);
    x.e.querySelector('.tn-pn')?.setAttribute('aria-expanded', 'true');
    panel.querySelector('button')?.focus({ preventScroll: true });
  }

  // --- the list of classes ---------------------------------------------------------------

  function openSheet(p?: number, lang = ''): void {
    const all = data.classes.filter((c) => p === undefined || c.v.some((v) => v[2] === p));
    const by = new Map<number | null, FollowClass[]>();
    for (const c of all) if (!lang || c.r.l === lang) by.set(c.r.sp, [...(by.get(c.r.sp) ?? []), c]);
    const mine = Number(teacher.get());
    const cover = (l: FollowClass[]): number => new Set(l.filter((c) => c.w === 'main').flatMap((c) => c.v.map((v) => v[2]))).size;
    const groups = [...by].sort(([a, x], [b, y]) => Number(b === mine) - Number(a === mine) || cover(y) - cover(x) || y.length - x.length);
    const head = el('div', 'tn-sheet-h');
    head.append(el('h2', '', p === undefined ? L('choose') : `${L(paras.get(p)?.line.verse === undefined ? 'others' : 'othersVerse')} · ${nameOf(p)}`), button(L('close'), () => sheet.close()));
    const langs = [...new Set(all.map((c) => c.r.l))].filter((l) => l !== null);
    if (langs.length > 1) {
      const name = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'אידיש'], en: ['English', 'אנגלית'] } as const;
      const chips = el('div', 'tn-chips');
      for (const l of ['', ...langs] as const) {
        const b = button(l ? pick(name[l], false) : L('allLangs'), () => openSheet(p, l));
        b.setAttribute('aria-pressed', String(l === lang));
        chips.append(b);
      }
      head.append(chips);
    }
    sheet.replaceChildren(head);
    for (const [, l] of groups) {
      const d = el('details');
      const s = el('summary', '', who(l[0] as FollowClass));
      s.append(' ', el('span', 'ms-n', String(l.length)));
      d.append(s);
      const kinds = [l.filter((c) => c.w === 'main'), l.filter((c) => c.w !== 'main')] as const;
      for (const [k, list] of kinds.entries()) {
        if (!list.length) continue;
        if (k) d.append(el('h3', 'tn-else', L('elsewhere')));
        const ul = el('ul');
        for (const c of list) ul.append(item(c));
        d.append(ul);
      }
      d.open = groups.length === 1 || l.includes(sel as FollowClass);
      sheet.append(d);
    }
    if (!sheet.open) sheet.showModal();

    function item(c: FollowClass): HTMLElement {
      const first = p === undefined ? undefined : c.v.find((v) => v[2] === p)?.[0];
      const b = button('', () => {
        sheet.close();
        if (first === undefined) pickClass(c);
        else play(c, first);
      }, 'tn-pick');
      const title = el('bdi', '', c.r.t);
      const more = [c.x ? pick(c.x, false) : '', clock(c.r.d), first === undefined ? (where(c, false) ?? []).join('') : '', first === undefined ? range(c) : L('playFrom', `\u2066${clock(first)}\u2069`)].filter(Boolean);
      const meta = el('small');
      more.forEach((m, i) => meta.append(i ? ' · ' : '', el('bdi', '', m)));
      b.append(title, meta);
      if (c === sel) b.setAttribute('aria-current', 'true');
      const li = el('li');
      li.append(b);
      return li;
    }
  }

  // --- wiring ------------------------------------------------------------------------------

  function look(): void {
    box.style.setProperty('--tn-size', ['1', '1.15', '1.35'][size] ?? '1');
    $('[data-f-points]').setAttribute('aria-pressed', String(points));
    for (const p of paras.keys()) paint(p);
    shown = '';
  }
  function stop(): void {
    off.abort();
    status.remove();
    void lock?.release();
    lock = null;
  }
  const letGo = (): void => {
    if (!following || Date.now() < auto || !marked) return;
    following = false;
    tick();
  };

  $('[data-f-choose]').addEventListener('click', () => loaded && openSheet(), on);
  $('[data-f-points]').addEventListener('click', () => {
    points = !points;
    pref.set('points', points ? '1' : '0');
    look();
    tick();
  }, on);
  $('[data-f-size]').addEventListener('click', () => {
    size = (size + 1) % 3;
    pref.set('textsize', String(size));
    look();
    tick();
  }, on);
  $('[data-f-goto]').addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a');
    if (!a) return;
    e.preventDefault();
    following = false;
    document.getElementById(a.hash.slice(1))?.scrollIntoView({ block: 'center' });
    tick();
  }, on);
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) sheet.close();
  }, on);
  $('.tn-text').addEventListener('click', (e) => {
    const p = (e.target as Element).closest<HTMLElement>('.tn-p');
    if (loaded && p && !getSelection()?.toString()) openPanel(Number(p.dataset['p']));
  }, on);
  // The reader's own scrolling: a wheel, a finger, a key, or the scroll bar.
  for (const t of ['wheel', 'touchmove'] as const) addEventListener(t, (e) => {
    if (!sheet.open && !(e.target as Element).closest?.('ms-player')) {
      auto = 0;
      letGo();
    }
  }, { passive: true, ...on });
  addEventListener('scroll', letGo, { passive: true, ...on });
  player.core.addEventListener('time', tick, on);
  player.core.addEventListener('state', () => {
    if (held && player.on) {
      held = false;
      label();
    }
    tick();
  }, on);
  player.core.addEventListener('time', () => held && label(), on);
  player.addEventListener('ms-track', () => {
    // The queue went on to another class of this chapter: the page goes with it.
    const c = data.classes.find((x) => x.r.id === player.currentId);
    if (c && sel) choose(c);
    label();
    tick();
  }, on);
  document.addEventListener('ms-lang', () => {
    closePanel();
    if (sheet.open) sheet.close();
    label();
    tick();
  }, on);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    tick();
    if (following) scroll();
  }, on);

  // --- the text ------------------------------------------------------------------------------

  const get = async <T>(url: string | undefined): Promise<T> => {
    const res = await fetch(url ?? '');
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as T;
  };

  /** The paragraphs, in place of the empty ones. */
  function write(lines: TextChapter['lines']): void {
    const rows = lines.map((x, i) => {
      const e = el('div', x.by ? 'tn-p tn-by' : 'tn-p');
      e.id = `p${x.p}`;
      e.dataset['p'] = String(x.p);
      const n = button('', () => {}, 'tn-pn');
      n.setAttribute('aria-expanded', 'false');
      n.append(el('span', '', marginOf(x, lines[i - 1])));
      const p = el('p');
      e.append(n, p);
      paras.set(x.p, { e, p, text: printed(x), line: x });
      return e;
    });
    $('.tn-text').replaceChildren(...rows);
    // The button is for a text with vowel points; a word with them here and there does not make it one.
    $('[data-f-points]').hidden = lines.filter((x) => x.text.search(POINTS) >= 0).length * 2 < lines.length;
  }

  async function load(): Promise<void> {
    const [text, shard] = await Promise.all([get<TextChapter>(box.dataset['msText']), get<FollowShard>(box.dataset['msFollow'])]);
    write(text.lines);
    data = { classes: joinPlaces(shard.classes, text), chapters: shard.chapters };
    loaded = true;
  }

  for (;;) {
    try {
      await load();
      break;
    } catch {
      if (!box.isConnected) break;
      const wait = el('p', 'tn-wait', `${L('failed')} `);
      wait.dir = uiLang() === 'he' ? 'rtl' : 'ltr';
      wait.lang = uiLang();
      wait.setAttribute('role', 'alert');
      await new Promise<void>((again) => {
        wait.append(button(L('again'), again));
        $('.tn-text').replaceChildren(wait);
      });
    }
  }
  if (!box.isConnected) {
    stop();
    return;
  }
  look();
  const want = new URL(location.href).searchParams.get('with') ?? player.currentId;
  const at = timeFromUrl();
  choose(data.classes.find((c) => c.r.id === want));
  if (sel?.r.p && at !== null && !player.on && player.currentId !== sel.r.id) {
    // From another host or collection: at that second, and playing on if it was playing there and the browser allows it.
    const q = queue(sel);
    held = true;
    player.playQueue(q.map((x) => liteOf(x.r)), q.indexOf(sel), { start: at, autoplay: wasPlaying(sel.r.id) });
  }
  label();
  tick();
  if (sel && marked) scroll(true);
  else if (/^#p\d+$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
}
