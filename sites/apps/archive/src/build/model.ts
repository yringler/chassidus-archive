/**
 * Loads `dist/data/v1/` (and the two config files) into a `Model` (contract.ts).
 * Node only. Apps read `dist/data/v1/` or the fixture, never another project's folder.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  DATA_FILES, GUIDES_FILE, SPEAKERS_RETIRED_FILE,
  SCHEMA_VERSION,
  type AudioPolicy,
  type CalendarCounts,
  type Cluster,
  type DetailChunk,
  type Facet,
  type Guide,
  type HmCategory,
  type Luach,
  type Manifest,
  type Ordinal,
  type OtzerTerm,
  type Piece,
  type Registry,
  type RecordingDetail,
  type RecordingId,
  type RecordingNotes,
  type RecordingIndex,
  type Series,
  type SiteConfig,
  type Speaker,
  type Subject,
  type SubjectIndex,
  type TanyaYomi,
  type TanyaYomiPortion,
  type Unit,
  type RetiredSeries,
  type RetiredSpeaker,
  type ZichronosSubject,
} from '@tlt/data/types';
import type { MiniSpeakerPage, Model } from './contract';

const EMPTY_GUIDES: readonly Guide[] = [];

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

function group<K, V>(items: Iterable<V>, key: (v: V) => K | undefined): Map<K, V[]> {
  const m = new Map<K, V[]>();
  for (const v of items) {
    const k = key(v);
    if (k === undefined) continue;
    let l = m.get(k);
    if (!l) m.set(k, (l = []));
    l.push(v);
  }
  return m;
}

/**
 * The collection's speaker pages by speaker (`Model.miniPages`), from its registry (`dist/mini/sites.json`);
 * empty without the file. Registry order: site slug, then path.
 */
export function miniPagesOf(registryFile: string | null): Map<number, MiniSpeakerPage[]> {
  const out = new Map<number, MiniSpeakerPage[]>();
  if (!registryFile || !existsSync(registryFile)) return out;
  const reg = readJson<Registry>(registryFile);
  for (const e of [...reg.sites].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)))
    for (const p of e.speaker_pages ?? []) {
      const l = out.get(p.speaker) ?? [];
      l.push({ slug: e.slug, site: e.name, path: p.path, title: p.title });
      out.set(p.speaker, l);
    }
  return out;
}

/**
 * `dataDir` = a `v1/` folder; `configDir` = `sites/config`; `registryFile` = the collection's `sites.json`
 * (`Model.miniPages`; none: no collection links).
 */
