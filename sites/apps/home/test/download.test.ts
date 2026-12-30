import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildHome, SITES_ROOT } from '../src/build';
import { DOWNLOADER_FILES, DOWNLOADER_PATHS, DOWNLOADER_RELEASES, detectPlatform, formatDay, formatSize, parseManifest } from '../src/downloader';
import { buildManifest, EXPECTED_ASSETS } from '../scripts/downloader-manifest';

const FIX = join(SITES_ROOT, 'packages/data/fixtures');
const tmp = mkdtempSync(join(tmpdir(), 'tlt-home-dl-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const AUDIO = 'https://chassidus.torahlearningtools.com';

describe('detectPlatform', () => {
  const ua = {
    win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    linux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    cros: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  };
  it('tells Windows, Mac, Linux and phones apart, and leaves ChromeOS unknown', () => {
    expect(detectPlatform({ ua: ua.win })).toBe('windows');
    expect(detectPlatform({ ua: ua.mac })).toBe('mac');
    expect(detectPlatform({ ua: ua.mac, maxTouchPoints: 5 })).toBe('phone'); // iPadOS
    expect(detectPlatform({ ua: ua.linux })).toBe('linux');
    expect(detectPlatform({ ua: ua.android })).toBe('phone');
    expect(detectPlatform({ ua: ua.iphone })).toBe('phone');
    expect(detectPlatform({ ua: ua.cros })).toBeNull();
    expect(detectPlatform({ ua: ua.win, uaPlatform: 'Chrome OS' })).toBeNull();
    expect(detectPlatform({ ua: ua.linux, uaPlatform: 'Windows' })).toBe('windows');
  });
});

describe('parseManifest', () => {
  const good = buildManifest('downloader-v1.2.3', '2026-12-16T09:00:00Z', EXPECTED_ASSETS.map((name, i) => ({ name, size: 70_000_000 + i, sha256: 'a'.repeat(64) })), new Map(EXPECTED_ASSETS.map((n) => [n, 'a'.repeat(64)])));
  it('reads what scripts/downloader-manifest.ts writes', () => {
    const m = parseManifest(JSON.parse(JSON.stringify(good)));
    expect(m?.version).toBe('1.2.3');
    expect(m?.day).toBe('2026-12-16');
    expect(m?.tag).toBe('downloader-v1.2.3');
    expect(m?.files.map((f) => f.path)).toEqual(DOWNLOADER_FILES.map((f) => f.path));
  });
  it('rejects anything else', () => {
    for (const bad of [
      null,
      [],
      { ...good, version: '1.2' },
      { ...good, tag: 'downloader-v9.9.9' },
      { ...good, released: '2026-02-30' },
      { ...good, released: '2026-12-16T09:00:00Z' },
      { ...good, files: [] },
      { ...good, files: [{ path: '/elsewhere/x.exe', size: 1 }] },
      { ...good, files: [{ path: '/downloader/latest/x.exe', size: 0 }] },
    ]) {
      expect(parseManifest(bad)).toBeNull();
    }
  });
});

describe('formatSize and formatDay', () => {
  it('formats sizes and the day in both interface languages', () => {
    expect(formatSize(73_400_320)).toBe('70 MB');
    expect(formatSize(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(formatSize(2048)).toBe('2 KB');
    expect(formatDay('2026-12-14', 'en-US')).toBe('December 14, 2026');
    expect(formatDay('2026-12-14', 'he')).toContain('2026');
  });
});

describe('the /download page on the fixture', () => {
  let html = '';
  let headers = '';
  let sitemap = '';
  let index = '';
  beforeAll(async () => {
    const out = join(tmp, 'out');
    await buildHome({ data: join(FIX, 'v1'), registry: join(FIX, 'mini/sites.json'), out, config: join(SITES_ROOT, 'config/site.json'), wrangler: null });
    html = readFileSync(join(out, 'download.html'), 'utf8');
    headers = readFileSync(join(out, '_headers'), 'utf8');
    sitemap = readFileSync(join(out, 'sitemap.xml'), 'utf8');
    index = readFileSync(join(out, 'index.html'), 'utf8');
  });

  it('is written as download.html, linked from the footer and listed in the sitemap', () => {
    expect(html).toMatch(/^<!doctype html>/);
    expect(index).toContain('<a href="/download">');
    expect(html).toContain('<link rel="canonical" href="https://shiurim.torahlearningtools.com/download">');
    expect(sitemap).toContain('<loc>https://shiurim.torahlearningtools.com/download</loc>');
  });

  it('links every file and the checksums on the audio host, never github.com for a file', () => {
    for (const p of DOWNLOADER_PATHS) expect(html).toContain(`href="${AUDIO}${p}"`);
    const fileLinks = [...html.matchAll(/href="([^"]+\.(?:exe|zip|txt))"/g)].map((m) => m[1]!);
    expect(fileLinks.length).toBeGreaterThanOrEqual(DOWNLOADER_PATHS.length);
    expect(fileLinks.every((h) => h.startsWith(`${AUDIO}/downloader/latest/`))).toBe(true);
    expect(html).toContain(`data-manifest="${AUDIO}/downloader/latest.json"`);
    // GitHub is only the secondary fallback link.
    const gh = [...html.matchAll(/href="(https:\/\/github\.com[^"]*)"/g)].map((m) => m[1]);
    expect(gh).toEqual([DOWNLOADER_RELEASES, DOWNLOADER_RELEASES]); // the en and he sentence
  });

  it('has the two big buttons, every row and the first-run help without JavaScript, in both languages', () => {
    const noScript = html.replace(/<script\b[^>]*>[^]*?<\/script>/g, '');
    expect(noScript.match(/class="dl-btn"/g)).toHaveLength(2);
    expect(noScript.match(/class="dl-row"/g)).toHaveLength(DOWNLOADER_FILES.length);
    expect(noScript.match(/<details class="dl-howto"/g)).toHaveLength(2);
    for (const [en, he] of [
      ['Download for Windows', 'הורדה ל-Windows'],
      ['Download for Mac', 'הורדה למק'],
      ['What it does', 'מה התוכנה עושה'],
      ['The first time you open it', 'בפעם הראשונה שפותחים אותה'],
      ['Every computer', 'לכל מחשב'],
    ]) {
      expect(noScript).toContain(`<span class="ui-en">${en}`);
      expect(noScript).toContain(`<span class="ui-he" lang="he">${he}`);
    }
    expect(noScript).toContain('Run anyway');
    expect(noScript).toContain('Open Anyway');
    // What the script reveals starts hidden.
    for (const s of ['class="dl-yours" hidden', 'data-note="phone" hidden', 'data-note="linux" hidden', 'data-version hidden', 'data-arm-other hidden']) expect(noScript).toContain(s);
  });

  it('allows its inline script and the manifest fetch in the CSP', () => {
    const csp = /Content-Security-Policy: (.+)/.exec(headers)![1]!;
    expect(csp).toContain(`connect-src 'self' ${AUDIO} https://stats.torahlearningtools.com;`);
    const scripts = [...html.matchAll(/<script>([^]*?)<\/script>/g)].length;
    expect(scripts).toBe(5); // language, colour scheme, inside our apps, page views, download
  });
});
