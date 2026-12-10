/**
 * today.js (concept-static.md, Home "This week" and "Today"): fills the home page's
 * `[data-today]` block from `calendar/luach.json` for the reader's local date. Without it the
 * block keeps the plain links the page was built with.
 *
 * Paths and labels come from the page itself, so the script never guesses a URL: a
 * `<script type="application/json" id="today-sids">` maps each sid the page can link
 * (calendar days with a page, parshiyos, named days, daily-learning sections) to
 * `[path, label_he, label_en]`. A sid not in the map is shown as text.
 *
 * Self-contained on purpose (no shared chunk) to stay inside its 1 KB budget.
 */
import type { LuachDay, Luach, Manifest, Sid } from '@tlt/data/types';

type Map_ = Record<Sid, [string, string | null, string | null]>;

export async function init(root: ParentNode): Promise<void> {
  const box = root.querySelector<HTMLElement>('[data-today]');
  if (!box || box.dataset['ready']) return;
  box.dataset['ready'] = '1';
  const he = document.documentElement.dataset['ui'] === 'he';
  const base = document.documentElement.dataset['data'] ?? '/data/v1/';
  const map = JSON.parse(document.getElementById('today-sids')?.textContent || '{}') as Map_;
  const get = async <T>(p: string) => (await fetch(base + p)).json() as Promise<T>;
  const d = new Date();
  const iso = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  let day: LuachDay | undefined;
  try {
    const m = await get<Manifest>('manifest.json');
    day = (await get<Luach>('calendar/luach.json?b=' + m.build)).days.find((x) => x.d === iso);
  } catch {
    return;
  }
  if (!day) return;

  const t = (en: string, h: string) => (he ? h : en);
  const link = (sid: Sid, label?: string): Node => {
    const e = map[sid];
    const text = label ?? (e && (he ? e[1] || e[2] : e[2] || e[1])) ?? sid;
    const a = document.createElement(e ? 'a' : 'span');
    if (e) a.setAttribute('href', e[0]);
    a.textContent = text;
    return a;
  };
  const row = (label: string, ...kids: (Node | string)[]) => {
    const p = document.createElement('p');
    p.append(label + ': ', ...kids);
    return p;
  };
  const list = (sids: Sid[]) => sids.flatMap((s, i) => (i ? [' – ', link(s)] : [link(s)]));
  const out = [row(t('Today', 'היום'), link(day.cal, he ? day.hd.he : day.hd.en), ...day.named.flatMap((s) => [' · ', link(s)]))];
  if (day.parsha.length) out.push(row(t('This week', 'השבוע'), ...list(day.parsha)));
  if (day.parsha_il.join() !== day.parsha.join() && day.parsha_il.length)
    out.push(row(t('In Israel', 'בארץ ישראל'), ...list(day.parsha_il)));
  const L = day.learning;
  for (const [k, en, h] of [['tanya', 'Tanya Yomi', 'תניא יומי'], ['rambam1', 'Rambam', 'רמב״ם']] as const) {
    const r = L[k];
    if (r) out.push(row(t(en, h), r.sids[0] ? link(r.sids[0], he ? r.label.he : r.label.en) : he ? r.label.he : r.label.en));
  }
  const body = box.querySelector('[data-today-body]') ?? box;
  body.replaceChildren(...out);
}
