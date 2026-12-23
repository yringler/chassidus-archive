/**
 * `sitemap.xml` and `robots.txt` of the collections' host: every built page that has something of its own, so the study
 * guides, the Tanya texts and the pages of single works can be found by a search engine. Left out: pages marked `noindex`, the
 * sheets for printing, and folders of data (`_…`). Under the 50,000 addresses a sitemap may hold; past that the build stops.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MOST = 50_000;

export function builtPages(out: string): string[] {
  const pages: string[] = [];
  const walk = (dir: string, path: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!e.name.startsWith('_') && e.name !== 'print') walk(join(dir, e.name), `${path}${encodeURIComponent(e.name)}/`);
      } else if (e.name === 'index.html') {
        const html = readFileSync(join(dir, e.name), 'utf8');
        if (!/<meta name="robots" content="noindex/.test(html.slice(0, html.indexOf('</head>')))) pages.push(path);
      }
    }
  };
  walk(out, '/');
  return pages.sort();
}

export function writeSitemap(out: string, host: string): number {
  const pages = builtPages(out);
  if (pages.length > MOST) throw new Error(`_index: ${pages.length} pages are too many for one sitemap: split it, as apps/archive/src/build/site-files.ts does`);
  writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `<url><loc>https://${host}${p}</loc></url>`).join('\n')}\n</urlset>\n`);
  writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: https://${host}/sitemap.xml\n`);
  return pages.length;
}
