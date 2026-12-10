/**
 * Serves the A3 test site (site.ts) like the archive Worker would: `/p` → `p.html`, `/data/v1/`
 * from `dist/data/v1/`, Range requests for audio, the archive's CSP. Usage:
 *   npx tsx apps/archive/src/client/e2e/serve.ts [port]
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { DATA, makeSite } from './site';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
};

const port = Number(process.argv[2] ?? 8791);
const site = await makeSite(join(tmpdir(), 'a3-site'));

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  const path = normalize(decodeURIComponent(url.pathname));
  let file: string | null = null;
  if (path.startsWith('/data/v1/')) file = join(DATA, path.slice('/data/v1/'.length));
  else if (path === '/') file = join(site.root, 'index.html');
  else if (extname(path)) file = join(site.root, path);
  else file = join(site.root, path + '.html');
  let status = 200;
  if (!file || !existsSync(file) || statSync(file).isDirectory()) {
    status = 404;
    file = join(site.root, '404.html');
  }
  const body = readFileSync(file);
  const headers: Record<string, string> = {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'content-security-policy': site.csp,
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
  };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && status === 200) {
    const start = range[1] ? +range[1] : body.length - +range[2]!;
    const end = range[1] && range[2] ? Math.min(+range[2], body.length - 1) : body.length - 1;
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${body.length}`, 'content-length': String(end - start + 1) });
    res.end(body.subarray(start, end + 1));
    return;
  }
  res.writeHead(status, { ...headers, 'content-length': String(body.length) });
  res.end(req.method === 'HEAD' ? undefined : body);
}).listen(port, () => console.log(`A3 test site on http://localhost:${port}`));
