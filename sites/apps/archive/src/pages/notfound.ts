/**
 * `/404` (`404.html`, served by Workers assets for any missing path: `not_found_handling: "404-page"`). A1.
 */
import { definePage } from '../build/contract';
import { S } from '../build/strings';

export default definePage<null>({
  routes: () => [{ path: '/404', data: null, sitemap: false }],
  render: (route, _model, ctx) =>
    ctx.layout({
      title: 'Not found',
      path: route.path,
      noindex: true,
      bodyClass: 'page-404',
      main:
        `<h1>${ctx.ui('Page not found', 'הדף לא נמצא')}</h1>` +
        `<p>${ctx.ui('There is no page at this address. Try the search, or one of the ways in:', 'אין דף בכתובת זו. נסו את החיפוש, או אחת מדרכי הכניסה:')}</p>` +
        `<form class="tlt-search" action="/search" method="get" role="search"><label for="nf-q">${ctx.ui(...S.searchPlaceholder)}</label> <input id="nf-q" type="search" name="q" dir="auto"> <button type="submit">${ctx.ui(...S.search)}</button></form>` +
        `<ul><li><a href="/">${ctx.ui(...S.home)}</a></li><li><a href="/speakers">${ctx.ui(...S.speakers)}</a></li><li><a href="/seforim">${ctx.ui(...S.seforim)}</a></li><li><a href="/calendar">${ctx.ui(...S.calendar)}</a></li><li><a href="/series">${ctx.ui(...S.series)}</a></li></ul>`,
    }),
});
