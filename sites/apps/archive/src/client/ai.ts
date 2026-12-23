/**
 * ai.js: makes the "AI notes" setting work wherever the page has it: the menu in the footer, on /about and at the foot of
 * the notes, and the "Turn off" / "Turn on" buttons (@tlt/ui/notes-setting). Loaded by boot.js on every page, again after
 * each in-place page change, and by inside.js after it draws.
 */
import { setUiLang, uiLang, type LangPolicy } from '@tlt/ui/lang';
import { NOTES_EVENT, notesMode, wireNotesSetting } from '@tlt/ui/notes-setting';

/** `ui` of config/site.json, as JSON (build.ts). */
declare const __UI_POLICY__: string;
const policy = JSON.parse(__UI_POLICY__) as LangPolicy;

export function wire(): void {
  // A `?lang=` link followed while audio plays (nav.js): the head's script that reads it does not run a second time.
  const lang = new URLSearchParams(location.search).get(policy.query_param);
  if ((lang === 'he' || lang === 'en') && lang !== uiLang()) setUiLang(lang, policy);
  wireNotesSetting(document, policy, uiLang);
}

document.addEventListener(NOTES_EVENT, () => {
  // What was pressed may just have been hidden with the notes: go on at what stands in their place.
  const a = document.activeElement;
  if (!a?.closest('main') || a.getClientRects().length) return;
  const to = document.querySelector<HTMLElement>(`main [data-tlt-ai-go=${notesMode() === 'off' ? 'on' : 'off'}]`);
  to?.focus({ preventScroll: true });
  to?.scrollIntoView({ block: 'center' });
});
