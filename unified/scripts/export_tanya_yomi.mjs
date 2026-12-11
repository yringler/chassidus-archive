// Export hebcal's Tanya Yomi schedule to data/vocab/tanya_yomi.json, which scripts/tanya_yomi.py reads
// (the Python pipeline needs no node). Run by hand when @hebcal/learning is bumped in ../sites:
//
//   (cd ../sites && npm ci)        # installs @hebcal/learning at the pinned version
//   node scripts/export_tanya_yomi.mjs [path to the @hebcal/learning package folder]
//
// The default package folder is ../sites/node_modules/@hebcal/learning. The output is deterministic: the
// same hebcal version gives the same bytes. Months are keyed by the data's own cal month sids (Tishrei
// cal:01 … Elul cal:12; Adar, and a leap year's Adar II, cal:06; Adar I cal:13). Each entry is hebcal's
// reference for the paragraph where that day's portion starts; the portion runs until the next day's start.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = resolve(process.argv[2] ?? join(here, '../../sites/node_modules/@hebcal/learning'));
const version = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version;
const table = (await import(pathToFileURL(join(pkg, 'dist/esm/tanyaYomi.json.js')).href)).default;

const MONTH = {
  Tishrei: 'cal:01', Cheshvan: 'cal:02', Kislev: 'cal:03', Tevet: 'cal:04', "Sh'vat": 'cal:05',
  Adar: 'cal:06', 'Adar II': 'cal:06', 'Adar I': 'cal:13', Nisan: 'cal:07', Iyyar: 'cal:08', Sivan: 'cal:09',
  Tamuz: 'cal:10', Av: 'cal:11', Elul: 'cal:12',
};
const out = {
  about: `Tanya Yomi (the daily Tanya of Hayom Yom), exported by scripts/export_tanya_yomi.mjs from @hebcal/learning ${version} ` +
    '(dist/esm/tanyaYomi.json.js; BSD-2-Clause; hebcal transcribed it from Sefaria\'s Tanya Yomi calendar). Not hand-edited: ' +
    'regenerate when the package is bumped. regular and leap are the two yearly divisions; a cycle runs 19 Kislev to 18 Kislev ' +
    'and uses the leap division when the Hebrew year in which it began (on 19 Kislev) is a leap year. Each month (keyed by the ' +
    'data\'s cal month sid: Adar and a leap Adar II cal:06, Adar I cal:13) lists, per day from 1, hebcal\'s reference to the ' +
    'paragraph where that day\'s portion starts (book LA SY IT IK KA, chapter:paragraph, or a named section and paragraph, in ' +
    'Sefaria\'s numbering). A portion runs until the next day\'s start; 18 Kislev runs to the end of Kuntres Acharon. When ' +
    'Cheshvan or Kislev has 29 days the 30th\'s portion is learned on the 29th. scripts/tanya_yomi.py reads this file.',
  source: { package: '@hebcal/learning', version, file: 'dist/esm/tanyaYomi.json.js', license: 'BSD-2-Clause' },
};
for (const cycle of ['regular', 'leap']) {
  const months = {};
  for (const [name, refs] of Object.entries(table[cycle])) {
    const sid = MONTH[name];
    if (!sid) throw new Error(`unknown month ${name}`);
    if (months[sid]) throw new Error(`${cycle}: two months map to ${sid}`);
    months[sid] = refs;
  }
  out[cycle] = Object.fromEntries(Object.keys(months).sort().map((k) => [k, months[k]]));
}
// One line per month, so every line stays far under 2,000 characters.
const lines = ['{', ` "about":${JSON.stringify(out.about)},`, ` "source":${JSON.stringify(out.source)},`];
for (const cycle of ['regular', 'leap']) {
  const ks = Object.keys(out[cycle]);
  lines.push(` "${cycle}":{`);
  ks.forEach((k, i) => lines.push(`  "${k}":${JSON.stringify(out[cycle][k])}${i < ks.length - 1 ? ',' : ''}`));
  lines.push(cycle === 'regular' ? ' },' : ' }');
}
lines.push('}');
const dest = join(here, '../data/vocab/tanya_yomi.json');
writeFileSync(dest, lines.join('\n') + '\n');
console.log(`wrote ${dest} (@hebcal/learning ${version})`);
