/**
 * The "AI notes" setting, one for the four sites (docs/ai-notes-ux.md): what a visitor sees of the texts AI wrote about
 * classes. A cookie on the sites' parent domain, like the language, so saying no once is enough. `langSnippet()` puts it
 * on `html[data-ai]` before the first paint (no attribute: `line`).
 *
 * - `line` (default): the player's line and the buttons show; nothing opens by itself.
 * - `open`: the notes open when the visitor presses play.
 * - `off`: everything marked `data-ai-part` is hidden (NOTES_OFF_CSS); what is marked `data-ai-off` shows in its place.
 *   Links to study guides, stories and the like stay: they show nothing until they are pressed.
 */
import type { LangPolicy, UiLang } from './lang';

export type NotesMode = 'line' | 'open' | 'off';
export const NOTES_COOKIE = 'tlt_notes';
/** Sent on `document` when the setting changes; `detail` is the new mode. */
export const NOTES_EVENT = 'tlt-notes-mode';

/** For every site's stylesheet. */
export const NOTES_OFF_CSS = 'html[data-ai=off] [data-ai-part],html:not([data-ai=off]) [data-ai-off]{display:none!important}';

type Pair = readonly [string, string];
export const MODE_WORDS: Record<NotesMode, Pair> = {
  line: ['On', 'מוצגים'],
  open: ['On, and open when I press play', 'מוצגים, ונפתחים בעת ההשמעה'],
  off: ['Off', 'כבויים'],
};
export const SETTING_WORDS = {
  label: ['AI notes', 'סיכומי AI'],
  turnOff: ['Turn off', 'כיבוי'],
  turnOn: ['Turn on', 'הפעלה'],
  isOff: ['AI notes are off on all our sites.', 'סיכומי ה-AI כבויים בכל האתרים שלנו.'],
} as const satisfies Record<string, Pair>;

export function notesMode(): NotesMode {
  const m = document.documentElement.getAttribute('data-ai');
  return m === 'off' || m === 'open' ? m : 'line';
}

export function setNotesMode(mode: NotesMode, p: Pick<LangPolicy, 'cookie'>): void {
  const h = location.hostname;
  const dom = p.cookie.domain;
  const scoped = h === dom.replace(/^\./, '') || h.endsWith(dom);
  document.cookie = `${NOTES_COOKIE}=${mode};path=/;max-age=${Math.round(p.cookie.max_age_days * 86400)};samesite=lax${scoped ? ';domain=' + dom : ''}`;
  if (mode === 'line') document.documentElement.removeAttribute('data-ai');
  else document.documentElement.setAttribute('data-ai', mode);
  document.dispatchEvent(new CustomEvent<NotesMode>(NOTES_EVENT, { detail: mode }));
}

/**
 * The control, for a footer, a page or the panel: a labelled native menu. Hidden until `wireNotesSetting` has run, since it
 * does nothing without script. Its words are set by the script, because an `<option>` cannot hold both languages.
 */
export function notesSettingHtml(): string {
  const label = (w: Pair): string => `<span class="ui-en">${w[0]}</span><span class="ui-he" lang="he" dir="rtl">${w[1]}</span>`;
  return `<label class="tlt-ai-set" hidden>${label(SETTING_WORDS.label)} <select data-tlt-ai-set></select></label>`;
}

/** Makes every `[data-tlt-ai-set]` menu and `[data-tlt-ai-go="on|off"]` button under `root` work. Safe to call again. */
export function wireNotesSetting(root: ParentNode, p: Pick<LangPolicy, 'cookie'>, lang: () => UiLang): void {
  for (const s of root.querySelectorAll<HTMLSelectElement>('select[data-tlt-ai-set]')) {
    const k = lang() === 'he' ? 1 : 0;
    s.replaceChildren(...(['line', 'open', 'off'] as const).map((m) => new Option(MODE_WORDS[m][k], m, false, m === notesMode())));
    s.value = notesMode();
    if (!s.dataset['ready']) {
      s.dataset['ready'] = '1';
      s.addEventListener('change', () => setNotesMode(s.value as NotesMode, p));
      document.addEventListener(NOTES_EVENT, () => (s.value = notesMode()));
    }
    s.closest('label')?.removeAttribute('hidden');
  }
  for (const b of root.querySelectorAll<HTMLElement>('[data-tlt-ai-go]')) {
    if (b.dataset['ready']) continue;
    b.dataset['ready'] = '1';
    b.addEventListener('click', () => setNotesMode(b.dataset['tltAiGo'] === 'off' ? 'off' : 'line', p));
  }
}
