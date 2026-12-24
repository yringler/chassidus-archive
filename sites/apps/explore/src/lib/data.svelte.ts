/**
 * The data store: every file of `dist/data/v1/` the explorer reads, loaded through
 * `@tlt/data-client` (manifest first, `?b=<build>` on everything else, one fetch per file).
 *
 * Loading order (concept-interactive.md, "Loading order"): `start()` loads the manifest and
 * the two calendar files (a few KB) so the Today view can draw at once, then the index, the
 * speakers and the subject tree in the background. Everything else loads when a view asks
 * for it with `await data.load('series', 'units')`. Fields are `$state.raw`: reading one in
 * a template or `$derived` re-runs when the file arrives; the objects themselves are never
 * mutated, so do not mutate them either.
 */
import {
  DATA_FILES,
  type CalendarCounts,
  type Cluster,
  type Luach,
  type LuachDay,
  type Manifest,
  type Ordinal,
  type Piece,
  type RecordingDetail,
  type RecordingId,
  type RecordingIndex,
  type SearchEntity,
  isRebbe,
  type Series,
  type SeriesId,
  type Sid,
  type Speaker,
  type SpeakerId,
  type Subject,
  type SubjectIndex,
  type TanyaYomi,
  type TanyaYomiPortion,
  type Unit,
  type UnitId,
  type ZichronosSubject,
} from '@tlt/data/types';
import { openData, type DataClient } from '@tlt/data-client';
import { DATA_BASE } from './config';
import { portionMap, portionsOf } from './tanya';

/** The files `load()` knows. `index` is `recordings/index.json`. */
export type DataName =
  | 'manifest'
  | 'luach'
  | 'counts'
  | 'index'
  | 'speakers'
  | 'subjects'
  | 'series'
  | 'units'
  | 'pieces'
  | 'clusters'
  | 'entities'
  | 'tanyaYomi'
  | 'zichronos';

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

/** One index row as an object (a view of the columns; build it only for rows you draw). */
export interface Row {
  o: Ordinal;
  id: RecordingId;
  title: string;
  sp: SpeakerId | null;
  d: number | null;
  l: RecordingIndex['l'][number];
  src: RecordingIndex['src'][number];
  f: SubjectIndex[];
  se: SeriesId | null;
  p: number | null;
  c: Ordinal | null;
  u: UnitId | null;
  pl: boolean;
}

const PATHS: Record<Exclude<DataName, 'manifest'>, string> = {
  luach: DATA_FILES.luach,
  counts: DATA_FILES.calendarCounts,
  index: DATA_FILES.index,
  speakers: DATA_FILES.speakers,
  subjects: DATA_FILES.subjects,
  series: DATA_FILES.series,
  units: DATA_FILES.units,
  pieces: DATA_FILES.pieces,
  clusters: DATA_FILES.clusters,
  entities: DATA_FILES.entities,
  tanyaYomi: DATA_FILES.tanyaYomi,
  zichronos: DATA_FILES.zichronosSubjects,
};

export class DataStore {
  readonly client: DataClient;

  manifest = $state.raw<Manifest | null>(null);
  luach = $state.raw<Luach | null>(null);
  counts = $state.raw<CalendarCounts | null>(null);
  index = $state.raw<RecordingIndex | null>(null);
  speakers = $state.raw<Speaker[] | null>(null);
  subjects = $state.raw<Subject[] | null>(null);
  series = $state.raw<Series[] | null>(null);
  units = $state.raw<Unit[] | null>(null);
  pieces = $state.raw<Piece[] | null>(null);
  clusters = $state.raw<Cluster[] | null>(null);
  entities = $state.raw<SearchEntity[] | null>(null);
  /** `calendar/tanya-yomi.json`; stays null in a build without it (older builds, the fixture). */
  tanyaYomi = $state.raw<TanyaYomi | null>(null);
  /** `sources/zichronos-subjects.json`, Rabbi Seligson's index; stays null in a build without it (before d1-11, the fixture). */
  zichronos = $state.raw<ZichronosSubject[] | null>(null);

  /** Per file: idle → loading → ready | error. */
  status = $state<Record<DataName, LoadState>>({
    manifest: 'idle', luach: 'idle', counts: 'idle', index: 'idle', speakers: 'idle', subjects: 'idle',
    series: 'idle', units: 'idle', pieces: 'idle', clusters: 'idle', entities: 'idle', tanyaYomi: 'idle',
    zichronos: 'idle',
  });
  /** The last load error, for the shell's banner. */
  error = $state<string | null>(null);

