/** Test helpers: read the P0 fixture (packages/data/fixtures/v1/) through the loader's `fetch` hook. */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type {
  DetailChunk, RecordingDetail, RecordingIndex, SearchEntity, Speaker, Subject, AudioIndex, Series,
} from '@tlt/data/types';
import type { Fetcher } from '../src/load';

export const V1 = resolve(import.meta.dirname, '../../data/fixtures/v1');

export function read<T>(path: string): T {
  return JSON.parse(readFileSync(join(V1, path), 'utf8')) as T;
}

/** Serves `file:` style paths under `base` from the fixture folder, ignoring `?b=`; records every URL asked for. */
export function fixtureFetch(log: string[] = []): Fetcher {
  return async (url) => {
    log.push(url);
    const path = url.replace(/^fixture:\/v1\//, '').replace(/\?.*$/, '');
    try {
      const text = readFileSync(join(V1, path), 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(text) as unknown };
    } catch {
      return { ok: false, status: 404, json: async () => null };
    }
  };
}

export const fx = {
  index: read<RecordingIndex>('recordings/index.json'),
  audio: read<AudioIndex>('recordings/audio.json'),
  rows: read<DetailChunk>('recordings/detail/000.json').rows as RecordingDetail[],
  entities: read<SearchEntity[]>('search/entities.json'),
  subjects: read<Subject[]>('subjects.json'),
  speakers: read<Speaker[]>('speakers.json'),
  series: read<Series[]>('series.json'),
};

export function row(id: string): RecordingDetail {
  const r = fx.rows.find((x) => x.id === id);
  if (!r) throw new Error(`no fixture row ${id}`);
  return r;
}
