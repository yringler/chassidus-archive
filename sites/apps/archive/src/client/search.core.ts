/**
 * The search worker's logic, without the worker plumbing (so Node tests can run it on the
 * fixture). Matching, normalization and ranking are @tlt/data-client's; this file only
 * assembles them for the archive's search page (concept-static.md, "Search"):
 *
 * - entities first: `searchEntities` over `search/entities.json`;
 * - then recordings: title matches (`searchRecordings`), followed by the recordings of the
 *   best entity when it is a subject, speaker or series, so an English query finds
 *   Hebrew-titled recordings through the entity it names ("tanya 27" → the section → its
 *   recordings);
 * - copies (non-canonical members of a tier-A cluster) are left out;
 * - filters: speaker, language, duration bucket, each counted with its own group left out.
 */
import { isRebbe, type LangCode, type RecordingId, type RecordingIndex, type SearchEntity, type Speaker, type Src } from '@tlt/data/types';
import { durationBucket, prepareEntities, prepareTitles, searchEntities, searchRecordings, type EntitySearch } from '@tlt/data-client';

export interface Query {
  /** Request id, echoed back. */
  id: number;
  q: string;
  /** Speaker id, or `0` for "no speaker"; absent = any. */
  sp?: number;
  l?: LangCode;
  /** Duration bucket (index into DURATION_BUCKETS). */
  dur?: number;
  /** Recordings to return (default 50). */
  n?: number;
  /** Entities only (the header box's suggestions). */
  ent?: boolean;
}

export interface EntityOut {
  k: SearchEntity['k'];
  /** Subject facet. */
  f?: string;
  he: string | null;
  en: string | null;
  path: string;
  r: number;
}

export interface RecordingOut {
  id: RecordingId;
  t: string;
  /** Speaker names [he, en]. */
  sp: [string | null, string | null] | null;
  d: number | null;
  l: LangCode | null;
  p: number | null;
  src: Src;
}

export interface Counts {
  /** [speaker id (0 = none), name he, name en, count], by count; at most 40. */
  sp: [number, string | null, string | null, number][];
  l: [LangCode, number][];
  dur: [number, number][];
}

export interface Answer {
  id: number;
  e: EntityOut[];
  /** Absent in the first (entities-only) answer. */
  r?: RecordingOut[];
  total?: number;
  c?: Counts;
}

export interface Loaded {
  es: EntitySearch;
  index?: RecordingIndex;
  titles?: string[];
  speakers?: Map<number, Speaker>;
}

export function prepare(entities: readonly SearchEntity[]): Loaded {
  return { es: prepareEntities(entities) };
}

export function addIndex(x: Loaded, index: RecordingIndex, speakers: readonly Speaker[]): void {
  x.index = index;
  x.titles = prepareTitles(index);
  x.speakers = new Map(speakers.map((s) => [s.id, s]));
}

export function entities(x: Loaded, q: Query): Answer {
  const hits = searchEntities(x.es, q.q, q.ent ? 8 : 12);
  return {
    id: q.id,
    e: hits.map(({ entity: e }) => ({
      k: e.k,
      ...(e.k === 'subject' && { f: e.facet }),
      he: e.he,
      en: e.en,
      path: e.path,
      r: e.r,
    })),
  };
}

export function recordings(x: Loaded, q: Query, first: Answer): Answer {
  const ix = x.index!;
  const titles = x.titles!;
  const own = searchRecordings(ix, titles, q.q, { limit: Infinity }).ordinals;
  // The best entity's recordings, after the title matches.
  const top = searchEntities(x.es, q.q, 1)[0]?.entity;
  const extra: number[] = [];
  if (top) {
    const seen = new Set(own);
    const part = (o: number) => ix.p[o] ?? Infinity;
    for (let o = 0; o < ix.n; o++) {
      if (seen.has(o)) continue;
      const hit =
        top.k === 'subject' ? ix.f[o]!.includes(top.id) : top.k === 'speaker' ? ix.sp[o] === top.id : ix.se[o] === top.id;
      if (hit) extra.push(o);
    }
    extra.sort((a, b) => part(a) - part(b) || a - b);
  }
  const all = own.concat(extra).filter((o) => ix.c[o] == null);

  const c: Counts = { sp: [], l: [], dur: [] };
  const csp = new Map<number, number>();
  const cl = new Map<LangCode, number>();
  const cd = new Map<number, number>();
  const out: number[] = [];
  for (const o of all) {
    const sp = ix.sp[o] ?? 0;
    const l = ix.l[o];
    const d = ix.d[o];
    const b = d == null ? -1 : durationBucket(d);
    const okS = q.sp === undefined || q.sp === sp;
    const okL = q.l === undefined || q.l === l;
    const okD = q.dur === undefined || q.dur === b;
    if (okL && okD) csp.set(sp, (csp.get(sp) ?? 0) + 1);
    if (okS && okD && l) cl.set(l, (cl.get(l) ?? 0) + 1);
    if (okS && okL && b >= 0) cd.set(b, (cd.get(b) ?? 0) + 1);
    if (okS && okL && okD) out.push(o);
  }
  for (const [id, n] of csp) {
    const s = x.speakers!.get(id);
    c.sp.push([id, s?.name_he ?? null, s?.name_en ?? null, n]);
  }
  // The Rebbe first, then the teachers by count.
  const his = (id: number) => Number(isRebbe(x.speakers!.get(id)));
  c.sp.sort((a, b) => his(b[0]) - his(a[0]) || b[3] - a[3] || a[0] - b[0]).splice(40);
  c.l = [...cl].sort((a, b) => b[1] - a[1]);
  c.dur = [...cd].sort((a, b) => a[0] - b[0]);

  const r = out.slice(0, q.n ?? 50).map((o): RecordingOut => {
    const s = x.speakers!.get(ix.sp[o] ?? -1);
    return {
      id: ix.id[o]!,
      t: ix.t[o]!,
      sp: s ? [s.name_he, s.name_en] : null,
      d: ix.d[o] ?? null,
      l: ix.l[o] ?? null,
      p: ix.p[o] ?? null,
      src: ix.src[o]!,
    };
  });
  return { ...first, r, total: out.length, c };
}
