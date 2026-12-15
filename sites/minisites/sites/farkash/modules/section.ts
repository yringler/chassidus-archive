/**
 * Tanya chapter pages: reb-yoel's single-teacher `section` (classes kept together, cleaned
 * series headings), with a link to the same chapter in the sister site `tanya`, where every
 * teacher's classes on it are (`sister`: an absolute path pattern, `:n` = the section's key).
 * params: those of `section`, and sister?: "/tanya/likkutei-amarim/:n/"
 */
import { afterPageHead, esc, type ModuleDef } from '../../../build/context';
import rySection from '../../reb-yoel/modules/section';
import { params } from './lib';

const section: ModuleDef = {
  name: 'site:section',
  pages: (route, ctx) => rySection.pages(route, ctx),
  render(page, route, ctx) {
    const html = rySection.render(page, route, ctx);
    const pat = params(route)['sister'];
    const sid = (page.data as { sid?: string } | undefined)?.sid;
    if (typeof pat !== 'string' || !sid) return html;
    const href = pat.replace(':n', encodeURIComponent(ctx.sectionKey(sid)));
    return afterPageHead(html, `<p class="fk-links"><a class="fk-sister" href="${esc(href)}">${ctx.b({ en: 'This chapter with every teacher, in the Tanya collection', he: 'פרק זה אצל כל מגידי השיעור, באוסף התניא' })} <span class="ms-arr" aria-hidden="true">→</span></a></p>`);
  },
};
export default section;
