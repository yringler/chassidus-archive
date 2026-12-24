/** The AI notes and the printed text on the collections (docs/ai-notes-ux.md): what a row says of itself, the chip, and the address. */
import { Window } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FollowChapter } from '@tlt/data/types';
import type { NotesHost, OpenedBy } from '@tlt/ui/notes-element';
import type { MsPlayer } from '../../framework/client/player';
import { langChips } from '../../framework/modules/util';
import { SiteCtx } from '../context';
import { loadModel, type Model } from '../data';
import { FIXTURE_DATA } from '../paths';
import { followIndex, textPages } from '../texts';

const base = loadModel(FIXTURE_DATA);
const chapter = (n: number, o: number, visits: number[], away: [number, string][] = []): FollowChapter => ({
  sec: `tanya/likkutei_amarim:${n}`, book: 'tanya', n, sids: [`sec:tanya/likkutei_amarim:${n}`], title_he: null, part: null, page: `/tanya/likkutei-amarim/${n}/text/`, file: '', edition: { en: 'E', he: 'א' }, copyright: 'C', license: 'L', paras: 1,
  classes: [{ o, visits: visits.map((s) => ({ s, e: s + 4, p: 1 })), away }],
});
const ctxOf = (m: Partial<Model>): SiteCtx => new SiteCtx({ slug: 'x' } as never, { ...base, ...m }, base.rows, { cycle: new Map() }, [], [], { contentDir: '.' });

describe('rows', () => {
  it('leads to the first chapter a class reads from, on any collection', () => {
    const follow = new Map([['27', chapter(27, 3, [50, 60, 1900], [[900, 'tanya/likkutei_amarim:28']])], ['28', chapter(28, 3, [900], [[50, 'tanya/likkutei_amarim:27'], [1900, 'tanya/likkutei_amarim:27']])]]);
    expect([...textPages({ ...base, follow })]).toEqual([[3, '/tanya/likkutei-amarim/27/text/']]);
    expect(followIndex({ ...base, follow })).toEqual({ pages: ['/tanya/likkutei-amarim/27/text/', '/tanya/likkutei-amarim/28/text/'], at: { [base.rows[3]!.id]: [[50, 0], [900, 1], [1900, 0]] } });
    const ctx = ctxOf({ follow });
    expect(ctx.row(base.rows[3]!)).toContain('data-f="/tanya/likkutei-amarim/27/text/"');
    expect(ctx.row(base.rows[4]!)).not.toContain('data-f');
  });

  it('leads a class with no place to the chapter it is filed under, unless it reads somewhere', () => {
    const follow = new Map([['27', { ...chapter(27, 3, [50]), unmarked: [4] }], ['28', { ...chapter(28, 5, [9]), unmarked: [3] }]]);
    expect(textPages({ ...base, follow }).get(4)).toBe('/tanya/likkutei-amarim/27/text/');
    expect(textPages({ ...base, follow }).get(3)).toBe('/tanya/likkutei-amarim/27/text/');
    expect(followIndex({ ...base, follow }).at).toMatchObject({ [base.rows[3]!.id]: [[50, 0]], [base.rows[4]!.id]: [[0, 0]] });
  });

  it('offers "With AI notes" when 10 or more have them, but not all', () => {
    const rows = base.rows.slice(0, 12);
    const chips = (n: number): string => langChips(ctxOf({ notes: new Map(rows.slice(0, n).map((r) => [r.id, 2])) }), rows);
    expect(chips(9)).not.toContain('data-ms-with');
    expect(chips(10)).toMatch(/data-ms-with data-ai-part.*<span class="ms-n">10<\/span>/);
    expect(chips(12)).not.toContain('data-ms-with');
  });
});

