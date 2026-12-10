/**
 * prose: a Markdown page from the site's content/ folder.
 * params: { file: "about" } → content/about.en.md and content/about.he.md (either may be missing).
 *         progress_file?: false   adds the progress-file box (save / load the visitor's heard set)
 * Content is written by the site's authors (trusted); data strings never reach this module.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { marked } from 'marked';
import type { ModuleDef, SiteCtx } from '../../../build/context';
import { need, progressIoHtml } from '../util';

function md(file: string): string | null {
  return existsSync(file) ? (marked.parse(readFileSync(file, 'utf8'), { async: false }) as string) : null;
}

const prose: ModuleDef = {
  name: 'prose',
  pages(route, ctx) {
    const file = need(route.params ?? {}, 'file', 'prose');
    if (!/^[a-z0-9-]+$/.test(file)) throw new Error(`module prose: params.file "${file}" must be a bare name`);
    return [{ path: route.path, vars: {}, title: route.title ?? ctx.site.name, data: file }];
  },
  render(page, route, ctx) {
    const io = (route.params ?? {})['progress_file'] === true ? progressIoHtml(ctx) : '';
    return proseHtml(page.data as string, ctx) + io;
  },
};

function proseHtml(file: string, ctx: SiteCtx): string {
    const en = md(join(ctx.contentDir, `${file}.en.md`));
    const he = md(join(ctx.contentDir, `${file}.he.md`));
    if (!en && !he) throw new Error(`module prose: neither ${file}.en.md nor ${file}.he.md in ${ctx.contentDir}`);
    if (en && he) return `<article class="ms-prose ui-en">${en}</article><article class="ms-prose ui-he" lang="he" dir="rtl">${he}</article>`;
    return en ? `<article class="ms-prose">${en}</article>` : `<article class="ms-prose" lang="he" dir="rtl">${he}</article>`;
}
export default prose;
