/**
 * Puts a `<meta name="description">` into the built pages the study aids lead to (study-aids.ts `descriptions`): a site's page
 * has none of its own, and these are the ones a search engine should show for what they are. A page that has one is left alone.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { esc } from './shell';

export function withDescription(html: string, text: string): string {
  const head = html.slice(0, html.indexOf('</head>'));
  return head.includes('<meta name="description"') ? html : html.replace('</title>', () => `</title>\n<meta name="description" content="${esc(text)}">`);
}

/** Returns a warning for each address with no page (a partial build). */
export function describe(out: string, by: ReadonlyMap<string, string>): string[] {
  const missing: string[] = [];
  for (const [href, text] of by) {
    const file = join(out, decodeURIComponent(href), 'index.html');
    if (!existsSync(file)) { missing.push(href); continue; }
    writeFileSync(file, withDescription(readFileSync(file, 'utf8'), text));
  }
  return missing.length ? [`${missing.length} study aids have no page under ${out} (${missing[0]} …)`] : [];
}
