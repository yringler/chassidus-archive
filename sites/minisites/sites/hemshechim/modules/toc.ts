/**
 * hemshechim's toc: one hemshech as a route down the page. Each stop is a maamar in the
 * draft order of the data's hemshechim.json, with its occasion and year, the recordings and hours on it,
 * and the teachers whose courses reach it. Stops the visitor has heard something on turn gold
 * (hidden `.ms-row` markers that the framework marks heard), the one playing gets a marker.
 * Above the route: how far each teacher's recordings reach.
 * params: { hemshech: "samach-vav" | "ayin-beis" }
 */
import { esc, pageHead, type ModuleDef, type SiteCtx } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { hebYear, need, sections, type Sec } from '../../../framework/modules/util';
import { courseTitle, hasPage, hoursHtml, markers, OTHER_KEY, placed, whenHtml, type Course, type Placed } from './order';
import { withStories } from '../../_lib/stories';

function maamarHref(ctx: SiteCtx, h: string, key: string): string {
  return `${ctx.base}/${h}/m/${encodeURIComponent(key)}/`;
}
function courseHref(ctx: SiteCtx, h: string, id: string): string {
  return `${ctx.base}/${h}/course/${encodeURIComponent(id)}/`;
}

/** Short teacher tag: the speaker's name (one language per chrome). */
function teacherTag(ctx: SiteCtx, h: string, c: Course, n: number): string {
  // A run of chips on one line: role=list / listitem keeps them a list for screen readers.
  if (!hasPage(c)) return `<span class="hm-tag" role="listitem"><span>${ctx.speakerHtml(c.speaker)}</span></span>`;
  return `<span class="hm-tag" role="listitem"><a href="${esc(courseHref(ctx, h, c.id))}" title="${esc(String(n))}">${ctx.speakerHtml(c.speaker)}</a></span>`;
}

export function reachTable(ctx: SiteCtx, p: Placed): string {
  const total = p.h.maamarim.length;
  const items = p.courses.filter(hasPage).map((c) => {
    const far = c.reach.size ? Math.max(...c.reach) + 1 : 0;
    const pct = total ? Math.round((far / total) * 100) : 0;
    const farM = far ? p.h.maamarim[far - 1] : undefined;
    const farLabel = farM ? `<span class="hm-reach-to" lang="he" dir="rtl">${esc(farM.he)}</span>` : '';
    return `<li><a href="${esc(courseHref(ctx, p.h.key, c.id))}"><span class="hm-reach-t">${courseTitle(ctx, c)}</span>`
      + `<span class="hm-reach-bar" style="--p:${pct}%" aria-hidden="true"><span></span></span>`
      + `<span class="hm-reach-n"><span class="ui-en">${num(c.reach.size)} of ${total} maamarim, to no. ${far}</span><span class="ui-he" lang="he" dir="rtl">${num(c.reach.size)} מתוך ${total} מאמרים, עד מס׳ ${far}</span> ${farLabel}</span>`
      + `${hoursHtml(c.seconds)}</a></li>`;
  });
  return items.length
    ? `<details class="hm-reach" id="hm-reach"><summary><span class="ui-en">How far each teacher goes</span><span class="ui-he" lang="he" dir="rtl">עד היכן מגיע כל מגיד שיעור</span> <span class="ms-n">${num(items.length)}</span></summary><ul>${items.join('')}</ul></details>`
    : '';
}

