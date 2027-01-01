/**
 * The recording row: one function renders it at build time (to HTML) and in the
 * browser (to DOM) so a shelf filtered client-side looks exactly like the static one.
 */
import { NOTES_WORDS } from '@tlt/ui/notes';
import { clock } from './format';
import { h, type Child, type VNode } from './vnode';

/** A row as pages and data shards carry it. Audio only from the model's `play` / `alts`. */
export interface RowData {
  id: string;
  /** Title (untrusted text). */
  t: string;
  /** Speaker [he, en]; null when the row has none. */
  s: [string | null, string | null] | null;
  sp: number | null;
  d: number | null;
  l: 'he' | 'yi' | 'en' | null;
  /** Play source and fallbacks; null = link-only. */
  p: { u: string; m: string } | null;
  a: { u: string; m: string }[];
  /** Source-site page. */
  k: string | null;
  /** Archive page `<archive host>/r/<id>`. */
  r: string;
  /** Extra label (part, year, cycle …), shown after the meta. */
  x?: [string, string] | null;
  /** Download allowed (R2 only). */
  dl?: boolean;
  /** Parts in the outline of its class notes (docs/transcript-features.md); absent when it has none. */
  n?: number;
  /** Its page of the printed text, when it can be followed there (build/texts.ts). */
  f?: string;
  /** Where each of its chapters begins: name [en, he] and second. Each is a link that plays the row from there. */
  c?: [string | null, string | null, number][];
  /** Only this part of it, from second to second: its button plays that and stops. The row leads with the teacher. */
  z?: [number, number];
}

/** Chrome strings the row needs: [en, he]. */
export interface RowLabels {
  play: [string, string];
  source: [string, string];
  listenAtSource: [string, string];
  details: [string, string];
  download: [string, string];
  lang: Record<'he' | 'yi' | 'en', [string, string]>;
}

/** Both chrome strings; CSS shows the one matching `html[data-ui]`. */
export function bi(en: string | null | undefined, he: string | null | undefined): Child[] {
  const e = en ?? null;
  const hh = he ?? null;
  if (e === null && hh === null) return [];
  if (e === null || hh === null || e === hh) {
    const one = (e ?? hh) as string;
    return [h('span', { dir: 'auto' }, one)];
  }
  return [h('span', { class: 'ui-en' }, e), h('span', { class: 'ui-he', lang: 'he', dir: 'rtl' }, hh)];
}

/** The Download link of a row whose play file may be downloaded (`data-dl`), inserted before Details. */
export function downloadLink(url: string, L: Pick<RowLabels, 'download'>): VNode {
  // The audio is on other hosts, where browsers ignore `download` and would navigate away from the page and its
  // player: open it in a new tab instead, where the browser's own save works.
  return h('a', { class: 'ms-row-dl', href: url, download: true, target: '_blank', rel: 'noopener' }, ...bi(L.download[0], L.download[1]));
}

export const PLAY_ICON = 'M8 5v14l11-7z';

export function icon(path: string, cls = 'ms-i'): VNode {
  return h('svg', { class: cls, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, h('path', { d: path }));
}

const MP3 = 'audio/mpeg';
/** `{u, m?}` with the common mime left out; alts only when there are any. */
function slimAudio(r: RowData): { p: { u: string; m?: string }; a?: { u: string; m?: string }[] } {
  const one = (x: { u: string; m: string }) => (x.m === MP3 ? { u: x.u } : x);
  return { p: one(r.p as { u: string; m: string }), ...(r.a.length ? { a: r.a.map(one) } : {}) };
}

export function renderRow(r: RowData, L: RowLabels): VNode {
  const meta: Child[] = [];
  const sep = () => h('span', { class: 'ms-sep', 'aria-hidden': 'true' }, '·');
  const by = r.s ? h('span', { class: 'ms-row-sp' }, ...bi(r.s[1], r.s[0])) : null;
  if (by && !r.z) meta.push(by);
  if (r.z) meta.push(h('span', { class: 'ms-row-d' }, clock(r.z[1] - r.z[0]), ' ', ...bi(...NOTES_WORDS.onPortion)));
  else if (r.d) {
    if (meta.length) meta.push(sep());
    meta.push(h('span', { class: 'ms-row-d' }, clock(r.d)));
  }
  if (r.l) {
    if (meta.length) meta.push(sep());
    meta.push(h('span', { class: 'ms-row-l' }, ...bi(L.lang[r.l][0], L.lang[r.l][1])));
  }
  if (r.x) {
    if (meta.length) meta.push(sep());
    meta.push(h('span', { class: 'ms-row-x' }, ...bi(r.x[0], r.x[1])));
  }
  const starts = r.p && r.c?.length
    ? h('span', { class: 'ms-row-meta ms-row-at' }, ...r.c.map(([en, he, s]) =>
        h('a', { href: `${r.r}?t=${Math.floor(s)}`, 'data-ms-seek': s, 'data-ms-for': r.id }, ...bi(en, he), ' ', h('bdi', { dir: 'ltr' }, clock(Math.floor(s))))))
    : null;
  const links: Child[] = [];
  if (r.k && r.p) links.push(h('a', { class: 'ms-row-src', href: r.k, rel: 'noopener', target: '_blank' }, ...bi(L.source[0], L.source[1])));
  links.push(h('a', { class: 'ms-row-more', href: r.r }, ...bi(L.details[0], L.details[1])));
  const action: Child = r.p
    ? h('button', { class: 'ms-play', type: 'button', ...(r.z ? { 'data-ms-seek': r.z[0], 'data-ms-end': r.z[1], 'data-ms-for': r.id } : {}), 'aria-label': `${L.play[0]}: ${r.t}`, 'data-he-label': `${L.play[1]}: ${r.t}` }, icon(PLAY_ICON))
    : r.k
      ? h('a', { class: 'ms-play ms-play-link', href: r.k, rel: 'noopener', target: '_blank', title: L.listenAtSource[0] }, icon('M14 3h7v7h-2V6.4l-9.3 9.3-1.4-1.4L17.6 5H14zM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z'))
      : null;
  return h(
    'li',
    {
      class: `ms-row${r.p ? '' : ' ms-row-linkonly'}${r.z ? ' ms-row-clip' : ''}`,
      id: `r${r.id}`,
      'data-id': r.id,
      'data-l': r.l ?? '',
      'data-sp': r.sp ?? '',
      'data-d': r.d ?? null,
      // The Download link is added in the browser (downloadLink, client/page.ts) from `data-row`'s play URL:
      // with every source downloadable (owner decision 15) a link per row repeated each URL and pushed long
      // lists over the 450 KB page budget.
      'data-dl': r.dl && r.p ? true : null,
      // The "AI notes" button and the "Follow in the text" link are added in the browser too (client/page.ts addNotesLinks).
      'data-n': r.n ?? null,
      'data-f': r.f ?? null,
      // Only what the DOM doesn't already hold (title, speaker, links are read back by rowLite).
      'data-row': r.p ? JSON.stringify(slimAudio(r)) : null,
    },
    action,
    h(
      'div',
      { class: 'ms-row-main' },
      r.z ? by : null,
      h('span', { class: 'ms-row-t', dir: 'auto' }, r.t),
      meta.length ? h('span', { class: 'ms-row-meta' }, ...meta) : null,
      starts,
    ),
    h('span', { class: 'ms-row-links' }, ...links),
  );
}
