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
 * What a reader chooses is a shiur, one teacher's one time through the text, whose classes here are its parts (`Shiur`). Choosing one starts
 * nothing, but takes the place of a class that is playing. It is kept for the other chapters. `?with=<id>` chooses a class, and its shiur. With `&t=<second>` (the link from another host) it is also ready in the player, paused there.
 */
import type { FollowRead, TextChapter } from '@tlt/data/types';
import { coverOf, FOLLOW, joinPlaces, lineName, marginOf, partNames, placeAt, printed, queueOf, shiurHere, shiurimOf, startIn, startOf, WHOLE, whereIn, type FollowClass, type FollowKey, type FollowShard, type Place, type Shiur } from '../shared/follow';
import { clock } from '../shared/format';
import { timeFromUrl } from '@tlt/ui/player';
import { uiLang } from './i18n';
import { wasPlaying } from './notes';
import type { MsPlayer } from './player';
import { teacher } from './prefs';
import { liteOf, ns, recent, store } from './store';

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
  let all: Shiur[] = [];
  /** By paragraph: what it counts as when saying how much of the text a shiur reads. */
  const units = new Map<number, number>();
  let shiur: Shiur | undefined;
  /** The part of the shiur that was picked, or is in the player. */
  let sel: FollowClass | undefined;
  let following = true;
  let shown = '';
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
    startLabel();
    const cur = player.currentId;
    const c = data.classes.find((x) => x.r.id === cur);
    let line = '';
    let link: string | null = null;
    let again: number | null = null;
    let key = '';
    let place: Place | null = null;
    if (c && c.h === shiur?.id) {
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
    void awake(!!c && c.h === shiur?.id && following && player.core.state === 'playing');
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
  const partsOf = (s: Shiur): FollowClass[] => [...s.parts, ...s.over];
  const head = (s: Shiur): FollowClass => (s.parts[0] ?? s.over[0]) as FollowClass;
  /** The class in the player, when it is of the chosen shiur. */
  const loadedOf = (s: Shiur | undefined): FollowClass | undefined => s && partsOf(s).find((c) => c.r.id === player.currentId);

  /** Where a class was left, when that is not in another chapter; else 0. */
  function left(c: FollowClass): number {
    const s = player.currentId === c.r.id ? player.core.time : store.position(c.r.id);
    return s > 0 && placeAt(c, s).k !== 'away' ? s : 0;
  }
  const next = (s: Shiur): { c: FollowClass; from: number } | undefined => startOf(s.parts.length ? s.parts : s.over, left, (c) => store.isDone(c.r.id), recent().map((x) => x.id));

  /** Plays a class picked with no paragraph: from where it was left in this chapter, else from where it comes to it. */
  function pickClass(c: FollowClass): void {
    play(c, left(c) ? undefined : (startIn(whereIn(c)) ?? undefined));
  }

  function play(c: FollowClass, at?: number): void {
    choose(c);
    remember();
    following = true;
    shown = '';
    if (player.currentId === c.r.id) {
      if (at !== undefined) player.core.seek(at);
      void player.core.play();
    } else {
      const q = queue(c);
      player.playQueue(q.map((x) => liteOf(x.r)), q.indexOf(c), at === undefined ? {} : { start: at });
    }
    label();
    tick();
    scroll(true);
  }

  function choose(c: FollowClass): void {
    if (c === sel) return;
    sel = c;
    const s = all.find((x) => x.id === c.h);
    if (s !== shiur) clear();
    shiur = s;
    shown = '';
    const u = new URL(location.href);
    u.searchParams.set('with', c.r.id);
    u.searchParams.delete('t');
    history.replaceState(history.state, '', u);
    label();
  }

  /** The reader chose this shiur: the other chapters open on it. */
  function remember(): void {
    if (shiur) pref.set('shiur', JSON.stringify({ h: shiur.id, sp: head(shiur).r.sp }));
  }
  function remembered(): { h: string; sp: number | null } | null {
    try {
      const x = JSON.parse(pref.get('shiur') ?? 'null') as { h?: unknown; sp?: unknown } | null;
      if (typeof x?.h === 'string') return { h: x.h, sp: typeof x.sp === 'number' ? x.sp : null };
    } catch {
      /* not ours */
    }
    const mine = Number(teacher.get());
    return mine ? { h: `sp.${mine}`, sp: mine } : null;
  }

  /** Chooses a shiur. Where another is playing this one takes over, at the paragraph being read if it reads it. */
  function pickShiur(s: Shiur): void {
    const now = player.on ? data.classes.find((c) => c.r.id === player.currentId) : undefined;
    if (now && now.h !== s.id) {
      const place = placeAt(now, player.core.time);
      const p = place.k === 'here' ? place.p : 0;
      for (const c of partsOf(s)) {
        const v = c.v.find((x) => x[2] === p);
        if (v) {
          play(c, v[0]);
          return;
        }
      }
    }
    const c = loadedOf(s) ?? next(s)?.c ?? head(s);
    choose(c);
    remember();
    tick();
  }

  const range = (cs: readonly FollowClass[]): string => {
    const verses = paras.get(1)?.line.verse !== undefined;
    const ps = cs.flatMap((c) => c.v.map((v) => (verses ? (paras.get(v[2])?.line.verse ?? 1) : v[2])));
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

  /** What a part is called among the parts of its shiur; empty when it is the only one. One of another chapter is called by that. */
  function partName(s: Shiur, c: FollowClass): string {
    const i = s.parts.indexOf(c);
    if (i >= 0) return s.parts.length > 1 ? L('part', String(partNames(s)[i])) : '';
    const ch = c.on === null ? undefined : data.chapters[c.on];
    return ch ? pick(ch.l, false) : c.r.t;
  }

  /** The teacher's others here are told apart by their years; one who has a single shiur here needs only his name. */
  const alone = (s: Shiur): boolean => head(s).r.sp !== null && all.filter((x) => head(x).r.sp === head(s).r.sp).length === 1;
  const roundOf = (s: Shiur): string => (head(s).x ? pick(head(s).x as [string, string], false) : '');

  /** Start, or Continue: the shiur's one button. It goes away while a part plays, when the player has the controls. */
  function startLabel(): void {
    const b = $<HTMLButtonElement>('[data-f-start]');
    const from = player.on && loadedOf(shiur) ? undefined : start();
    b.hidden = !from;
    if (!shiur || !from) return;
    const n = shiur.parts.indexOf(from.c);
    const text = from.from > 0 ? L('goOn', ltr(clock(from.from))) : n > 0 ? L('startPart', String(partNames(shiur)[n])) : L('startShiur');
    if (b.textContent !== text) b.textContent = text;
  }
  /** Where that button starts: in the class that waits in the player, if it is of this shiur. */
  function start(): { c: FollowClass; from: number } | undefined {
    const c = loadedOf(shiur);
    return c ? { c, from: left(c) } : shiur && next(shiur);
  }

  /** The words that depend on the shiur and the interface language. */
  function label(): void {
    if (!loaded) return;
    back.textContent = L('back');
    const line = $('[data-f-class]');
    line.replaceChildren();
    $('[data-f-choose]').replaceChildren(shiur ? L('change') : L('choose'), ' ', el('span', 'ms-n', String(all.length)));
    const row = $('[data-f-parts]');
    const about = $('[data-f-part]');
    row.replaceChildren();
    const parts = shiur ? partsOf(shiur) : [];
    row.hidden = parts.length < 2;
    if (shiur) {
      const s = shiur;
      const name = el('strong', '', who(head(s)));
      name.dir = 'auto';
      line.append(name);
      const round = alone(s) ? '' : roundOf(s);
      if (round) line.append(' ', el('small', '', round));
      if (parts.length > 1) for (const c of parts) {
        const i = s.parts.indexOf(c);
        const b = button(i < 0 ? partName(s, c) : String(partNames(s)[i]), () => pickClass(c), 'tn-part');
        b.title = [partName(s, c), clock(c.r.d), range([c])].filter(Boolean).join(' · ');
        b.setAttribute('aria-label', b.title);
        if (c === sel) b.setAttribute('aria-current', 'true');
        row.append(b);
      }
    }
    startLabel();
    about.hidden = !sel;
    if (sel && shiur) {
      const more = [partName(shiur, sel), '', clock(sel.r.d), range([sel])];
      about.replaceChildren();
      const title = el('bdi', '', sel.r.t);
      more.forEach((m, i) => (i === 1 || m) && about.append(about.childNodes.length ? ' · ' : '', i === 1 ? title : el('span', '', m)));
    }
    const note = $('[data-f-where]');
    const said = sel ? where(sel, true) : null;
    note.hidden = !said;
    note.replaceChildren(...(said ?? []));
    if (said && sel && startIn(whereIn(sel)) !== null) {
      const c = sel;
      note.append(' ', button(L('start'), () => play(c, 0), 'tn-back'));
    }
    const read = new Set(parts.flatMap((c) => c.v.map((v) => v[2])));
    for (const [p, x] of paras) {
      const has = read.has(p);
      x.e.classList.toggle('is-read', has);
      x.e.classList.toggle('is-unread', !!shiur && !has);
      x.e.querySelector('.tn-pn')?.setAttribute('aria-label', `${nameOf(p)}${shiur ? `, ${L(has ? 'read' : 'notRead')}` : ''}`);
    }
    // A verse's number stands for its comments too: the links are to verses only.
    const links = [...box.querySelectorAll<HTMLAnchorElement>('.tn-nums a')].map((a) => ({ a, p: Number(a.hash.slice(2)) }));
    const at = [...read];
    links.forEach(({ a, p }, i) => a.classList.toggle('is-read', at.some((r) => r >= p && r < (links[i + 1]?.p ?? Infinity))));
  }

  // --- the panel under a paragraph ----------------------------------------------------

  function closePanel(): void {
    panel?.previousElementSibling?.querySelector('.tn-pn')?.setAttribute('aria-expanded', 'false');
    panel?.remove();
    panel = null;
  }

  const reads = (s: Shiur, p: number): boolean => partsOf(s).some((c) => c.v.some((v) => v[2] === p));

  function openPanel(p: number): void {
    const x = paras.get(p) as { e: HTMLElement };
    const same = panel?.previousElementSibling === x.e;
    closePanel();
    if (same) return;
    panel = el('div', 'tn-panel');
    panel.dir = uiLang() === 'he' ? 'rtl' : 'ltr';
    panel.lang = uiLang();
    if (shiur) {
      const s = shiur;
      const mine = partsOf(s).flatMap((c) => c.v.filter((v) => v[2] === p).map((v) => [c, v[0]] as const));
      const several = new Set(mine.map(([c]) => c)).size > 1;
      for (const [c, at] of mine) panel.append(button(`${L('playFrom', ltr(clock(at)))}${several ? ` · ${partName(s, c)}` : ''}`, () => play(c, at)));
      if (!mine.length) panel.append(el('span', '', L('notRead')));
    }
    const n = all.filter((s) => s !== shiur && reads(s, p)).length;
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

  // --- the list of shiurim ---------------------------------------------------------------

  const LANG = { he: ['Hebrew', 'עברית'], yi: ['Yiddish', 'אידיש'], en: ['English', 'אנגלית'] } as const;

  /** The shiurim, under their teachers. `p`: only those that read that paragraph, and one that is picked plays from there. */
  function openSheet(p?: number, lang = ''): void {
    const here = all.filter((s) => p === undefined || reads(s, p));
    const langs = [...new Set(here.flatMap((s) => partsOf(s).map((c) => c.r.l)))].filter((l) => l !== null);
    const top = el('div', 'tn-sheet-h');
    top.append(el('h2', '', p === undefined ? L('choose') : `${L(paras.get(p)?.line.verse === undefined ? 'others' : 'othersVerse')} · ${nameOf(p)}`), button(L('close'), () => sheet.close()));
    if (langs.length > 1) {
      const chips = el('div', 'tn-chips');
      for (const l of ['', ...langs] as const) {
        const b = button(l ? pick(LANG[l], false) : L('allLangs'), () => openSheet(p, l));
        b.setAttribute('aria-pressed', String(l === lang));
        chips.append(b);
      }
      top.append(chips);
    }
    sheet.replaceChildren(top);
    const listed = here.filter((s) => !lang || partsOf(s).some((c) => c.r.l === lang));
    groups(listed.filter((s) => s.parts.length));
    const over = listed.filter((s) => !s.parts.length);
    if (over.length) {
      sheet.append(el('h3', 'tn-else', L('elsewhere')));
      groups(over);
    }
    if (!sheet.open) sheet.showModal();

    /** The Rebbe first, then the teacher in front, then by how much of the text they read; classes with no name last. */
    function groups(list: Shiur[]): void {
      const by = new Map<number | null, Shiur[]>();
      for (const s of list) by.set(head(s).r.sp, [...(by.get(head(s).r.sp) ?? []), s]);
      const mine = shiur ? head(shiur).r.sp : null;
      const cover = (l: Shiur[]): number => Math.max(...l.map((s) => coverOf(s, units)));
      const rank = (sp: number | null, l: Shiur[]): number => (head(l[0] as Shiur).rb ? 0 : sp === null ? 3 : sp === mine ? 1 : 2);
      const sorted = [...by].sort(([a, x], [b, y]) => rank(a, x) - rank(b, y) || cover(y) - cover(x) || y.length - x.length);
      for (const [sp, l] of sorted) {
        const rebbe = head(l[0] as Shiur).rb ? ' is-apart' : '';
        if (l.length === 1 && sp !== null) {
          const ul = el('ul', `tn-one${rebbe}`);
          ul.append(item(l[0] as Shiur, who(head(l[0] as Shiur))));
          sheet.append(ul);
          continue;
        }
        const d = el('details', rebbe.trim());
        const sum = el('summary', '', who(head(l[0] as Shiur)));
        sum.append(' ', el('span', 'ms-n', String(l.length)));
        const ul = el('ul');
        for (const s of l) ul.append(item(s, roundOf(s) || head(s).r.t));
        d.append(sum, ul);
        d.open = sorted.length === 1 || (!!shiur && l.includes(shiur));
        sheet.append(d);
      }
    }

    function item(s: Shiur, name: string): HTMLElement {
      const cs = s.parts.length ? s.parts : s.over;
      const first = p === undefined ? undefined : partsOf(s).flatMap((c) => c.v.filter((v) => v[2] === p).map((v) => [c, v[0]] as const))[0];
      const b = button('', () => {
        sheet.close();
        if (first) play(...first);
        else pickShiur(s);
      }, 'tn-pick');
      const n = cs.length;
      const more = first ? [partName(s, first[0]), L('playFrom', ltr(clock(first[1])))] : [
        n === 2 ? L('twoParts') : n > 1 ? L('nParts', String(n)) : '',
        clock(cs.reduce((x, c) => x + (c.r.d ?? 0), 0) || null),
        s.parts.length ? '' : (where(cs[0] as FollowClass, false) ?? []).join(''),
        s.parts.length && coverOf(s, units) < WHOLE ? `${L('notWhole')} (${range(cs)})` : '',
      ];
      if (langs.length > 1) more.push([...new Set(cs.map((c) => c.r.l))].flatMap((l) => (l ? [pick(LANG[l], false)] : [])).join(', '));
      const meta = el('small');
      more.filter(Boolean).forEach((m, i) => meta.append(i ? ' · ' : '', el('bdi', '', m)));
      b.append(el('bdi', '', name), meta);
      if (s === shiur) b.setAttribute('aria-current', 'true');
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
  $('[data-f-start]').addEventListener('click', () => {
    const at = start();
    if (at) pickClass(at.c);
  }, on);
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
  player.core.addEventListener('state', tick, on);
  player.addEventListener('ms-track', () => {
    // The queue went on to the next part: the page goes with it. A shiur chosen meanwhile stays.
    const c = loadedOf(shiur);
    if (c) choose(c);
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
    all = shiurimOf(data.classes);
    // A verse counts once, with its comments.
    for (const x of text.lines) units.set(x.p, x.verse ?? x.p);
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
  const chosen = data.classes.find((c) => c.r.id === want);
  if (chosen) choose(chosen);
  else shiur = shiurHere(all, units, remembered());
  if (sel?.r.p && at !== null && !player.on && player.currentId !== sel.r.id) {
    // From another host or collection: at that second, and playing on if it was playing there and the browser allows it.
    const q = queue(sel);
    player.playQueue(q.map((x) => liteOf(x.r)), q.indexOf(sel), { start: at, autoplay: wasPlaying(sel.r.id) });
  }
  label();
  tick();
  if (sel && marked) scroll(true);
  else if (/^#p\d+$/.test(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
}
