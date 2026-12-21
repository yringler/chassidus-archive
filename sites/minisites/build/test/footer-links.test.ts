/**
 * site.json `footer_links`: validated in build/config.ts, rendered by build/layout.ts at the top of every
 * page's footer as outbound links (new tab, rel="noopener"), the label in both interface languages with the
 * Hebrew in its own isolate.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Window } from 'happy-dom';
import { describe, expect, it } from 'vitest';
import type { SiteConfig } from '@tlt/data/types';
import { validateSite, type SiteJson } from '../config';
import { fontRegistry } from '../fonts';
import { footerLinksHtml, page, type Chrome } from '../layout';
import { CONFIG_DIR, SITES_DIR } from '../paths';

const fonts = new Set(Object.keys(fontRegistry()));
const read = (slug: string) => JSON.parse(readFileSync(join(SITES_DIR, slug, 'site.json'), 'utf8')) as Record<string, unknown>;
const config = JSON.parse(readFileSync(join(CONFIG_DIR, 'site.json'), 'utf8')) as SiteConfig;

function chrome(site: SiteJson): Chrome {
  return { site, config, css: '/x.css', js: '/x.js', preload: [], nav: [], sources: ['hm'], base: `/${site.slug}`, langSnippet: '' };
}

/** paltiel's site.json with its name filled as the build would (`name_from: "speaker"`). */
function paltiel(): SiteJson {
  const s = validateSite(read('paltiel'), fonts, 'paltiel/site.json');
  return { ...s, name: { he: 'הרב יוסף יצחק פלטיאל', en: 'Rabbi Yossi Paltiel' } };
}

/** Hebrew text nodes with no isolating ancestor (an element with `dir`, or <bdi>) below <body>. */
function unisolated(html: string): string[] {
  const w = new Window();
  w.document.write(html.replace(/<script[\s\S]*?<\/script>/g, ''));
  const out: string[] = [];
  const it = w.document.createTreeWalker(w.document.body, 4);
  for (let t = it.nextNode(); t; t = it.nextNode()) {
    if (!/[א-ת]/.test(t.textContent ?? '')) continue;
    let e = t.parentElement;
    while (e && !e.hasAttribute('dir') && e.tagName !== 'BDI') e = e.parentElement;
    if (!e || e.tagName === 'HTML' || e.tagName === 'BODY') out.push((t.textContent ?? '').trim());
  }
  w.close();
  return out;
}

describe('footer_links', () => {
  it('validates href and label', () => {
    const base = read('paltiel');
    const v = (footer_links: unknown) => () => validateSite({ ...base, footer_links }, fonts, 'x.json');
    const label = { he: 'האתר', en: 'The site' };
    expect(v([{ href: 'https://www.insidechassidus.org/', label }])).not.toThrow();
    expect(v([])).toThrow(/footer_links must list 1 to 3/);
    expect(v([{ href: '/about/', label }])).toThrow(/footer_links\[0\]\.href/);
    expect(v([{ href: 'javascript:alert(1)', label }])).toThrow(/footer_links\[0\]\.href/);
    expect(v([{ href: 'https://www.insidechassidus.org', label }])).toThrow(/normal form/);
    expect(v([{ href: 'https://x.org/', label: { en: 'Only English' } }])).toThrow(/footer_links\[0\]\.label\.he/);
    expect(v([{ href: 'https://x.org/', label, title: 'x' }])).toThrow(/unknown key title/);
  });

  it("puts paltiel's own site in the footer of every page: outbound, both languages, the Hebrew isolated", () => {
    const html = page(chrome(paltiel()), { title: { he: 'אודות', en: 'About' }, main: '<h1>About</h1>', module: 'prose', path: '/about/' });
    const w = new Window();
    w.document.write(html.replace(/<script[\s\S]*?<\/script>/g, ''));
    const a = w.document.querySelectorAll('footer.ms-footer ul.ms-footer-out a');
    expect(a.length).toBe(1);
    const link = a[0]!;
    expect(link.getAttribute('href')).toBe('https://www.insidechassidus.org/');
    expect(link.getAttribute('rel')).toBe('noopener');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.querySelector('.ui-en')?.textContent).toBe("Inside Chassidus — Rabbi Paltiel's website");
    const he = link.querySelector('.ui-he');
    expect(he?.getAttribute('dir')).toBe('rtl');
    expect(he?.getAttribute('lang')).toBe('he');
    expect(he?.textContent).toMatch(/^Inside Chassidus — [א-ת]/);
    expect(link.querySelector('.ms-footer-host')?.getAttribute('dir')).toBe('ltr');
    expect(link.querySelector('.ms-footer-host')?.textContent).toBe('insidechassidus.org');
    // Above the credits row.
    expect(w.document.querySelector('footer.ms-footer')?.firstElementChild?.className).toBe('ms-footer-out');
    w.close();
    expect(unisolated(html)).toEqual([]);
  });

  it('adds nothing to a site without footer_links', () => {
    expect(footerLinksHtml(undefined)).toBe('');
    const s = { ...paltiel() };
    delete s.footer_links;
    expect(page(chrome(s), { title: s.name, main: '', module: 'x', path: '/' })).not.toContain('ms-footer-out');
  });
});
