/**
 * Source-names guard (INGESTING.md "Every place that names the sources"): a page that says where the
 * recordings come from must name every public source it shows. Scans the built sites and fails when
 *
 * 1. the landing page, its /about, the archive's home, /about, /about/data, /about/credits or the collection index
 *    leaves out a public source that has rows in the data build (they name the teachers' Drives and the students'
 *    archives together), or the archive's /sources leaves out any source with rows, whatever its kind;
 * 2. a mini-site shows `MIN_ROWS` or more recordings of a source, of any kind, that its `content/about.en.md` or
 *    `about.he.md` does not name (a site with no about page is skipped).
 *
 * Owner, 2026-12-26: "All sources should be on sources also for mini sites": every source on /sources and on the
 * about page of every mini-site that shows it, the Drives and the students' archives too, not only the public ones.
 *
 *   npm run check:sources        (after `npm run build`)
 *
 * It checks that the source is named, not that the sentence around it is right: read that yourself.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sourcesIn } from '@tlt/data/sources';
import type { Manifest, RecordingIndex, Src } from '@tlt/data/types';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
/** Fewer rows than this are strays (a link to a sister site's class), not a source of the site. */
const MIN_ROWS = 5;

/** How prose names each source, in either language. A source missing here fails the run. */
const NAMED: Record<Src, { en: RegExp; he: RegExp }> = {
  hm: { en: /Heichal Menachem/, he: /היכל מנחם/ },
  otzer: { en: /Ot[sz][ae]r HaChassidus/, he: /אוצר החסידות/ },
  chasidut: { en: /chasidut\.net/, he: /חסידות\.נט|chasidut\.net/ },
  ytchassidus: { en: /YouTube/, he: /יוטיוב/ },
  yoelchazara: { en: /Reb Yoel Kahn’s chazaras/i, he: /חזרות (של )?ר׳ יואל כהן/ },
  mayonei: { en: /Mayonei Yisroel/, he: /מעייני ישראל/ },
  heichalmonsey: { en: /Heichal Menachem (of|in) Monsey/, he: /היכל מנחם במאנסי/ },
  alperowitz: { en: /Alper/, he: /אלפרוביץ/ },
  klyne: { en: /Klyne/, he: /קליין/ },
  greenwald: { en: /Greenwald/, he: /גרינוואלד/ },
  kaplan: { en: /Kaplan/, he: /קפלן/ },
  dalfin: { en: /Dalfin/, he: /דלפין/ },
  emunas: { en: /Emunas/, he: /Emunas/ },
  shaarhayichud: { en: /Shaar HaYichud Resources/, he: /Shaar HaYichud Resources/ },
  zichronos: { en: /Zichronos/i, he: /זכרונות|zichronos/ },
  gurari: { en: /Gurar|Gourar/, he: /גורארי/ },
  baras: { en: /Baras/, he: /בארס|בראס/ },
  mgourarie: { en: /Telegram|Gourarie/, he: /טלגרם|גורארי/ },
};

const read = (p: string): string => {
  if (!existsSync(p)) throw new Error(`${p} is missing: run npm run build first`);
  return readFileSync(p, 'utf8');
};

const manifest = JSON.parse(read(join(DIST, 'data/v1/manifest.json'))) as Manifest;
const index = JSON.parse(read(join(DIST, 'data/v1/recordings/index.json'))) as RecordingIndex;
const srcOf = new Map(index.id.map((id, o) => [String(id), index.src[o] as Src]));
const pub = sourcesIn(manifest.counts.by_src, 'public').map((s) => s.src);
const all = sourcesIn(manifest.counts.by_src).map((s) => s.src);
const problems: string[] = [];
const unnamed = all.filter((s) => !(s in NAMED));
if (unnamed.length) throw new Error(`add ${unnamed.join(', ')} to NAMED in test/sources.ts`);

for (const page of ['home/index.html', 'home/about.html', 'archive/index.html', 'archive/about.html', 'archive/about/data.html', 'archive/about/credits.html', 'archive/sources.html', 'mini/index.html']) {
  const html = read(join(DIST, page));
  for (const src of page === 'archive/sources.html' ? all : pub) for (const l of ['en', 'he'] as const) if (!NAMED[src][l].test(html)) problems.push(`dist/${page} (${l}) does not name ${src}`);
}

let sites = 0;
for (const slug of readdirSync(join(ROOT, 'minisites/sites')).filter((s) => !s.startsWith('_')).sort()) {
  const built = join(DIST, 'mini', slug);
  const about = (l: string) => join(ROOT, 'minisites/sites', slug, `content/about.${l}.md`);
  if (!existsSync(built) || !existsSync(about('en'))) continue;
  sites++;
  const ids = new Set<string>();
  for (const f of readdirSync(built, { recursive: true, encoding: 'utf8' })) {
    if (f.endsWith('.html')) for (const m of readFileSync(join(built, f), 'utf8').matchAll(/data-id="([^"]+)"/g)) ids.add(m[1]!);
  }
  const rows = new Map<Src, number>();
  for (const id of ids) {
    const src = srcOf.get(id);
    if (src) rows.set(src, (rows.get(src) ?? 0) + 1);
  }
  for (const l of ['en', 'he'] as const) {
    const text = read(about(l));
    for (const src of all) {
      const n = rows.get(src) ?? 0;
      if (n >= MIN_ROWS && !NAMED[src][l].test(text)) problems.push(`minisites/sites/${slug}/content/about.${l}.md does not name ${src} (${n} recordings on the site)`);
    }
  }
}

if (problems.length) {
  console.error(`check:sources: ${problems.length} places leave out a source:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`check:sources: ${pub.length} public sources named on every page that lists them, all ${all.length} on /sources and on ${sites} mini-site about pages`);