describe('the address and the printed text', () => {
  const w = new Window({ url: 'https://x.test/a/b/?lang=he' });
  const player = { queue: [{ id: 'q1', t: 'T', n: 3, f: '/tanya/likkutei-amarim/1/text/' }], row: null as unknown, core: { time: 0 }, currentId: 'q1', hidden: false, on: true, addEventListener: () => {}, notes: { host: null as NotesHost | null, shown: null as string | null, open: vi.fn(), close: vi.fn(), update: () => {} } };
  const go = vi.fn((_: URL) => true);
  let host: NotesHost;
  let sync: (quiet: boolean) => void;
  beforeEach(async () => {
    vi.stubGlobal('document', w.document);
    vi.stubGlobal('location', w.location);
    vi.stubGlobal('history', w.history);
    vi.stubGlobal('sessionStorage', w.sessionStorage);
    vi.stubGlobal('localStorage', w.localStorage);
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('ResizeObserver', class { observe(): void {} });
    const { initNotes } = await import('../../framework/client/notes');
    player.row = player.queue[0];
    ({ sync } = initNotes(player as unknown as MsPlayer, { policy: { cookie: { name: 'c', domain: 'x.test', max_age_days: 1 } }, play: () => {}, go }));
    host = player.notes.host as NotesHost;
  });
  afterEach(() => vi.unstubAllGlobals());
  const shown = (id: string | null, by: OpenedBy): [string, number] => {
    player.notes.shown = id;
    host.shown?.(id, by);
    return [w.location.search, w.history.length];
  };

  it('opening by hand is one step, going on to the next class is none, and what the setting opened is not in the address', () => {
    const n = w.history.length;
    expect(shown('a', 'auto')).toEqual(['?lang=he', n]);
    expect(shown('b', 'row')).toEqual(['?lang=he&class=b', n + 1]);
    expect(shown('c', 'row')).toEqual(['?lang=he&class=c', n + 1]);
    expect(shown(null, 'row')).toEqual(['?lang=he', n + 1]);
    sync(false);
    expect(player.notes.close).not.toHaveBeenCalled();
    shown('b', 'row');
    w.history.replaceState(null, '', '?lang=he');
    sync(false);
    expect(player.notes.close).toHaveBeenCalledWith(false);
  });

  it('puts the chip before the list on a page that prints none, and counts only what it will show', async () => {
    vi.stubGlobal('HTMLElement', w.HTMLElement);
    vi.stubGlobal('customElements', w.customElements);
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
    const { addNotesChip } = await import('../../framework/client/page');
    const li = (from: number, n: number, notes: boolean): string => `<ul>${Array.from({ length: n }, (_, i) => `<li class="ms-row" data-id="${from + i}"${notes ? ' data-n="3"' : ''}></li>`).join('')}</ul>`;
    const chip = (html: string): string | null => {
      const m = w.document.createElement('main');
      m.innerHTML = html;
      addNotesChip(m as unknown as HTMLElement);
      const b = m.querySelector('[data-ms-with]');
      return b && `${b.querySelector('.ms-n')?.textContent} ${b.closest('.ms-chips')?.nextElementSibling?.id}`;
    };
    expect(chip(`<header></header><div id="list"><div>${li(0, 10, true)}</div><div>${li(20, 2, false)}</div></div>`)).toBe('10 list');
    expect(chip(`<header></header><section id="one">${li(0, 11, true)}</section><section>${li(20, 2, false)}</section>`)).toBe('11 one');
    expect(chip(`<div>${li(0, 9, true)}${li(20, 9, false)}</div>`)).toBeNull();
    expect(chip(`<div>${li(0, 12, true)}</div>`)).toBeNull();
    expect(chip(`<div>${li(0, 12, true)}${li(20, 9, false)}</div><nav data-ms-pager></nav>`)).toBeNull();
  });

  it('knows from the queue alone what the class has, and its text before the index is there', () => {
    expect([host.has('q1'), host.has('zz')]).toEqual([3, null]);
    expect(host.text('q1')).toBe('/tanya/likkutei-amarim/1/text/?with=q1');
    expect(host.text('zz')).toBeNull();
  });
});
