/**
 * geula `site:maamarim` (/maamarim/): the maamarim on Geula and Moshiach (geula.md: "the 68
 * maamarim; each links to `maamarim`"). One entry per distinct `piece_sid` in the selection, by
 * year, with how many classes on it are here, who teaches them, and a link to the maamar's page
 * on the `maamarim` site (`/maamarim/m/<first 10 hex of sha256(piece_sid)>/`, its own key rule;
 * `piece:none:…` rows have no page there and get no link).
 */
import { createHash } from 'node:crypto';
import type { RecordingDetail } from '@tlt/data/types';
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { hebYear } from '../../../framework/modules/course/index';
import { bySpeaker, onMaamarimSite } from '../../../framework/modules/util';

export const maamarKey = (sid: string) => createHash('sha256').update(sid).digest('hex').slice(0, 10);

const maamarim: ModuleDef = {
  name: 'site:maamarim',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(page, _route, ctx) {
    const m = new Map<string, RecordingDetail[]>();
    for (const r of ctx.rows) if (r.piece_sid) m.set(r.piece_sid, [...(m.get(r.piece_sid) ?? []), r]);
    const items = [...m.entries()].map(([sid, rows]) => ({ sid, rows, p: ctx.model.pieces.get(sid) }))
      .sort((a, b) => (a.p?.year ?? 1e5) - (b.p?.year ?? 1e5) || b.rows.length - a.rows.length);
    const li = items.map(({ sid, rows, p }) => {
      const label = p?.label_he ?? ctx.subject(sid)?.label_he ?? sid;
      const y = p?.year ? `<span class="mm-year"><span class="ui-en">${p.year}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(p.year)}</span></span>` : '<span class="mm-year"></span>';
      const owner = p?.owner ? `<span class="mm-owner">${ctx.subjectHtml(p.owner)}</span>` : '<span class="mm-owner"></span>';
      const who = bySpeaker(rows).map(([id]) => ctx.speakerHtml(id)).join(', ');
      const link = !onMaamarimSite(ctx, sid) ? '<span class="mm-out"></span>' : `<a class="mm-out" href="/maamarim/m/${maamarKey(sid)}/"><span class="ui-en">Every class on it</span><span class="ui-he" lang="he" dir="rtl">כל השיעורים עליו</span> <span class="arr" aria-hidden="true">→</span></a>`;
      return `<li class="mm"><span class="mm-t" lang="he" dir="rtl">${esc(label)}</span>${y}${owner}<span class="mm-meta"><span class="ms-n">${num(rows.length)}</span> ${ctx.t('recordings')} · ${who}</span>${link}</li>`;
    });
    const intro = `<p class="page-intro"><span class="ui-en">Maamarim that speak of the Redemption, from the earliest year to the latest. The link opens the maamar on the Maamarim site, with every class on it.</span><span class="ui-he" lang="he" dir="rtl">מאמרים העוסקים בגאולה, לפי שנה. הקישור פותח את המאמר באתר המאמרים, עם כל השיעורים עליו.</span></p>`;
    return `<div class="horizon" aria-hidden="true"></div>${pageHead(ctx, ctx.b(page.title), `${num(items.length)} <span class="ui-en">maamarim</span><span class="ui-he" lang="he" dir="rtl">מאמרים</span>`)}${intro}<ul class="mm-list">${li.join('')}</ul>`;
  },
};
export default maamarim;