export function loadModel(dataDir: string, configDir: string, registryFile: string | null = null): Model {
  const f = <T>(p: string) => readJson<T>(join(dataDir, p));
  const manifest = f<Manifest>(DATA_FILES.manifest);
  if (manifest.schema !== SCHEMA_VERSION) throw new Error(`manifest schema ${manifest.schema}, expected ${SCHEMA_VERSION}`);
  const index = f<RecordingIndex>(DATA_FILES.index);
  const rows: RecordingDetail[] = [];
  for (const file of manifest.files.filter((x) => x.path.startsWith('recordings/detail/')).sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const ch = f<DetailChunk>(file.path);
    for (const r of ch.rows) rows[r.o] = r;
  }
  if (rows.length !== index.n) throw new Error(`detail rows ${rows.length} != index n ${index.n}`);
  for (let o = 0; o < rows.length; o++) if (rows[o]?.o !== o) throw new Error(`detail row for ordinal ${o} missing`);

  const speakers = f<Speaker[]>(DATA_FILES.speakers);
  const subjects = f<Subject[]>(DATA_FILES.subjects);
  const series = f<Series[]>(DATA_FILES.series);
  const pieces = f<Piece[]>(DATA_FILES.pieces);
  const clusters = f<Cluster[]>(DATA_FILES.clusters);
  const units = f<Unit[]>(DATA_FILES.units);
  const hmCategories = f<HmCategory[]>(DATA_FILES.hmCategories);
  const otzerTerms = f<OtzerTerm[]>(DATA_FILES.otzerTerms);
  const luach = f<Luach>(DATA_FILES.luach);
  const calendarCounts = f<CalendarCounts>(DATA_FILES.calendarCounts);
  // Pipeline d1-10: absent in older builds and the fixture.
  const tanyaYomi = manifest.files.some((x) => x.path === DATA_FILES.tanyaYomi) ? f<TanyaYomi>(DATA_FILES.tanyaYomi) : null;
  // Pipeline d1-11: absent in older builds and the fixture.
  const zichronosSubjects = manifest.files.some((x) => x.path === DATA_FILES.zichronosSubjects) ? f<ZichronosSubject[]>(DATA_FILES.zichronosSubjects) : [];
  // Row 26: absent in older builds and the fixture.
  const seriesRetired = manifest.files.some((x) => x.path === DATA_FILES.seriesRetired) ? f<RetiredSeries[]>(DATA_FILES.seriesRetired) : [];
  const speakersRetired = manifest.files.some((x) => x.path === SPEAKERS_RETIRED_FILE) ? f<RetiredSpeaker[]>(SPEAKERS_RETIRED_FILE) : [];
  const portionByTyid = new Map<number, TanyaYomiPortion>((tanyaYomi?.portions ?? []).map((p) => [p.tyid, p]));
  const site = readJson<SiteConfig>(join(configDir, 'site.json'));
  const policy = readJson<AudioPolicy>(join(configDir, 'audio-policy.json'));

  // The notes lie beside the data they were built with: dist/notes/v1 for dist/data/v1.
  const notesDir = join(dataDir, '../../notes/v1');
  const byId = new Map(rows.map((r) => [r.id, r]));
  const guidesOf = new Map<RecordingId, Guide[]>();
  if (manifest.files.some((f) => f.path === GUIDES_FILE))
    for (const g of readJson<Guide[]>(join(dataDir, GUIDES_FILE))) for (const c of g.classes) guidesOf.set(c.id, [...(guidesOf.get(c.id) ?? []), g]);
  const speakerById = new Map(speakers.map((s) => [s.id, s]));
  const subjectBySid = new Map(subjects.map((s) => [s.sid, s]));
  const seriesById = new Map(series.map((s) => [s.id, s]));
  const unitById = new Map(units.map((u) => [u.uid, u]));
  const pieceBySid = new Map(pieces.map((p) => [p.sid, p]));
  const clusterById = new Map(clusters.map((c) => [c.id, c]));
  const hmById = new Map(hmCategories.map((c) => [c.id, c]));
  const otzerById = new Map(otzerTerms.map((t) => [t.id, t]));

  const bySubject = new Map<SubjectIndex, Ordinal[]>();
  const bySpeaker = new Map<number | null, Ordinal[]>();
  for (let o = 0; o < index.n; o++) {
    for (const i of index.f[o]!) {
      let l = bySubject.get(i);
      if (!l) bySubject.set(i, (l = []));
      l.push(o);
    }
    const sp = index.sp[o] ?? null;
    let l = bySpeaker.get(sp);
    if (!l) bySpeaker.set(sp, (l = []));
    l.push(o);
  }
  const subjChildren = group(subjects, (s) => s.parent ?? -1);
  const childIdx = new Map<number, SubjectIndex[]>();
  for (const [k, list] of subjChildren) {
    list.sort((a, b) => a.ord - b.ord || (a.sid < b.sid ? -1 : a.sid > b.sid ? 1 : 0));
    childIdx.set(k, list.map((s) => s.i));
  }
  const hmKids = group(hmCategories, (c) => c.parent ?? -1);
  const otzerKids = group(otzerTerms, (t) => t.parent ?? -1);
  const facetSubjects = group(
    subjects.filter((s) => s.recordings > 0),
    (s) => s.facet,
  );
  const EMPTY: readonly never[] = Object.freeze([]);
  const mini = miniPagesOf(registryFile);

  const subject = (s: string | number | null | undefined): Subject | undefined =>
    s === null || s === undefined ? undefined : typeof s === 'number' ? subjects[s] : subjectBySid.get(s);

  return {
    manifest,
    site,
    policy,
    index,
    rows,
    speakers,
    subjects,
    series,
    pieces,
    clusters,
    units,
    hmCategories,
    otzerTerms,
    luach,
    calendarCounts,
    tanyaYomi,
    zichronosSubjects,
    seriesRetired,
    speakersRetired,
    miniPages: (id) => mini.get(id) ?? EMPTY,
    notes: (id) => (byId.get(id)?.transcript ? readJson<RecordingNotes>(join(notesDir, `${id}.json`)) : undefined),
    guides: (id) => guidesOf.get(id) ?? EMPTY_GUIDES,
    recording: (id) => (typeof id === 'number' ? rows[id] : byId.get(id)),
    speaker: (id) => (id === null || id === undefined ? undefined : speakerById.get(id)),
    subject,
    seriesById: (id) => (id === null || id === undefined ? undefined : seriesById.get(id)),
    unit: (uid) => (uid === null || uid === undefined ? undefined : unitById.get(uid)),
    piece: (sid) => (sid === null || sid === undefined ? undefined : pieceBySid.get(sid)),
    cluster: (id) => (id === null || id === undefined ? undefined : clusterById.get(id)),
    hmCategory: (id) => (id === null || id === undefined ? undefined : hmById.get(id)),
    otzerTerm: (id) => (id === null || id === undefined ? undefined : otzerById.get(id)),
    children: (p) => childIdx.get(p ?? -1) ?? EMPTY,
    ancestors: (i) => {
      const out: Subject[] = [];
      const seen = new Set<number>();
      for (let s = subjects[i]; s && !seen.has(s.i); s = s.parent === null ? undefined : subjects[s.parent]) {
        seen.add(s.i);
        out.unshift(s);
      }
      return out;
    },
    bySubject: (i) => bySubject.get(i) ?? EMPTY,
    bySpeaker: (id) => bySpeaker.get(id) ?? EMPTY,
    bySeries: (id) => seriesById.get(id)?.r ?? EMPTY,
    hmChildren: (p) => hmKids.get(p ?? -1)?.map((c) => c.id) ?? EMPTY,
    otzerChildren: (p) => otzerKids.get(p ?? -1)?.map((t) => t.id) ?? EMPTY,
    facetSubjects: (facet: Facet) => facetSubjects.get(facet)?.map((s) => s.i) ?? EMPTY,
    tanyaPortions: (sid) =>
      (tanyaYomi?.by_sid[sid] ?? []).map((t) => portionByTyid.get(t)).filter((p): p is TanyaYomiPortion => !!p),
    tanyaPortion: (tyid) => portionByTyid.get(tyid),
  };
}
