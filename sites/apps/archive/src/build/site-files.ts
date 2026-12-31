/**
 * sitemap.xml (an index of sitemap-<n>.xml files, at most 45,000 URLs each, under the
 * 50,000 limit), robots.txt and `_headers` (stack.md#wrangler).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATS_ORIGIN } from '@tlt/ui/stats';
import type { Model } from './contract';
import { esc } from './html';

export const SITEMAP_URLS = 45_000;

export function writeSitemap(out: string, paths: readonly string[], abs: (p: string) => string): void {
  const parts: string[] = [];
  for (let i = 0; i < paths.length; i += SITEMAP_URLS) {
    const name = `sitemap-${parts.length + 1}.xml`;
    const urls = paths
      .slice(i, i + SITEMAP_URLS)
      .map((p) => `<url><loc>${esc(abs(p))}</loc></url>`)
      .join('\n');
    writeFileSync(join(out, name), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
    parts.push(name);
  }
  writeFileSync(
    join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      parts.map((n) => `<sitemap><loc>${esc(abs('/' + n))}</loc></sitemap>`).join('\n') +
      `\n</sitemapindex>\n`,
  );
  writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${abs('/sitemap.xml')}\n`);
}

/** Every host a `play` or `alts` URL of the build points at (for the CSP's media-src). */
export function mediaHosts(model: Model): string[] {
  const hosts = new Set<string>();
  for (const r of model.rows)
    for (const p of r.play ? [r.play, ...r.alts] : r.alts) {
      try {
        const u = new URL(p.url);
        if (u.protocol === 'https:') hosts.add(u.host);
      } catch {
        /* not a URL: the page will not play it either */
      }
    }
  return [...hosts].sort();
}

export function writeHeaders(out: string, model: Model, snippetHash: string): void {
  const media = mediaHosts(model)
    .map((h) => `https://${h}`)
    .join(' ');
  const csp = [
    `default-src 'self'`,
    `media-src 'self'${media ? ' ' + media : ''}`,
    `img-src 'self' data:`,
    `style-src 'self' 'unsafe-inline'`,
    `script-src 'self' ${snippetHash} ${STATS_ORIGIN}`,
    // Search inside classes reads its index from explore, and asks the Worker that searches by meaning (client/inside.ts).
    `connect-src 'self' ${STATS_ORIGIN}${model.rows.some((r) => r.transcript) ? ` https://${model.site.sites.explore.host}${model.site.search ? ` https://${model.site.search.host}` : ''}` : ''}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
  writeFileSync(
    join(out, '_headers'),
    [
      '/assets/*',
      '  Cache-Control: public, max-age=31536000, immutable',
      '/data/*',
      '  Cache-Control: public, max-age=300, stale-while-revalidate=86400',
      '  Access-Control-Allow-Origin: *',
      // Its name says no type, and Apple wants JSON.
      '/.well-known/apple-app-site-association',
      '  Content-Type: application/json',
      '/*',
      '  X-Content-Type-Options: nosniff',
      '  Referrer-Policy: strict-origin-when-cross-origin',
      `  Content-Security-Policy: ${csp}`,
      '',
    ].join('\n'),
  );
}
