/** The committed fixture (packages/data/fixtures/v1), read from disk. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RecordingIndex, Series, Subject, Unit } from '@tlt/data/types';

const dir = join(__dirname, '../../../../packages/data/fixtures/v1');
export const read = <T>(p: string): T => JSON.parse(readFileSync(join(dir, p), 'utf8')) as T;
export const index = read<RecordingIndex>('recordings/index.json');
export const units = read<Unit[]>('units.json');
export const series = read<Series[]>('series.json');
export const subjects = read<Subject[]>('subjects.json');
export const ctx = {
  index,
  unit: (u: number) => units.find((x) => x.uid === u),
  series: (s: string) => series.find((x) => x.id === s),
  subjects,
};
export const ord = (id: string) => index.id.indexOf(id);
