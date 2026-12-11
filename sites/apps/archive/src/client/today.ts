/**
 * today.js (concept-static.md, Home "This week" and "Today"): fills the home page's
 * `[data-today]` block from `calendar/luach.json` for the reader's local date. Without it the
 * block keeps the plain links the page was built with.
 *
 * Paths and labels come from the page itself, so the script never guesses a URL: a
 * `<script type="application/json" id="today-sids">` maps each sid the page can link
 * (calendar days with a page, parshiyos, named days, daily-learning sections) to
 * `[path, label_he, label_en, recordings]`. A sid not in the map is shown as text.
 *
 * Tanya (pipeline d1-10, `learning.tanya.portion`): today's portion, linked to its entry on the
 * chapter page (`#ty-<tyid>`) with the count of its own classes (`portion.r`), then each chapter it
 * is part of (`portion.chapters`, with `part`), linked to the chapter page with that page's count:
 * the whole chapter, a superset of the portion. Without `portion`, one row as before.
 *
 * Self-contained on purpose (no shared chunk) to stay inside its 1.2 KB budget (client/test/size.test.ts);
 * the Tanya rows' words come from the page (`#today-l`).
 */
import type { LuachDay, Luach, Manifest, Sid, TanyaPart } from '@tlt/data/types';

type Map_ = Record<Sid, [string, string | null, string | null, number]>;

/** The Tanya rows' words in the interface language, from the page (`#today-l`, pages/home.ts): kept out of the script's budget. */
type Words = Record<'p' | 'c' | 'w' | 'a' | TanyaPart, string>;

export async function init(root: ParentNode): Promise<void> {
  const box = root.querySelector<HTMLElement>('[data-today]');
  if (!box || box.dataset['ready']) return;
  box.dataset['ready'] = '1';
  const he = document.documentElement.dataset['ui'] === 'he';
  const base = document.documentElement.dataset['data'] ?? '/data/v1/';
  const json = (id: string) => JSON.parse(document.getElementById(id)?.textContent || '{}');
  const map = json('today-sids') as Map_;
  const W = (json('today-l') as Record<'en' | 'he', Words>)[he ? 'he' : 'en'];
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
    a.dir = 'auto'; // isolated: a Hebrew label keeps its order in the English interface
    a.textContent = text;
    return a;
  };
  const row = (label: string, ...kids: (Node | string)[]) => {
    const p = document.createElement('p');
    p.append(label + ': ', ...kids);
    return p;
  };
  const list = (sids: Sid[]) => sids.flatMap((s, i) => (i ? [' – ', link(s)] : [link(s)]));
  // Every named day (the luach's `events`: Rosh Chodesh and Chanukah on 30 Kislev), linked when the archive has its page;
  // builds without `events` give the named-day sids.
  const ev = day.events
    ? day.events
        // Israeli modern days by hebcal's flag (`kinds`), Chag HaBanot by hebcal's event id.
        .filter((e) => e.only !== 'israel' && !e.kinds?.includes('MODERN_HOLIDAY') && e.desc !== 'Chag HaBanot')
        .map((e) => link(e.sid ?? '', e.day ? t('Chanukah, day ', 'חנוכה, יום ') + e.day : he ? e.he : e.desc))
    : day.named.map((s) => link(s));
  const out = [row(t('Today', 'היום'), link(day.cal, he ? day.hd.he : day.hd.en), ...ev.flatMap((x) => [' · ', x]))];
  if (day.parsha.length) out.push(row(t('This week', 'השבוע'), ...list(day.parsha)));
  if (day.parsha_il.join() !== day.parsha.join() && day.parsha_il.length)
    out.push(row(t('In Israel', 'בארץ ישראל'), ...list(day.parsha_il)));
  const L = day.learning;
  const T = L.tanya;
  const R = L.rambam1;
  const P = T?.portion;
  const ch = (P && W && P.chapters.filter((c) => c.sid && map[c.sid])) || [];
  if (T) {
    const l = (T.brief ?? T.label)[he ? 'he' : 'en'];
    if (ch[0]) {
      // Today's portion: its own classes, on the chapter page's entry for it (`#ty-<tyid>`) …
      const a = link(ch[0].sid!, l) as HTMLAnchorElement;
      a.href += '#ty-' + P!.tyid;
      out.push(row(W.p, a, ` (${P!.r.length} ${W.c})`));
      // … then every chapter it is part of: each whole chapter, with its page's count.
      for (const c of ch) out.push(row(W.w, W[c.part] + ' ', link(c.sid!), ` (${map[c.sid!]![3]} ${W.a})`));
    } else out.push(row(t('Tanya Yomi', 'תניא יומי'), T.sids[0] ? link(T.sids[0], l) : l));
  }
  // The Rambam by its Hebrew halachos name in both languages ("הלכות שחיטה פרק יג", not hebcal's "Ritual Slaughter 13").
  if (R) {
    const l = R.halachos?.length ? R.halachos.map((x) => x.label_he).join(', ') : R.label.he;
    out.push(row(t('Rambam', 'רמב״ם'), R.sids[0] ? link(R.sids[0], l) : l));
  }
  const body = box.querySelector('[data-today-body]') ?? box;
  body.replaceChildren(...out);
}
