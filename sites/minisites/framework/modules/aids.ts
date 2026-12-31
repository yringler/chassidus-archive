/**
 * What there is to help with the subject of a page (docs/ai-notes-ux.md "Links where the subject is"): plain rows under the
 * title and counts of a chapter's or maamar's page, to its text, its study guide and its teachers side by side. Which there
 * are, where they are and what they say is the data's (`aids.json`, packages/data/src/aids.ts); nothing is worked out here.
 * No aids, or a build of the data without them: nothing.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AIDS_FILE, type Aid, type Aids } from '@tlt/data/types';
import { NOTES_WORDS } from '@tlt/ui/notes';
import { bi, esc, type SiteCtx } from '../../build/context';

const loaded = new WeakMap<object, Aids | null>();

/** The data build's aids, read once for all the sites; null when it wrote none. */
export function aidsOf(ctx: SiteCtx): Aids | null {
  let a = loaded.get(ctx.model);
  if (a === undefined) {
    const f = join(ctx.model.dir, AIDS_FILE);
    a = existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Aids) : null;
    loaded.set(ctx.model, a);
  }
  return a;
}

/** "AI", read out as "Written by AI". */
export const AI_TAG = `<span class="ms-aid-ai" aria-hidden="true">AI</span><span class="ms-vh">${bi(...NOTES_WORDS.ai)}</span>`;

/** The site that has the teachers side by side, and its name for a link on a teacher's own site. */
const MAAMARIM = '/maamarim/';
const IN_MAAMARIM = [', in Maamarim', ', באוסף המאמרים'] as const;

const CSS = '.ms-aids{list-style:none;margin:0 0 var(--wa-space-s);padding:0;max-inline-size:46rem;border-block-start:1px solid var(--wa-color-surface-border)}'
  + '.ms-aids>li{margin:0;border-block-end:1px solid var(--wa-color-surface-border)}'
  + '.ms-aids a{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;align-content:center;column-gap:.75rem;min-block-size:44px;padding-block:.35rem;color:inherit;text-decoration:none;text-align:start}'
  + '.ms-aids a::after{content:"›";grid-area:1/2/span 2;font-size:1.4em;line-height:1;color:var(--wa-color-text-quiet)}[dir=rtl] .ms-aids a::after{scale:-1 1}'
  + '.ms-aid-n{grid-column:1;font-weight:700;color:var(--wa-color-text-link)}.ms-aids a:hover .ms-aid-n{text-decoration:underline}'
  + '.ms-aid-l{grid-column:1;font-size:var(--wa-font-size-s);line-height:1.35;color:var(--wa-color-text-quiet)}'
  + '.ms-aid-ai{display:inline-block;margin-inline-start:.5em;padding:0 .4em;border:1px solid currentColor;border-radius:4px;font-size:.72em;font-weight:600;line-height:1.5;vertical-align:.1em}'
  + '@media(max-width:40rem){.ms-aid-w{display:none}}';

/** An aid and, on a page of many subjects, the name of the one it is for. */
export interface AidOf { aid: Aid; of?: readonly [string, string] }

export function aidRows(ctx: SiteCtx, aids: readonly AidOf[]): string {
  if (!aids.length) return '';
  const row = ({ aid: a, of }: AidOf): string => {
    const away = ctx.base !== '/maamarim' && a.href.startsWith(MAAMARIM);
    const name = bi(`${a.name[0]}${of ? `: ${of[0]}` : ''}${away ? IN_MAAMARIM[0] : ''}`, `${a.name[1]}${of ? `: ${of[1]}` : ''}${away ? IN_MAAMARIM[1] : ''}`);
    // The text is the sefer's own, so it has no tag, and its line, which says what the page does, stays on a phone. So does
    // the line of a guide on another teacher's page, or beside another guide: it says whose guide it is.
    const keep = a.kind === 'text' || (a.kind === 'guide' && ((ctx.site.group === 'voices' && !a.href.startsWith(`${ctx.base}/`)) || aids.filter((x) => x.aid.kind === 'guide' && x.of?.[0] === of?.[0]).length > 1));
    return `<li><a href="${esc(a.href)}"><span class="ms-aid-n">${name}${a.kind === 'text' ? '' : AI_TAG}</span><span class="ms-aid-l${keep ? '' : ' ms-aid-w'}">${bi(a.line[0], a.line[1])}</span></a></li>`;
  };
  return `<style>${CSS}</style><ul class="ms-aids">${aids.map(row).join('')}</ul>`;
}

/** The rows for a subject: a chapter's `sec:` sid, or a maamar's `piece:` sid. */
export function subjectAids(ctx: SiteCtx, sid: string): string {
  return aidRows(ctx, (aidsOf(ctx)?.subjects[sid] ?? []).map((aid) => ({ aid })));
}

/** A page with the rows of its subject under its head. */
export function withAids(ctx: SiteCtx, sid: string | null | undefined, html: string): string {
  const rows = sid ? subjectAids(ctx, sid) : '';
  if (!rows) return html;
  const at = html.indexOf('</header>');
  return at < 0 ? rows + html : `${html.slice(0, at + 9)}${rows}${html.slice(at + 9)}`;
}
