/**
 * hemshechim's home: resume first (the framework's "continue listening" block, set large),
 * then the dark hero with the two doors, then the teachers' courses of each hemshech by hours.
 * params: { teachers?: 6 }  courses per hemshech in the teachers block
 */
import { esc, type ModuleDef } from '../../../build/context';
import { num } from '../../../framework/shared/format';
import { numParam } from '../../../framework/modules/util';
import { allHemshechim, courseTitle, hasPage, hoursHtml, placed } from './order';
import { scopeLabel } from '../../_lib/headline';

const home: ModuleDef = {
  name: 'site:home',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(_page, route, ctx) {
    const nTeachers = numParam(route.params ?? {}, 'teachers', 6);
    const hs = allHemshechim(ctx).map((h) => placed(ctx, h.key));
    const cont = `<section class="ms-continue hm-continue" data-ms-continue hidden><h2>${ctx.t('continueListening')}</h2><ul class="ms-list" data-ms-list></ul></section>`;
    const allSecs = ctx.rows.reduce((s, r) => s + (r.duration_s ?? 0), 0);
    const doors = hs.map((p) => {
      const secs = p.rows.reduce((s, r) => s + (r.duration_s ?? 0), 0);
      const teachers = new Set(p.rows.map((r) => r.speaker_id).filter((x) => x !== null)).size;
      return `<li><a class="ms-door hm-door" href="${esc(`${ctx.base}/${p.h.key}/`)}"><span class="ms-door-t">${ctx.b(p.h.name)}</span>`
        + `<span class="ms-door-sub" lang="he" dir="rtl">${esc(p.h.years.he)}</span>`
        + `<span class="hm-door-h">${hoursHtml(secs)}</span>`
        + `<span class="ms-door-n">${num(p.h.maamarim.length)} <span class="ui-en">maamarim</span><span class="ui-he" lang="he" dir="rtl">מאמרים</span> · ${num(p.rows.length)} <span class="ui-en">recordings</span><span class="ui-he" lang="he" dir="rtl">שיעורים</span> · ${num(teachers)} <span class="ui-en">teachers</span><span class="ui-he" lang="he" dir="rtl">מגידי שיעור</span></span></a></li>`;
    }).join('');
    const hero = `<header class="ms-hero hm-hero wa-dark"><h1>${ctx.b(ctx.site.name)}</h1><p class="ms-tagline">${ctx.b(ctx.site.tagline)}</p><p class="hm-scope">${scopeLabel(ctx)}</p><p class="hm-hero-h">${hoursHtml(allSecs)} <span class="hm-hero-sub">${num(ctx.rows.length)} <span class="ui-en">recordings</span><span class="ui-he" lang="he" dir="rtl">שיעורים</span> · ${num(ctx.stats(ctx.rows).speakers)} <span class="ui-en">teachers</span><span class="ui-he" lang="he" dir="rtl">מגידי שיעור</span></span></p><nav class="ms-doors hm-doors"><ul>${doors}</ul></nav></header>`;
    const teachers = hs.map((p) => {
      const items = p.courses.filter(hasPage).slice(0, nTeachers).map((c) => {
        const far = c.reach.size ? Math.max(...c.reach) + 1 : 0;
        return `<li><a href="${esc(`${ctx.base}/${p.h.key}/course/${encodeURIComponent(c.id)}/`)}"><span class="hm-t-name">${courseTitle(ctx, c)}</span><span class="hm-t-h">${hoursHtml(c.seconds)}</span><span class="hm-t-reach"><span class="ui-en">to maamar ${far} of ${p.h.maamarim.length}</span><span class="ui-he" lang="he" dir="rtl">עד מאמר ${far} מתוך ${p.h.maamarim.length}</span></span></a></li>`;
      }).join('');
      const more = `<a class="ms-more" href="${esc(`${ctx.base}/${p.h.key}/#hm-reach`)}">${ctx.t('all')} →</a>`;
      return `<section class="hm-teachers"><h2>${ctx.b(p.h.name)} <span class="hm-h2-sub"><span class="ui-en">the longest courses</span><span class="ui-he" lang="he" dir="rtl">הקורסים הארוכים</span></span> ${more}</h2><ul>${items}</ul></section>`;
    }).join('');
    return `${cont}${hero}<div class="hm-teachers-wrap">${teachers}</div>`;
  },
};
export default home;
