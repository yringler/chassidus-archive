import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { langSnippet } from '../../src/lang';
import {
  SITES_ROOT,
  bundlePlayer,
  bundlePlayerFiles,
  cspHash,
  fontFiles,
  langSnippetFromConfig,
  readLangPolicy,
  siteCss,
  stripRemoteFontImport,
} from '../../src/node/build';
import { ICONS } from '../../src/icons';

describe('Awesome theme font-import strip', () => {
  it('removes the fonts.bunny.net import from the real theme file', () => {
    const file = join(SITES_ROOT, 'node_modules/@awesome.me/webawesome/dist/styles/themes/awesome.css');
    const css = readFileSync(file, 'utf8');
    expect(css).toContain('fonts.bunny.net');
    expect(stripRemoteFontImport(css)).not.toContain('fonts.bunny.net');
  });
  it('fails when the line is gone, so an upgrade cannot slip a remote import past it', () => {
    expect(() => stripRemoteFontImport('@layer wa-theme {}')).toThrow(/no longer has/);
  });
});

describe('site CSS layers', () => {
  for (const site of ['archive', 'explore', 'home'] as const) {
    it(`${site}: self-contained, layered, within budget`, async () => {
      const css = await siteCss(site);
      expect(css).not.toMatch(/@import/);
      expect(css).not.toMatch(/url\((["']?)(https?:)?\/\//);
      expect(css).toContain(`.shiurim-${site}`);
      expect(css).toContain('@layer wa-native,wa-base,wa-utilities,wa-color-palette,wa-color-variant,wa-theme,wa-theme-dimension,wa-theme-overrides');
      expect(css).toMatch(/@font-face\{font-family:"?Frank Ruhl Libre/);
      // archive and home: about 12 KB gzip (stack.md); explore adds the utilities
      expect(gzipSync(css).length).toBeLessThan(site === 'explore' ? 18_000 : 12_500);
    });
  }
});

describe('fonts and icons', () => {
  it('ships Hebrew and Latin subsets of both families, each small', () => {
    const files = fontFiles();
    expect(files.map((f) => f.file).sort()).toEqual([
      'frank-ruhl-libre-hebrew-wght-normal.woff2',
      'frank-ruhl-libre-latin-wght-normal.woff2',
      'rubik-hebrew-wght-normal.woff2',
      'rubik-latin-wght-normal.woff2',
    ]);
    for (const f of files) expect(readFileSync(f.from).length).toBeLessThan(50_000);
  });
  it('has an SVG file for every icon name', () => {
    for (const n of ICONS) {
      const svg = readFileSync(join(SITES_ROOT, 'packages/ui/icons', `${n}.svg`), 'utf8');
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24"/);
      expect(svg).not.toMatch(/href|url\(/);
    }
  });
});

describe('<tlt-player> bundle', () => {
  // 4 KB until 2026-12-16; the family app's hook (a dynamic import of the app chunk and the media seam) added
  // about 150 bytes. Everything the app needs is in that chunk, which only the app loads.
  // 4.25 KB until 2026-12-31; telling a scroll from a seek on the bar (scrub.ts) added about 250 bytes.
  it('is under 4.5 KB gzip', async () => {
    const js = await bundlePlayer();
    expect(gzipSync(js, { level: 9 }).length).toBeLessThan(4608);
  });

  it('keeps the family app code in its own chunk', async () => {
    const { main, chunks } = await bundlePlayerFiles();
    expect(chunks).toHaveLength(1);
    const chunk = chunks[0]!;
    expect(chunk.name).toMatch(/^player-app-[A-Z0-9]+\.js$/);
    expect(main).toContain(`./${chunk.name}`);
    expect(main).not.toContain('audio.load');
    expect(chunk.text).toContain('audio.load');
  });
});

describe('language snippet', () => {
  const policy = readLangPolicy();

  it('is built from config/site.json, not hard-coded', () => {
    const { snippet, hash } = langSnippetFromConfig();
    expect(snippet).toContain(policy.cookie.domain);
    expect(snippet).toContain(`'${policy.query_param}'`);
    expect(hash).toBe(cspHash(snippet));
    expect(snippet.length).toBeLessThan(600);
  });

  const run = (url: string, cookie = '') => {
    (window as unknown as { happyDOM: { setURL(u: string): void } }).happyDOM.setURL(url);
    for (const c of document.cookie.split('; ')) if (c) document.cookie = c.split('=')[0] + '=;max-age=0;path=/';
    if (cookie) document.cookie = cookie;
    const el = document.documentElement;
    el.removeAttribute('data-ui');
    new Function(langSnippet(policy))();
    return { ui: el.getAttribute('data-ui'), dir: el.dir, lang: el.lang, cookie: document.cookie };
  };

  it('defaults to English', () => {
    expect(run('https://archive.shiurim.torahlearningtools.com/r/1')).toMatchObject({ ui: 'en', dir: 'ltr', lang: 'en' });
  });
  it('?lang=he selects Hebrew, RTL, and stores the choice', () => {
    const r = run('https://archive.shiurim.torahlearningtools.com/r/1?lang=he');
    expect(r).toMatchObject({ ui: 'he', dir: 'rtl', lang: 'he' });
    expect(r.cookie).toContain(`${policy.cookie.name}=he`);
  });
  it('the cookie applies when there is no parameter; the parameter wins over it', () => {
    expect(run('https://explore.shiurim.torahlearningtools.com/', `${policy.cookie.name}=he`).ui).toBe('he');
    expect(run('https://explore.shiurim.torahlearningtools.com/?lang=en', `${policy.cookie.name}=he`).ui).toBe('en');
  });
  it('ignores unknown values', () => {
    expect(run('https://shiurim.torahlearningtools.com/?lang=fr').ui).toBe('en');
  });
});