const toc: ModuleDef = {
  name: 'site:toc',
  pages(route, ctx) {
    const key = need(route.params ?? {}, 'hemshech', 'site:toc');
    const p = placed(ctx, key);
    return [{ path: route.path, vars: {}, title: route.title ?? p.h.name }];
  },
  render(_page, route, ctx) {
    const key = need(route.params ?? {}, 'hemshech', 'site:toc');
    const p = placed(ctx, key);
    const yearOf: (number | null)[] = p.h.maamarim.map((m) => m.year ?? null);
    const stops = p.h.maamarim.map((m, i) => {
      const rows = p.byMaamar[i] ?? [];
      const secs = rows.reduce((s, r) => s + (r.duration_s ?? 0), 0);
      // One tag per teacher: his course with the most recordings on this maamar.
      const best = new Map<number | null, [Course, number]>();
      for (const c of p.courses) {
        if (!c.reach.has(i)) continue;
        const n = c.rows.filter((r) => p.idx.get(r.id) === i).length;
        const cur = best.get(c.speaker);
        if (!cur || n > cur[1] || (n === cur[1] && hasPage(c) && !hasPage(cur[0]))) best.set(c.speaker, [c, n]);
      }
      const teachers = [...best.values()];
      const tags = teachers.length ? `<span class="hm-tags" role="list" aria-label="teachers">${teachers.map(([c, n]) => teacherTag(ctx, key, c, n)).join('')}</span>` : '';
      const name = `<span class="hm-stop-t" lang="he" dir="rtl">${esc(m.he)}</span>`;
      const head = rows.length ? `<a class="hm-stop-a" href="${esc(maamarHref(ctx, key, m.key))}">${name}</a>` : name;
      const meta = rows.length
        ? `<span class="hm-stop-n">${num(rows.length)} <span class="ui-en">${rows.length === 1 ? 'recording' : 'recordings'}</span><span class="ui-he" lang="he" dir="rtl">שיעורים</span> · ${hoursHtml(secs)}</span>`
        : `<span class="hm-stop-n ms-empty">${ctx.t('missing')}</span>`;
      const flag = m.uncertain ? ` <span class="hm-q" title="${esc(m.uncertain)}"><span class="ui-en">order to check</span><span class="ui-he" lang="he" dir="rtl">לבדיקה</span></span>` : '';
      return `<li class="hm-stop${rows.length ? '' : ' is-empty'}" id="m-${esc(m.key)}"><span class="hm-dot" aria-hidden="true"></span><span class="hm-no">${i + 1}</span><div class="hm-stop-b">${head}<span class="hm-when">${whenHtml(m)}${flag}</span>${meta}${tags}</div>${markers(rows)}</li>`;
    });
    if (p.other.length) {
      const secs = p.other.reduce((s, r) => s + (r.duration_s ?? 0), 0);
      stops.push(`<li class="hm-stop hm-stop-other"><span class="hm-dot" aria-hidden="true"></span><span class="hm-no">·</span><div class="hm-stop-b"><a class="hm-stop-a" href="${esc(maamarHref(ctx, key, OTHER_KEY))}"><span class="ui-en">Other classes on the hemshech</span><span class="ui-he" lang="he" dir="rtl">שיעורים נוספים על ההמשך</span></a><span class="hm-when"><span class="ui-en">summaries and classes not yet placed on a maamar</span><span class="ui-he" lang="he" dir="rtl">סיכומים ושיעורים שעדיין לא שובצו במאמר</span></span><span class="hm-stop-n">${num(p.other.length)} · ${hoursHtml(secs)}</span></div>${markers(p.other)}</li>`);
    }
    const all = p.rows.reduce((s, r) => s + (r.duration_s ?? 0), 0);
    const sub = `<span lang="he" dir="rtl">${esc(p.h.years.he)}</span> · ${num(p.h.maamarim.length)} <span class="ui-en">maamarim</span><span class="ui-he" lang="he" dir="rtl">מאמרים</span> · ${ctx.statsHtml(p.rows, true)}`;
    const note = `<p class="hm-note"><span class="ui-en">The order of the maamarim is a draft, built from the years, occasions and teachers' numbering in the data; it awaits checking against the printed table of contents.</span><span class="ui-he" lang="he" dir="rtl">סדר המאמרים הוא טיוטה, לפי השנים, הזמנים והמספור של מגידי השיעור שבנתונים; טרם נבדק מול תוכן העניינים שבדפוס.</span></p>`;
    // Over 20 stops the route is cut at its years (runs of one year, in route order): closed groups
    // with an index, so the page opens on the hemshech's shape rather than 40 screens of stops.
    let routeHtml = `<ol class="hm-route">${stops.join('')}</ol>`;
    if (stops.length > 20) {
      const runs: { y: number | null; from: number; to: number }[] = [];
      stops.forEach((_, i) => {
        const y = i < yearOf.length ? yearOf[i]! : null;
        const last = runs[runs.length - 1];
        if (last && last.y === y) last.to = i;
        else runs.push({ y, from: i, to: i });
      });
      if (runs.length >= 2 && runs.length <= 12) {
        const secs: Sec[] = runs.map((r) => {
          // the count is the group's recordings (what its rows are), the label gives its maamarim
          let n = 0;
          for (let i = r.from; i <= r.to; i++) n += i < p.h.maamarim.length ? (p.byMaamar[i] ?? []).length : p.other.length;
          const nums = `${r.from + 1}–${r.to + 1}`;
          const label = r.y !== null
            ? `<span class="ui-en">${r.y}</span><span class="ui-he" lang="he" dir="rtl">${hebYear(r.y)}</span> · ${nums}`
            : r.from >= p.h.maamarim.length ? `<span class="ui-en">Other classes</span><span class="ui-he" lang="he" dir="rtl">שיעורים נוספים</span>` : `<span class="ui-en">No year</span><span class="ui-he" lang="he" dir="rtl">ללא שנה</span> · ${nums}`;
          return { id: `y-${r.y ?? 'x'}-${r.from + 1}`, label, count: n, body: `<ol class="hm-route" start="${r.from + 1}">${stops.slice(r.from, r.to + 1).join('')}</ol>` };
        });
        routeHtml = sections(ctx, secs, { index: 'list' });
      }
    }
    return `${pageHead(ctx, ctx.b(p.h.name), sub)}<p class="hm-total">${hoursHtml(all)}</p>${reachTable(ctx, p)}<section class="hm-route-wrap"><h2><span class="ui-en">The maamarim, in order</span><span class="ui-he" lang="he" dir="rtl">המאמרים לפי הסדר</span></h2>${routeHtml}${note}</section>`;
  },
};
export default withStories(toc, (route) => ({ 'samach-vav': 'work:hemshech_samach_vav', 'ayin-beis': 'work:hemshech_ayin_beis' } as Record<string, string>)[String(route.params?.['hemshech'] ?? '')] ?? null);
