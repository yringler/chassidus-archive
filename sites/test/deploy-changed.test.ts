import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentHash, decide, fetchStamp, jobName, jobSucceeded, newerRun, parseStamp, type Ask, type Stamp } from './deploy-changed';
import { APPS, ROOT, type Site } from './wrangler-config';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const stamp = (content: string, run: number): Stamp => ({ content, run, run_id: run * 1000, attempt: 1, commit: 'c' });
const ok: Ask = { jobOk: async () => true, newerRun: async () => null };
const failed: Ask = { ...ok, jobOk: async () => 'its job ended as failure' };

/** Runs `use` against a local server. */
async function served<T>(on: RequestListener, use: (origin: string) => Promise<T>): Promise<T> {
  const s = createServer(on);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  try {
    return await use(`http://127.0.0.1:${(s.address() as AddressInfo).port}`);
  } finally {
    s.closeAllConnections();
    s.close();
  }
}

describe('decide', () => {
  it('skips the same content whose deploy finished', async () => {
    expect((await decide(stamp(A, 9), stamp(A, 7), false, ok)).deploy).toBe(false);
  });
  it('deploys other content', async () => {
    expect((await decide(stamp(B, 9), stamp(A, 7), false, ok)).deploy).toBe(true);
  });
  it('deploys when the live stamp is not known', async () => {
    expect((await decide(stamp(A, 9), { error: '404' }, false, ok)).deploy).toBe(true);
  });
  it('deploys the same content when its deploy failed, was cancelled, or cannot be looked up', async () => {
    expect((await decide(stamp(A, 9), stamp(A, 7), false, failed)).deploy).toBe(true);
    expect((await decide(stamp(A, 9), stamp(A, 7), false, { ...ok, jobOk: () => Promise.reject(new Error('no network')) })).deploy).toBe(true);
  });
  it('deploys everything when forced', async () => {
    expect((await decide(stamp(A, 9), stamp(A, 7), true, ok)).deploy).toBe(true);
  });
  it('never puts an older run over a newer one, forced or not', async () => {
    for (const force of [false, true]) expect((await decide(stamp(B, 6), stamp(A, 7), force, ok)).deploy).toBe(false);
  });
  it('stops an older run also when the newer one had nothing to deploy, and deploys when that cannot be asked', async () => {
    expect((await decide(stamp(B, 6), stamp(A, 5), false, { ...ok, newerRun: async () => 7 })).deploy).toBe(false);
    expect((await decide(stamp(B, 6), stamp(A, 5), false, { ...ok, newerRun: () => Promise.reject(new Error('no network')) })).deploy).toBe(true);
  });
  it('repeats its own failed attempt', async () => {
    expect((await decide({ ...stamp(A, 7), attempt: 2 }, stamp(A, 7), false, failed)).deploy).toBe(true);
  });
});

describe('contentHash', () => {
  const dir = (): string => {
    const d = mkdtempSync(join(tmpdir(), 'deploy-'));
    mkdirSync(join(d, 'r'));
    writeFileSync(join(d, 'index.html'), 'home');
    writeFileSync(join(d, 'r/1.html'), 'one');
    writeFileSync(join(d, '_headers'), '/*');
    return d;
  };
  const x = { config: '{}' };
  it('is the same for the same files elsewhere, and does not count the stamp', () => {
    const [a, b] = [dir(), dir()];
    writeFileSync(join(b, 'deploy.json'), '{}');
    expect(contentHash(b, x)).toBe(contentHash(a, x));
  });
  it('changes with a file, its name, a new file, the headers, the config and the script', () => {
    const base = contentHash(dir(), x);
    const after = (f: string, text: string): string => {
      const d = dir();
      writeFileSync(join(d, f), text);
      return contentHash(d, x);
    };
    const all = [base, after('r/1.html', 'two'), after('r/2.html', 'one'), after('r/3.html', 'one'), after('_headers', '/a'), contentHash(dir(), { config: '{ }' }), contentHash(dir(), { ...x, worker: 'w' })];
    expect(new Set(all).size).toBe(all.length);
  });
  it('refuses an empty folder', () => {
    expect(() => contentHash(mkdtempSync(join(tmpdir(), 'deploy-')), x)).toThrow(/no files/);
  });
});

describe('the live stamp', () => {
  it('is read back as written', async () => {
    const s = stamp(A, 7);
    expect(await served((_, r) => r.end(JSON.stringify(s)), (o) => fetchStamp(o, '1'))).toEqual(s);
  });
  it('is an error when missing, when a page answers instead, when incomplete, and when nothing answers', async () => {
    expect(await served((_, r) => r.writeHead(404).end(), (o) => fetchStamp(o, '1'))).toHaveProperty('error');
    expect(await served((_, r) => r.end('<!DOCTYPE html>'), (o) => fetchStamp(o, '1'))).toHaveProperty('error');
    expect(await fetchStamp('http://127.0.0.1:1', '1')).toHaveProperty('error');
    for (const t of ['null', '{}', '[]', JSON.stringify({ ...stamp(A, 7), content: '' }), JSON.stringify({ ...stamp(A, 7), run: '7' }), JSON.stringify({ ...stamp(A, 7), run_id: undefined })])
      expect(parseStamp(t), t).toHaveProperty('error');
  });
});

describe('the job that wrote it', () => {
  const ask = (status: number, jobs: unknown): Promise<true | string> =>
    served((q, r) => {
      expect(q.url).toBe('/repos/o/r/actions/runs/7000/attempts/1/jobs?per_page=100');
      r.writeHead(status).end(JSON.stringify(jobs));
    }, (api) => jobSucceeded({ api, repo: 'o/r', token: 't' }, 'runs/7000/attempts/1', 'archive'));
  it('counts only when it succeeded', async () => {
    expect(await ask(200, { jobs: [{ name: 'deploy home', conclusion: 'failure' }, { name: 'deploy archive', conclusion: 'success' }] })).toBe(true);
    for (const conclusion of ['failure', 'cancelled', null]) expect(await ask(200, { jobs: [{ name: 'deploy archive', conclusion }] })).not.toBe(true);
    expect(await ask(200, { jobs: [{ name: 'deploy home', conclusion: 'success' }] })).not.toBe(true);
    await expect(ask(404, {})).rejects.toThrow(/404/);
  });
});

describe('newerRun', () => {
  it('finds a later run whose job for the site succeeded', async () => {
    const jobs: Record<string, string> = { 9000: 'failure', 8000: 'success', 6000: 'success' };
    const find = (run: number): Promise<number | null> =>
      served((q, r) => {
        const id = /runs\/(\d+)\/jobs/.exec(q.url!)?.[1];
        r.end(JSON.stringify(id ? { jobs: [{ name: 'deploy archive', conclusion: jobs[id] }] } : { workflow_runs: [9, 8, 6].map((n) => ({ id: n * 1000, run_number: n, event: 'push' })) }));
      }, (api) => newerRun({ api, repo: 'o/r', token: '' }, run, 'archive'));
    expect(await find(7)).toBe(8);
    expect(await find(8)).toBe(null);
  });
});

describe('sites.yml', () => {
  const yml = readFileSync(join(ROOT, '../.github/workflows/sites.yml'), 'utf8');
  it('names the jobs as they are looked up, and deploys each site from its folder', () => {
    expect(yml).toContain(`name: ${jobName('${{ matrix.site }}' as Site)}\n`);
    for (const [site, app] of Object.entries(APPS)) expect(yml).toMatch(new RegExp(`\\{ site: ${site}, app: ${app}[ ,]`));
  });
});
