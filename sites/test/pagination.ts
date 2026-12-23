/**
 * Pagination guard (AGENTS.md "Pagination and counts"; owner decisions #10–13): scans built
 * sites and fails when
 *
 * 1. a list runs past 2 pages: a `page/` folder holding more than one page (page 1 is the
 *    list's own URL, `page/2…` the rest, so two entries in `page/` make three pages);
 * 2. an HTML page hides rows behind a count that is not a link: text matching
 *    `and N more`, `the N largest of` or `the N with the most` outside an `<a>` element.
 *
 *   npm run check:pages                         (dist/archive and dist/mini)
 *   npm run check:pages -- --dir <path> [--dir <path> …]   (other built folders, e.g. a scratch build)
 *
 * Search pages are exempt (query results: `search.html` and anything under `search/`), and so
 * are `data/` folders (JSON, not pages). So is the wording of the AI notes, marked `data-ai-text`: "36 more" there is
 * the class speaking of 36 boxes of books, not the site hiding rows. The site's own words around it stay checked. Exits 1 when anything is found, listing every case.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

function parseDirs(argv: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--dir') {
      const v = argv[++i];
      if (!v) throw new Error('--dir needs a path');
      out.push(resolve(v));
    } else if (a.startsWith('--dir=')) out.push(resolve(a.slice(6)));
    else throw new Error(`unknown argument ${a}`);
  }
  return out.length ? out : [join(ROOT, 'dist/archive'), join(ROOT, 'dist/mini')];
}

const EXEMPT = /(^|\/)(search(\.html|\/)|data\/)/;

interface PagerHit {
  dir: string;
  pages: number;
}
interface TextHit {
  file: string;
  text: string;
}

/** Text of `html` with tags removed (`data-ai-text` elements left out), and for each character whether it sits inside an `<a>`. */
export function textWithLinks(html: string): { text: string; inLink: boolean[] } {
  const body = html.replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  let text = '';
  const inLink: boolean[] = [];
  let depth = 0;
  const re = /<\/?([a-zA-Z][\w-]*)\b[^>]*>/g;
  let last = 0;
  // Inside a `data-ai-text` element: its tag name, and how many of that tag are open.
  let quoted = '';
  let open = 0;
  const push = (s: string) => {
    const t = s
      .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
    for (const ch of t) {
      text += ch;
      inLink.push(depth > 0);
    }
  };
  for (let m = re.exec(body); m; m = re.exec(body)) {
    const tag = m[1]!.toLowerCase();
    if (quoted) {
      if (tag === quoted) open += m[0][1] === '/' ? -1 : 1;
      if (open === 0) quoted = '';
      last = re.lastIndex;
      continue;
    }
    push(body.slice(last, m.index));
    push(' ');
    if (m[0][1] !== '/' && /\sdata-ai-text[\s=>]/.test(m[0])) {
      quoted = tag;
      open = 1;
      push('\u2026');
    }
    if (tag === 'a') depth = m[0][1] === '/' ? Math.max(0, depth - 1) : m[0].endsWith('/>') ? depth : depth + 1;
    last = re.lastIndex;
  }
  if (!quoted) push(body.slice(last));
  return { text, inLink };
}

const HIDDEN = /\band\s+\d[\d,]*\s+more\b|\bthe\s+\d[\d,]*\s+(largest\s+of|with\s+the\s+most)\b/gi;

/** Every `and N more` / `the N largest of` in `html` that is not wholly inside a link. */
export function hiddenCounts(html: string): string[] {
  if (!/more|largest/i.test(html)) return [];
  const { text, inLink } = textWithLinks(html);
  const out: string[] = [];
  for (const m of text.matchAll(HIDDEN)) {
    const start = m.index;
    const end = start + m[0].length;
    let linked = true;
    for (let k = start; k < end; k++) if (!inLink[k] && text[k] !== ' ') linked = false;
    if (!linked) out.push(text.slice(Math.max(0, start - 40), Math.min(text.length, end + 20)).replace(/\s+/g, ' ').trim());
  }
  return out;
}

function scan(root: string, pagers: PagerHit[], texts: TextHit[]): number {
  let pages = 0;
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name);
      const rel = relative(root, p).split('\\').join('/');
      if (EXEMPT.test(rel) || EXEMPT.test(rel + '/')) continue;
      if (d.isDirectory()) {
        if (d.name === 'page') {
          // `page/2.html`, `page/3.html` (archive) or `page/2/`, `page/3/` (collection).
          const n = readdirSync(p).filter((f) => /^\d+(\.html)?$/.test(f)).length;
          if (n > 1) pagers.push({ dir: relative(ROOT, p), pages: n + 1 });
        }
        walk(p);
      } else if (d.name.endsWith('.html')) {
        pages++;
        for (const text of hiddenCounts(readFileSync(p, 'utf8'))) texts.push({ file: relative(ROOT, p), text });
      }
    }
  };
  walk(root);
  return pages;
}

function main(): void {
  const dirs = parseDirs(process.argv.slice(2));
  const pagers: PagerHit[] = [];
  const texts: TextHit[] = [];
  let pages = 0;
  for (const d of dirs) {
    if (!existsSync(d) || !statSync(d).isDirectory()) {
      console.error(`check:pages: ${d} is not a built folder; build it first or pass --dir`);
      process.exit(2);
    }
    pages += scan(d, pagers, texts);
  }
  pagers.sort((a, b) => b.pages - a.pages || a.dir.localeCompare(b.dir));
  for (const h of pagers) console.log(`${h.pages} pages\t${h.dir}`);
  for (const h of texts) console.log(`hidden\t${h.file}\t${h.text}`);
  console.log(
    `check:pages: ${pages} HTML pages in ${dirs.map((d) => relative(ROOT, d) || '.').join(', ')}; ` +
      `${pagers.length} lists over 2 pages, ${texts.length} unlinked "and N more" / "the N largest of" / "the N with the most"`,
  );
  if (pagers.length || texts.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) main();
