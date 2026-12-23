/**
 * The study aids of a page's subject (docs/ai-notes-ux.md, E): follow along in the text, the study guide, teachers side by
 * side. Plain rows that lead to the collections. The data build decides what is there and in which order (`aids.json`).
 */
import type { Aid } from '@tlt/data/types';
import type { Ctx, Model } from '../../build/contract';

export function aidRows(ctx: Ctx, model: Model, aids: readonly Aid[] | undefined): string {
  if (!aids?.length) return '';
  const row = (a: Aid): string => {
    const text = a.kind === 'text';
    // The text is the sefer's own, so it has no AI tag.
    const tag = text ? '' : `<small class="cn-ai">AI</small> `;
    return `<li><a href="https://${model.site.sites.mini.host}${ctx.esc(a.href)}"><span class="aid-n">${tag}${ctx.ui(ctx.esc(a.name[0]), ctx.esc(a.name[1]))}</span><span class="aid-l${text ? '' : ' aid-w'}">${ctx.ui(ctx.esc(a.line[0]), ctx.esc(a.line[1]))}</span></a></li>`;
  };
  return `<ul class="aids">${aids.map(row).join('')}</ul>`;
}
