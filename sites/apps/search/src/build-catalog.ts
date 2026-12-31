/** Writes `dist/search/` (catalog.ts) from the data build: `npm run catalog --workspace @tlt/search`. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { CalendarCounts, FollowChapter, Luach, Manifest, RecordingIndex, Speaker, Subject } from '@tlt/data/types';
import { makeCatalog, makeTexts } from './catalog';
import { makeLuach } from './when';

const DIST = resolve(import.meta.dirname, '../../../dist');
const from = resolve(process.argv[2] ?? join(DIST, 'data/v1'));
const read = <T>(f: string): T => JSON.parse(readFileSync(join(from, f), 'utf8')) as T;
const x = read<RecordingIndex>('recordings/index.json');
const subjects = read<Subject[]>('subjects.json');
const c = makeCatalog(read<Manifest>('manifest.json').build, x, read<Speaker[]>('speakers.json'), subjects);
if (!c.id.length) throw new Error(`${from} has no recordings`);
const follow = join(from, 'follow');
const chapters = existsSync(follow) ? readdirSync(follow).map((f) => read<FollowChapter>(`follow/${f}`)) : [];
const { texts, taught } = makeTexts(chapters, c, x.id);

const OUT = join(DIST, 'search');
rmSync(OUT, { recursive: true, force: true });
const write = (f: string, what: unknown): number => {
  const text = JSON.stringify(what);
  mkdirSync(dirname(join(OUT, f)), { recursive: true });
  writeFileSync(join(OUT, f), text);
  return text.length;
};
const size = write('catalog.json', c);
write('texts.json', texts);
const luach = makeLuach(read<Luach>('calendar/luach.json'), read<CalendarCounts>('calendar/counts.json'), x, subjects);
write('calendar.json', luach);
for (const [file, t] of taught) write(`texts${file}`, t);
console.log(`${c.id.length} recordings in ${(size / 1e6).toFixed(1)} million characters, ${taught.size} of ${chapters.length} texts, ${Object.keys(luach.about).length} parshiyos and days with classes that have notes`);
