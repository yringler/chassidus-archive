/**
 * english `site:glossary` (/glossary/): the words a newcomer hears in these classes, two lines
 * each, from glossary.json (draft, for owner review). Each term has an anchor (`#maamar`) that
 * the pop-up definitions on other pages link to.
 */
import { esc, pageHead, type ModuleDef } from '../../../build/context';
import { glossary } from './lib';

/** Sort key: the English word without "the" and diacritics. */
const key = (s: string) => s.replace(/^the /i, '').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();

const page: ModuleDef = {
  name: 'site:glossary',
  pages(route, ctx) {
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name }];
  },
  render(pg, _route, ctx) {
    const terms = [...glossary()].sort((a, b) => key(a.en).localeCompare(key(b.en)));
    const letters = [...new Set(terms.map((t) => key(t.en)[0]?.toUpperCase() ?? ''))];
    const jump = `<nav class="gl-jump" aria-label="letters"><ul>${letters.map((l) => `<li><a href="#letter-${l}">${l}</a></li>`).join('')}</ul></nav>`;
    const groups = letters.map((l) => {
      const dl = terms.filter((t) => (key(t.en)[0]?.toUpperCase() ?? '') === l)
        .map((t) => `<div class="gl-entry" id="${esc(t.id)}"><dt><dfn lang="en">${esc(t.en)}</dfn> <span class="gl-he" lang="he" dir="rtl">${esc(t.he)}</span></dt><dd lang="en" dir="ltr">${esc(t.def)}</dd></div>`).join('');
      return `<section class="gl-section" aria-labelledby="letter-${l}"><h2 class="gl-letter" id="letter-${l}">${l}</h2><dl class="gl-list">${dl}</dl></section>`;
    });
    const intro = `<p class="page-intro"><span class="ui-en">Classes in Chassidus use many Hebrew and Yiddish words. Here are the ones you will hear most, each in a sentence or two. You don't need to learn them first: just look one up when you hear it.</span><span class="ui-he" lang="he" dir="rtl">בשיעורי חסידות באנגלית משתמשים במילים רבות בעברית וביידיש. כאן ההסברים (באנגלית) למילים השכיחות.</span></p>`;
    return `${pageHead(ctx, ctx.b(pg.title))}${intro}${jump}${groups.join('')}`;
  },
};
export default page;
