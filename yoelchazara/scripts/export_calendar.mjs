// The Hebrew calendar the chazara rules read, exported from hebcal (scripts/build.py needs no node):
//
//   node yoelchazara/scripts/export_calendar.mjs        # after `npm ci` in sites/ -> yoelchazara/data/calendar.json
//
// For the years of the recordings: every Shabbos with the parshiyos read (the diaspora's, as in Crown Heights), and the
// Gregorian day of each 1st of the month, so a rule turns "Vayeshev 5743" into a day and a Hebrew day into a civil one.
// The parshiyos are the archive's own sids; months are its cal months (Tishrei 01 … Elul 12, Adar and Adar II 06, Adar I 13).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkg = join(here, '../../sites/node_modules/@hebcal/core');
const meta = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
const { HDate, HebrewCalendar } = await import(pathToFileURL(join(pkg, meta.module ?? 'dist/esm/index.js')).href);

const NAMES = 'bereishis noach lech_lecha vayera chayei_sarah toldos vayetzei vayishlach vayeshev miketz vayigash vayechi shemos vaera bo beshalach yisro mishpatim terumah tetzaveh ki_sisa vayakhel pekudei vayikra tzav shemini tazria metzora acharei kedoshim emor behar bechukosai bamidbar naso behaaloscha shlach korach chukas balak pinchas matos masei devarim vaeschanan eikev reeh shoftim ki_seitzei ki_savo nitzavim vayelech haazinu'.split(' ');
const two = (n) => String(n).padStart(2, '0');
const month = (h) => {            // hebcal: Nisan 1 … Elul 6, Tishrei 7 … Adar (I) 12, Adar II 13
  const m = h.getMonth();
  if (m < 7) return two(m + 6);
  if (m < 12) return two(m - 6);
  return m === 13 || !h.isLeapYear() ? '06' : '13';
};
const iso = (h) => h.greg().toISOString ? `${h.greg().getFullYear()}-${two(h.greg().getMonth() + 1)}-${two(h.greg().getDate())}` : '';
const years = {};
for (let y = 5735; y <= 5755; y++) {
  const sedra = HebrewCalendar.getSedra(y, false);
  const shabbos = [], months = {};
  for (let abs = new HDate(1, 7, y).abs(), end = new HDate(1, 7, y + 1).abs(); abs < end; abs++) {
    const h = new HDate(abs);
    if (h.getDate() === 1) months[month(h)] = iso(h);
    if (h.getDay() !== 6) continue;
    const s = sedra.lookup(h);
    shabbos.push([`${month(h)}-${two(h.getDate())}`, s.chag ? [] : [].concat(s.num).map((n) => `parsha:${NAMES[n - 1]}`)]);
  }
  years[y] = { months, shabbos };
}
writeFileSync(join(here, '../data/calendar.json'),
  `${JSON.stringify({ about: 'The Hebrew calendar of the recordings\' years, exported by scripts/export_calendar.mjs; not hand-edited.', source: { package: '@hebcal/core', version: meta.version }, years: 0 }).slice(0, -2)}{\n${Object.entries(years).map(([y, v]) => ` "${y}":${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
