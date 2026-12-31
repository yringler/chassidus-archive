/**
 * `/search`: the shell A3's search.js fills (concept-static.md#search). A2.
 * `[data-search-page]` is where the script renders the form and results; without JavaScript
 * the `[data-search-fallback]` block shows a plain form and the six ways in.
 */
import { definePage } from '../build/contract';
import { S } from '../build/strings';
import { notesOff } from './a2/notes';

const ENTRIES = [
  ['speakers', '/speakers'],
  ['seforim', '/seforim'],
  ['calendar', '/calendar'],
  ['topics', '/topics'],
  ['series', '/series'],
  ['sources', '/sources'],
] as const;

export default definePage<null>({
  routes: () => [{ path: '/search', data: null }],
  render: (route, model, ctx) => {
    const main =
      `<h1>${ctx.ui(...S.search)}</h1>` +
      `<div data-search-page></div>` +
      (model.rows.some((r) => r.transcript)
        ? `<div data-inside="${ctx.esc(`https://${model.site.sites.explore.host}/notes/v1/`)}"${model.site.search ? ` data-near="${ctx.esc(`https://${model.site.search.host}`)}"` : ''} data-build="${ctx.esc(model.manifest.build)}" data-ai-part hidden></div>${notesOff(ctx, ' hidden')}`
        : '') +
      `<div data-search-fallback>` +
      `<p>${ctx.ui(
        'Search needs JavaScript. Without it, browse the archive from one of these:',
        'החיפוש דורש JavaScript. בלעדיו אפשר לעיין בארכיון מכאן:',
      )}</p>` +
      `<ul class="entry">${ENTRIES.map(([k, h]) => `<li class="tlt-card"><h2><a href="${h}">${ctx.ui(...S[k])}</a></h2></li>`).join('')}</ul>` +
      `</div>`;
    return ctx.layout({
      title: 'Search',
      path: route.path,
      main,
      crumbs: [{ label: ctx.ui(...S.search), name: S.search[0] }],
      description: `Search ${model.manifest.counts.recordings} recorded shiurim in Chassidus.`,
      explore: '/browse',
      noindex: true,
      bodyClass: 'page-search',
    });
  },
});