  // Lookups, built once when their file arrives (plain maps, not reactive themselves;
  // read the matching field first in reactive code so it re-runs).
  #byId = new Map<RecordingId, Ordinal>();
  #speakerById = new Map<SpeakerId, Speaker>();
  #subjectBySid = new Map<Sid, Subject>();
  #children = new Map<SubjectIndex | null, Subject[]>();
  #seriesById = new Map<SeriesId, Series>();
  #unitById = new Map<UnitId, Unit>();
  #dayByDate = new Map<string, LuachDay>();
  #portionByTyid = new Map<number, TanyaYomiPortion>();
  #pending = new Map<DataName, Promise<void>>();

  constructor(base = DATA_BASE, fetcher?: typeof fetch) {
    this.client = openData(fetcher ? { base, fetch: fetcher } : { base });
  }

  /** Starts the app's loading sequence; resolves when the first view's small files are in. */
  async start(): Promise<void> {
    const first = this.load('manifest', 'luach', 'counts');
    first.then(
      () => void this.load('index', 'speakers').then(() => this.load('subjects', 'series', 'units')).catch(() => {}),
      () => {},
    );
    return first;
  }

  /** Loads files (each once; concurrent calls share the fetch). Rejects if any fails. */
  async load(...names: DataName[]): Promise<void> {
    await Promise.all(names.map((n) => this.#one(n)));
  }

  #one(name: DataName): Promise<void> {
    let p = this.#pending.get(name);
    if (p) return p;
    this.status[name] = 'loading';
    p = this.#fetch(name).then(
      () => {
        this.status[name] = 'ready';
      },
      (e: unknown) => {
        this.status[name] = 'error';
        this.error = e instanceof Error ? e.message : String(e);
        this.#pending.delete(name);
        throw e;
      },
    );
    this.#pending.set(name, p);
    return p;
  }

