/**
 * Builds packages/ui/dist/: the site CSS, fonts, icons, player.js and lang.json
 * (src/node/build.ts buildUi), plus the demo pages, their component bundle and two
 * generated test tones. Run: npm run build -w @tlt/ui
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { demoPage } from '../demo/page';
import { MAIN_SITES, SITES_ROOT, UI_ROOT, buildUi, langSnippetFromConfig } from '../src/node/build';

const out = join(UI_ROOT, 'dist');
rmSync(out, { recursive: true, force: true });
await buildUi(out);

/** A mono 8 kHz 8-bit WAV: a soft tone that steps in pitch every 5 s, so seeking is audible. */
function tone(seconds: number, base: number): Buffer {
  const rate = 8000;
  const n = rate * seconds;
  const b = Buffer.alloc(44 + n);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36);
  b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) {
    const f = base * (1 + (Math.floor(i / rate / 5) % 4) / 4);
    b[44 + i] = 128 + Math.round(24 * Math.sin((2 * Math.PI * f * i) / rate));
  }
  return b;
}

const demo = join(out, 'demo');
mkdirSync(join(demo, 'audio'), { recursive: true });
writeFileSync(join(demo, 'audio/part1.wav'), tone(60, 220));
writeFileSync(join(demo, 'audio/part2.wav'), tone(30, 330));

await build({
  entryPoints: [join(UI_ROOT, 'demo/components.ts')],
  outfile: join(demo, 'components.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  legalComments: 'none',
});

const config = JSON.parse(readFileSync(join(SITES_ROOT, 'config/site.json'), 'utf8')) as {
  sites: Record<string, { name: { en: string; he: string } }>;
};
const { snippet } = langSnippetFromConfig();
for (const site of MAIN_SITES) {
  const name = config.sites[site]!.name;
  writeFileSync(join(demo, `${site}.html`), demoPage({ site, name, langSnippet: snippet, assets: '' }));
}
writeFileSync(
  join(demo, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>@tlt/ui demos</title><ul>${MAIN_SITES.map((s) => `<li><a href="${s}.html">${s}</a> · <a href="${s}.html?lang=he">he</a> · <a href="${s}.html?scheme=dark">dark</a></li>`).join('')}</ul>`,
);
// A mini-site player's bar by itself, for test/e2e/scrub.pw.ts.
await build({ entryPoints: [join(UI_ROOT, 'demo/scrub.ts')], outfile: join(demo, 'scrub.js'), bundle: true, minify: true, format: 'esm', legalComments: 'none' });
writeFileSync(
  join(demo, 'scrub.html'),
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Progress bar</title>
<style>wa-slider::part(slider) { touch-action: pan-y; } body { margin: 0 1rem; padding-block: 300px 2000px; }</style>
<wa-slider aria-label="Progress" min="0" max="100" value="10"></wa-slider><script type="module" src="scrub.js"></script>`,
);
console.log(`@tlt/ui: built ${out}`);
