/**
 * Loading `dist/data/v1/` over HTTP (docs/data-layer.md#how-each-worker-gets-the-files):
 * read `manifest.json` first, then add `?b=<build>` to every other request so one build is
 * never mixed with another. Works in a page, a Web Worker and Node (pass `fetch` to read
 * files, or use an http base).
 */
import {
  DATA_FILES,
  SCHEMA_VERSION,
  detailChunkPath,
  speakerSlicePath,
  workSlicePath,
  type AudioIndex,
  type DetailChunk,
  type Manifest,
  type RecordingDetail,
  type RecordingIndex,
  type SearchEntity,
  type SpeakerId,
  type SpeakerSlice,
  type WorkSlice,
} from '@tlt/data/types';

/** The part of `fetch` the loader uses. */
export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface DataSource {
  /** URL of the `v1/` folder: `/data/v1/`, `https://…/data/v1/`. */
  base: string;
  fetch?: Fetcher;
  /** `manifest.build`, added as `?b=`; set by `loadManifest` in `openData`. */
  build?: string | null;
}

export class DataError extends Error {}

function fail(msg: string): never {
  throw new DataError(`@tlt/data-client: ${msg}`);
}

export function dataUrl(src: DataSource, path: string): string {
  const base = src.base.endsWith('/') ? src.base : src.base + '/';
  return base + path + (src.build ? `?b=${encodeURIComponent(src.build)}` : '');
}

export async function loadJson<T>(src: DataSource, path: string): Promise<T> {
  const url = dataUrl(src, path);
  const res = await (src.fetch ?? ((u: string) => fetch(u)))(url);
  if (!res.ok) fail(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

export async function loadManifest(src: DataSource): Promise<Manifest> {
  const m = await loadJson<Manifest>({ ...src, build: null }, DATA_FILES.manifest);
  if (m?.schema !== SCHEMA_VERSION || typeof m.build !== 'string') fail(`manifest schema ${String(m?.schema)}, expected ${SCHEMA_VERSION}`);
  return m;
}

const COLUMNS = ['id', 't', 'sp', 'd', 'l', 'src', 'f', 'se', 'p', 'c', 'u', 'pl', 'tr'] as const;

export async function loadIndex(src: DataSource): Promise<RecordingIndex> {
  const x = await loadJson<RecordingIndex>(src, DATA_FILES.index);
  for (const k of COLUMNS) if (x[k]?.length !== x.n) fail(`index column ${k} is not ${x.n} long`);
  if (x.dup !== undefined && x.dup.length !== x.n) fail(`index column dup is not ${x.n} long`);
  return x;
}

export async function loadAudio(src: DataSource): Promise<AudioIndex> {
  const x = await loadJson<AudioIndex>(src, DATA_FILES.audio);
  for (const k of ['pb', 'pu', 'lb', 'lu'] as const) if (x[k]?.length !== x.n) fail(`audio column ${k} is not ${x.n} long`);
  return x;
}

export function loadEntities(src: DataSource): Promise<SearchEntity[]> {
  return loadJson<SearchEntity[]>(src, DATA_FILES.entities);
}

export async function loadDetailChunk(src: DataSource, ordinal: number): Promise<DetailChunk> {
  const x = await loadJson<DetailChunk>(src, detailChunkPath(ordinal));
  if (!Array.isArray(x?.rows) || x.rows[0]?.o !== x.first) fail(`bad detail chunk for ordinal ${ordinal}`);
  return x;
}

/** The detail row of one ordinal, or null when the ordinal is past the end of its chunk. */
export async function loadDetail(src: DataSource, ordinal: number): Promise<RecordingDetail | null> {
  const c = await loadDetailChunk(src, ordinal);
  return c.rows[ordinal - c.first] ?? null;
}

/**
 * A slice (types.ts `speakerSlicePath` / `workSlicePath`). With `part`, that one part as
 * stored. Without it, every part: part 1 first, then the rest in parallel, joined into one
 * value whose `rows` are all the slice's rows in ordinal order (`part` 1, `parts` the count).
 */
export function loadSlice(src: DataSource, kind: 'speaker', id: SpeakerId, part?: number): Promise<SpeakerSlice>;
export function loadSlice(src: DataSource, kind: 'work', slug: string, part?: number): Promise<WorkSlice>;
export async function loadSlice(src: DataSource, kind: 'speaker' | 'work', key: SpeakerId | string, part?: number): Promise<SpeakerSlice | WorkSlice> {
  const path = (p: number): string => (kind === 'speaker' ? speakerSlicePath(key as SpeakerId, p) : workSlicePath(String(key), p));
  const one = async (p: number): Promise<SpeakerSlice | WorkSlice> => {
    const x = await loadJson<SpeakerSlice | WorkSlice>(src, path(p));
    if (x.part !== p || !Array.isArray(x.rows)) fail(`${path(p)}: expected part ${p}`);
    return x;
  };
  if (part !== undefined) return one(part);
  const first = await one(1);
  if (first.parts <= 1) return first;
  const rest = await Promise.all(Array.from({ length: first.parts - 1 }, (_, i) => one(i + 2)));
  return { ...first, rows: [first, ...rest].flatMap((x) => x.rows) };
}

/** A loader that reads the manifest once, pins its build, and caches every file it fetched. */
export interface DataClient {
  manifest(): Promise<Manifest>;
  json<T>(path: string): Promise<T>;
  index(): Promise<RecordingIndex>;
  audio(): Promise<AudioIndex>;
  entities(): Promise<SearchEntity[]>;
  detail(ordinal: number): Promise<RecordingDetail | null>;
  /** All parts joined, or one `part` (see `loadSlice`). */
  slice(kind: 'speaker', id: SpeakerId, part?: number): Promise<SpeakerSlice>;
  slice(kind: 'work', slug: string, part?: number): Promise<WorkSlice>;
}

export function openData(src: DataSource): DataClient {
  let manifest: Promise<Manifest> | undefined;
  const cache = new Map<string, Promise<unknown>>();
  const pinned = async (): Promise<DataSource> => ({ ...src, build: (await c.manifest()).build });
  const memo = <T>(key: string, load: (s: DataSource) => Promise<T>): Promise<T> => {
    let p = cache.get(key) as Promise<T> | undefined;
    if (!p) {
      p = pinned().then(load);
      cache.set(key, p);
      p.catch(() => cache.delete(key));
    }
    return p;
  };
  const c: DataClient = {
    manifest: () => {
      manifest ??= loadManifest(src);
      manifest.catch(() => (manifest = undefined));
      return manifest;
    },
    json: (path) => memo(path, (s) => loadJson(s, path)),
    index: () => memo(DATA_FILES.index, loadIndex),
    audio: () => memo(DATA_FILES.audio, loadAudio),
    entities: () => memo(DATA_FILES.entities, loadEntities),
    detail: async (o) => {
      const ch = await memo(detailChunkPath(o), (s) => loadDetailChunk(s, o));
      return ch.rows[o - ch.first] ?? null;
    },
    slice: ((kind: 'speaker' | 'work', key: SpeakerId & string, part?: number) =>
      memo(`${kind}/${key}#${part ?? 'all'}`, (s) => loadSlice(s, kind as 'work', key, part))) as DataClient['slice'],
  };
  return c;
}