  async #fetch(name: DataName): Promise<void> {
    const c = this.client;
    switch (name) {
      case 'manifest':
        this.manifest = await c.manifest();
        return;
      case 'index': {
        const x = await c.index();
        this.#byId = new Map(x.id.map((id, o) => [id, o]));
        this.index = x;
        return;
      }
      case 'speakers': {
        const x = await c.json<Speaker[]>(PATHS.speakers);
        this.#speakerById = new Map(x.map((s) => [s.id, s]));
        this.speakers = x;
        return;
      }
      case 'subjects': {
        const x = await c.json<Subject[]>(PATHS.subjects);
        this.#subjectBySid = new Map(x.map((s) => [s.sid, s]));
        const ch = new Map<SubjectIndex | null, Subject[]>();
        for (const s of x) {
          const l = ch.get(s.parent);
          if (l) l.push(s);
          else ch.set(s.parent, [s]);
        }
        for (const l of ch.values()) l.sort((a, b) => a.ord - b.ord || a.i - b.i);
        this.#children = ch;
        this.subjects = x;
        return;
      }
      case 'series': {
        const x = await c.json<Series[]>(PATHS.series);
        this.#seriesById = new Map(x.map((s) => [s.id, s]));
        this.series = x;
        return;
      }
      case 'units': {
        const x = await c.json<Unit[]>(PATHS.units);
        this.#unitById = new Map(x.map((u) => [u.uid, u]));
        this.units = x;
        return;
      }
      case 'luach': {
        const x = await c.json<Luach>(PATHS.luach);
        this.#dayByDate = new Map(x.days.map((d) => [d.d, d]));
        this.luach = x;
        return;
      }
      case 'counts':
        this.counts = await c.json<CalendarCounts>(PATHS.counts);
        return;
      case 'pieces':
        this.pieces = await c.json<Piece[]>(PATHS.pieces);
        return;
      case 'clusters':
        this.clusters = await c.json<Cluster[]>(PATHS.clusters);
        return;
      case 'entities':
        this.entities = await c.entities();
        return;
      case 'tanyaYomi': {
        // Optional (pipeline d1-10): a build without it, or a failed fetch, leaves it null
        // without the shell's error banner.
        try {
          const m = await c.manifest();
          if (!m.files.some((f) => f.path === PATHS.tanyaYomi)) return;
          const x = await c.json<TanyaYomi>(PATHS.tanyaYomi);
          this.#portionByTyid = portionMap(x);
          this.tanyaYomi = x;
        } catch {
          this.tanyaYomi = null;
        }
        return;
      }
      case 'zichronos': {
        // Optional (pipeline d1-11), like tanyaYomi.
        try {
          const m = await c.manifest();
          if (!m.files.some((f) => f.path === PATHS.zichronos)) return;
          this.zichronos = await c.json<ZichronosSubject[]>(PATHS.zichronos);
        } catch {
          this.zichronos = null;
        }
        return;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Lookups. Each returns undefined/null until its file is loaded.

  /** The ordinal of a recording id (needs `index`). */
  ordinalOf(id: RecordingId): Ordinal | undefined {
    void this.index;
    return this.#byId.get(id);
  }

  /** One index row as an object (needs `index`). */
  row(o: Ordinal): Row | null {
    const x = this.index;
    if (!x || o < 0 || o >= x.n) return null;
    return {
      o,
      id: x.id[o]!,
      title: x.t[o]!,
      sp: x.sp[o] ?? null,
      d: x.d[o] ?? null,
      l: x.l[o] ?? null,
      src: x.src[o]!,
      f: x.f[o] ?? [],
      se: x.se[o] ?? null,
      p: x.p[o] ?? null,
      c: x.c[o] ?? null,
      u: x.u[o] ?? null,
      pl: x.pl[o] === 1,
    };
  }

  /** The canonical ordinal of a row (itself unless it is a copy). */
  canonicalOf(o: Ordinal): Ordinal {
    return this.index?.c[o] ?? o;
  }

  speaker(id: SpeakerId | null | undefined): Speaker | undefined {
    void this.speakers;
    return id == null ? undefined : this.#speakerById.get(id);
  }

  /** The Rebbe's own rows (the Rebbe, Sicha Yomi): shown first and apart, never ranked or counted among the teachers. */
  isRebbe(id: SpeakerId | null | undefined): boolean {
    return isRebbe(this.speaker(id));
  }
  /** Sorts the Rebbe before everyone else; 0 between two teachers. */
  rebbeFirst(a: SpeakerId | null | undefined, b: SpeakerId | null | undefined): number {
    return Number(this.isRebbe(b)) - Number(this.isRebbe(a));
  }

  subject(i: SubjectIndex | null | undefined): Subject | undefined {
    return i == null ? undefined : this.subjects?.[i];
  }

  subjectBySid(sid: Sid): Subject | undefined {
    void this.subjects;
    return this.#subjectBySid.get(sid);
  }

  /** Children of a subject in sibling order (`ord`); `null` gives the roots. */
  childrenOf(i: SubjectIndex | null): readonly Subject[] {
    void this.subjects;
    return this.#children.get(i) ?? [];
  }

  seriesOf(id: SeriesId | null | undefined): Series | undefined {
    void this.series;
    return id == null ? undefined : this.#seriesById.get(id);
  }

  unit(uid: UnitId | null | undefined): Unit | undefined {
    void this.units;
    return uid == null ? undefined : this.#unitById.get(uid);
  }

  /** The luach day of a civil date `YYYY-MM-DD` (needs `luach`). */
  day(date: string): LuachDay | undefined {
    void this.luach;
    return this.#dayByDate.get(date);
  }

  /** A Tanya Yomi portion by `tyid` (needs `tanyaYomi`). */
  portion(tyid: number): TanyaYomiPortion | undefined {
    void this.tanyaYomi;
    return this.#portionByTyid.get(tyid);
  }

  /** The daily-Tanya portions inside a chapter (`by_sid`; needs `tanyaYomi`), each a part of it. */
  portionsOf(sid: Sid): TanyaYomiPortion[] {
    return portionsOf(this.tanyaYomi, this.#portionByTyid, sid);
  }

  /** The full detail row (fetches its 500-row chunk once). */
  detail(o: Ordinal): Promise<RecordingDetail | null> {
    return this.client.detail(o);
  }

  /** The build id once the manifest is in. */
  get build(): string | null {
    return this.manifest?.build ?? null;
  }
}

export const data = new DataStore();

/** Today's civil date in the user's time zone, `YYYY-MM-DD`. */
export function todayIso(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
