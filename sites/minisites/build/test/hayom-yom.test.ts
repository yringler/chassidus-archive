/**
 * The Hayom Yom lists of yomi and of the teachers' own sites, on the build when present: every count on
 * `/yomi/hayom-yom/teachers/` is the number the page it opens states for that teacher, on whichever site that page is.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST = resolve(import.meta.dirname, '../../../dist/mini');
const PAGE = join(DIST, 'yomi/hayom-yom/teachers/index.html');

describe.skipIf(!existsSync(PAGE))('yomi: the Hayom Yom teachers', () => {
  const html = existsSync(PAGE) ? readFileSync(PAGE, 'utf8') : '';
  const table = html.slice(html.indexOf('<table'), html.indexOf('</table>'));
  const links = [...table.matchAll(/<a href="(\/[^"#]*)(?:#([^"]+))?">([\d,]+)<\/a>/g)].map((m) => ({ path: m[1] as string, id: m[2], n: m[3] as string }));
  it('lists the teachers', () => expect(links.length).toBeGreaterThanOrEqual(7));
  for (const { path, id, n } of links) {
    const file = join(DIST, path, 'index.html');
    // A single-site build has no sister site to look at.
    it.skipIf(!existsSync(join(DIST, path.split('/')[1] as string)))(`${path}${id ? `#${id}` : ''} holds ${n}`, () => {
      const page = readFileSync(file, 'utf8');
      const stated = id
        ? new RegExp(`id="${id}"[\\s\\S]*?data-n="(\\d+)"`).exec(page)?.[1]
        : /<span class="ms-stats">([\d,]+) /.exec(page)?.[1];
      expect(Number(stated?.replace(/,/g, ''))).toBe(Number(n.replace(/,/g, '')));
    });
  }
});
