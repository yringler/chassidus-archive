/**
 * `npm run verify`: checks `dist/data/v1/` (docs/data-layer.md#verify, build-plan.md D1).
 * Returns the problems found (empty = pass) and prints the counts.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { AUDIO_MARKERS, audioHosts } from './audio';
import * as C from './check';
import { readDataset, readJson, sha256 } from './io';
import { linkable } from './sources';
import type { Summary, TeacherAudio, USubject } from './inputs';
import {
  AIDS_FILE, DATA_FILES, GUIDES_FILE, SPEAKERS_RETIRED_FILE, SLICE_PART_ROWS, speakerSlicePath, workSlicePath,
  type Aids, type AudioIndex, type CalendarCounts, type Cluster, type Course, type DetailChunk, type FollowChapter, type Guide, type Luach, type Manifest, type Piece, type PlaySource, type RetiredSeries, type RetiredSpeaker, type TanyaYomi,
  type RecordingDetail, type RecordingIndex, type SearchEntity, type Series, type SiteConfig, type Speaker, type SpeakerSlice,
  type Subject, type Unit, type WorkSlice, type ZichronosSubject,
  DRIVE_SRCS, type Src,
} from './types';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const WORKERS_MAX_FILE_BYTES = 25 * 1024 * 1024;
/** 1,009 of them are the chapters of the Rambam in `follow/`. */
export const MAX_FILES = 3000;
const SLUG = /^[a-z0-9/_-]+$/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export interface VerifyResult {
  problems: string[];
  /**
   * Size budgets of docs/data-layer.md and build-plan.md D1 that the real data exceeds
   * under the frozen contract (full detail rows in slices; string-typed index columns).
   * They fail only with `strict`; the Workers limits are always hard failures.
   */
  overBudget: string[];
  report: string[];
}

export function verify(sitesRoot: string, dir: string, strict = false): VerifyResult {
  const problems: string[] = [];
  const overBudget: string[] = [];
  const budget = (msg: string): void => void (strict ? problems : overBudget).push(msg);
  const report: string[] = [];
  const bad = (msg: string): void => void (problems.length < 200 && problems.push(msg));
  const text = new Map<string, string>();
  const read = <T>(path: string): T => {
    let t = text.get(path);
    if (t === undefined) text.set(path, (t = readFileSync(join(dir, path), 'utf8')));
    return JSON.parse(t) as T;
  };
  const check = (c: C.Check, v: unknown, at: string): void => {
    const errs: string[] = [];
    c(v, at, errs);
    for (const e of errs.slice(0, 10)) bad(`type: ${e}`);
  };

  // ---- files, sizes, hashes
  const onDisk = walk(dir).map((p) => relative(dir, p).replaceAll('\\', '/')).sort();
  const manifest = read<Manifest>(DATA_FILES.manifest);
  check(C.ManifestC, manifest, 'manifest.json');
  const listed = manifest.files.map((f) => f.path);
  const mb = readFileSync(join(dir, DATA_FILES.manifest)).length;
  if (mb > 40 * 1024) budget(`manifest.json: ${mb} bytes, budget 40 KB`);
  const expected = onDisk.filter((p) => p !== DATA_FILES.manifest);
  if (JSON.stringify(listed) !== JSON.stringify(expected)) bad('manifest.files does not list exactly the files on disk, sorted');
  if (onDisk.length >= MAX_FILES) bad(`${onDisk.length} files, limit ${MAX_FILES}`);
  let total = 0;
  let largest = { path: '', bytes: 0 };
  for (const p of onDisk) {
    const b = readFileSync(join(dir, p));
    total += b.length;
    if (b.length > largest.bytes) largest = { path: p, bytes: b.length };
    if (b.length > MAX_FILE_BYTES) budget(`${p}: ${b.length} bytes, budget 5 MiB`);
    if (b.length > WORKERS_MAX_FILE_BYTES) bad(`${p}: over the Workers 25 MiB limit`);
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) bad(`${p}: has a BOM`);
    const m = manifest.files.find((f) => f.path === p);
    if (m && (m.bytes !== b.length || m.sha256 !== sha256(b))) bad(`${p}: bytes or sha256 differ from the manifest`);
  }

  // ---- runtime type checks (every row of every file)
  const index = read<RecordingIndex>(DATA_FILES.index);
  const audio = read<AudioIndex>(DATA_FILES.audio);
  const speakers = read<Speaker[]>(DATA_FILES.speakers);
  const subjects = read<Subject[]>(DATA_FILES.subjects);
  const series = read<Series[]>(DATA_FILES.series);
  const pieces = read<Piece[]>(DATA_FILES.pieces);
  const clusters = read<Cluster[]>(DATA_FILES.clusters);
  const units = read<Unit[]>(DATA_FILES.units);
  const entities = read<SearchEntity[]>(DATA_FILES.entities);
  const luach = read<Luach>(DATA_FILES.luach);
  const calCounts = read<CalendarCounts>(DATA_FILES.calendarCounts);
  check(C.RecordingIndexC, index, DATA_FILES.index);
  check(C.AudioIndexC, audio, DATA_FILES.audio);
  check(C.arr(C.SpeakerC), speakers, DATA_FILES.speakers);
  check(C.arr(C.SubjectC), subjects, DATA_FILES.subjects);
  check(C.arr(C.SeriesC), series, DATA_FILES.series);
  check(C.arr(C.PieceC), pieces, DATA_FILES.pieces);
  check(C.arr(C.ClusterC), clusters, DATA_FILES.clusters);
  check(C.arr(C.UnitC), units, DATA_FILES.units);
  check(C.arr(C.HmCategoryC), read(DATA_FILES.hmCategories), DATA_FILES.hmCategories);
  check(C.arr(C.OtzerTermC), read(DATA_FILES.otzerTerms), DATA_FILES.otzerTerms);
  check(C.arr(C.SearchEntityC), entities, DATA_FILES.entities);
  check(C.LuachC, luach, DATA_FILES.luach);
  check(C.CalendarCountsC, calCounts, DATA_FILES.calendarCounts);
  if (manifest.files.some((f) => f.path === DATA_FILES.hemshechim)) check(C.arr(C.HemshechC), read(DATA_FILES.hemshechim), DATA_FILES.hemshechim);
  if (manifest.files.some((f) => f.path === DATA_FILES.basiLegani)) check(C.BasiLeganiC, read(DATA_FILES.basiLegani), DATA_FILES.basiLegani);
  // study guides: every class a recording, every clip a stretch of it, each question opening a section
  if (manifest.files.some((f) => f.path === GUIDES_FILE)) {
    const guides = read<Guide[]>(GUIDES_FILE);
    check(C.arr(C.GuideC), guides, GUIDES_FILE);
    for (const g of guides) {
      if (!pieces.some((p) => p.sid === g.piece_sid) && !subjects.some((s) => s.facet === 'work' && s.sid === g.piece_sid)) bad(`${GUIDES_FILE}: ${g.id}: no piece or work ${g.piece_sid}`);
      const mine = new Set(g.classes.map((c) => c.id));
      for (const c of g.chapters) {
        const keys = new Set(c.sections.map((s) => s.key));
        for (const q of c.questions) if (!keys.has(q.section)) bad(`${GUIDES_FILE}: ${g.id} ${c.n}: no section ${q.section}`);
        for (const b of c.sections.flatMap((s) => s.blocks)) {
          if (!b.text && !b.phrases?.length && !b.audio.some((a) => a.role === 'unclear')) bad(`${GUIDES_FILE}: ${b.key} has neither text nor an unclear clip`);
          for (const a of b.audio) if (!mine.has(a.id) || a.e <= a.s) bad(`${GUIDES_FILE}: ${b.key}: clip ${a.id} ${a.s}-${a.e}`);
        }
      }
    }
  }
  // aids.json: what a page links to for its subject; every key is something the build has
  if (manifest.files.some((f) => f.path === AIDS_FILE)) {
    const aids = read<Aids>(AIDS_FILE);
    check(C.AidsC, aids, AIDS_FILE);
    const [sids, ids] = [new Set(subjects.map((s) => s.sid)), new Set(index.id)];
    for (const s of Object.keys(aids.subjects)) if (!sids.has(s)) bad(`${AIDS_FILE}: ${s} is not a subject`);
    for (const r of Object.keys(aids.recordings)) if (!ids.has(r)) bad(`${AIDS_FILE}: ${r} is not a recording`);
  }
  // team 4 (d1-12): courses.json, and every course row is a recording ordinal
  if (manifest.files.some((f) => f.path === DATA_FILES.courses)) check(C.arr(C.CourseC), read(DATA_FILES.courses), DATA_FILES.courses);
  // row 26: series-retired.json, each `to` a series of series.json and no `id` one
  if (manifest.files.some((f) => f.path === DATA_FILES.seriesRetired)) {
    const ret = read<RetiredSeries[]>(DATA_FILES.seriesRetired);
    check(C.arr(C.RetiredSeriesC), ret, DATA_FILES.seriesRetired);
    const ids = new Set(series.map((s) => s.id));
    for (const x of ret) if (ids.has(x.id) || !ids.has(x.to)) bad(`${DATA_FILES.seriesRetired}: ${x.id} -> ${x.to} is not retired -> live`);
  }
  // 2026-12-22: speakers-retired.json, each `to` a live speaker page and no `path` one
  if (manifest.files.some((f) => f.path === SPEAKERS_RETIRED_FILE)) {
    const ret = read<RetiredSpeaker[]>(SPEAKERS_RETIRED_FILE);
    check(C.arr(C.RetiredSpeakerC), ret, SPEAKERS_RETIRED_FILE);
    const paths = new Set(speakers.map((s) => s.path));
    for (const x of ret) if (paths.has(x.path) || !paths.has(x.to)) bad(`${SPEAKERS_RETIRED_FILE}: ${x.path} -> ${x.to} is not retired -> live`);
  }
  const tanyaYomi = manifest.files.some((f) => f.path === DATA_FILES.tanyaYomi) ? read<TanyaYomi>(DATA_FILES.tanyaYomi) : null;
  if (tanyaYomi) check(C.TanyaYomiC, tanyaYomi, DATA_FILES.tanyaYomi);
  const zSubjects = manifest.files.some((f) => f.path === DATA_FILES.zichronosSubjects) ? read<ZichronosSubject[]>(DATA_FILES.zichronosSubjects) : null;
  if (zSubjects) check(C.arr(C.ZichronosSubjectC), zSubjects, DATA_FILES.zichronosSubjects);
  const details: RecordingDetail[] = [];
  for (const p of expected.filter((x) => x.startsWith('recordings/detail/'))) {
    const c = read<DetailChunk>(p);
    check(C.DetailChunkC, c, p);
    if (c.first !== details.length || p !== `recordings/detail/${String(c.chunk).padStart(3, '0')}.json`) bad(`${p}: chunk or first out of order`);
    details.push(...c.rows);
  }
  // Every class has a spoken language, and only a song has none (owner, 2026-12-30). A row without one is in no language's
  // list on the sites, and in every one in the app. The fix is upstream: transcripts/scripts/settle_open.py.
  const mute = details.filter((r) => !r.spoken_lang && r.spoken_lang_method !== 'none_niggun' && r.play);
  if (mute.length) bad(`${mute.length} recordings with audio have no spoken language (${mute.slice(0, 10).map((r) => r.id).join(', ')}): run transcripts/scripts/settle_open.py (transcripts/docs/language.md#settled)`);
  const speakerSlices = expected.filter((x) => x.startsWith('slices/speaker/'));
  const workSlices = expected.filter((x) => x.startsWith('slices/work/'));
  for (const p of speakerSlices) check(C.SpeakerSliceC, read(p), p);
  for (const p of workSlices) check(C.WorkSliceC, read(p), p);
  if (problems.length) return { problems, overBudget, report };

  // ---- counts against the sources
  const summary = readJson<Summary>(join(sitesRoot, '../unified/data/summary.json'));
  const teacherUploaded = (t: string): number =>
    readDataset<TeacherAudio>(sitesRoot, `../${t}/data/audio/files`).rows.filter((a) => a.status === 'uploaded').length;
  const teacherFolders = (t: string): number => readJson<{ rows: number }>(join(sitesRoot, `../${t}/data/catalog/series/manifest.json`)).rows;
  // pipeline d1-14: the channel's uploaded messages that are not gurari files (`../mgourarie/data/`)
  const chFiles = readDataset<{ source_id: string; same_as_gurari_drive_id: string; excluded: string }>(sitesRoot, '../mgourarie/data/catalog/files').rows;
  const chAudio = new Map(readDataset<{ source_id: string; status: string; public_url: string | null }>(sitesRoot, '../mgourarie/data/audio/files').rows.map((a) => [a.source_id, a]));
  const chPlace = new Map(readDataset<{ source_id: string; series_key: string; gurari_folder_key: number | null }>(sitesRoot, '../mgourarie/data/catalog/gurari_place').rows.map((p) => [p.source_id, p]));
  const channelUploaded = chFiles.filter((f) => {
    const a = chAudio.get(f.source_id);
    return a?.status === 'uploaded' && !!a.public_url && !f.same_as_gurari_drive_id && !f.excluded;
  });
  const channelOwnFolders = new Set(channelUploaded.map((f) => chPlace.get(f.source_id)).filter((p) => p && p.gurari_folder_key === null).map((p) => p?.series_key)).size;
  // pipeline d1-15: chasidut.net items whose audio is not lost, and the chasidut series that hold one
  const cKept = readDataset<{ audio_status: string; series_key: string }>(sitesRoot, '../chasidut/data/archive_ids').rows
    .filter((a) => a.audio_status !== 'lost' && a.audio_status !== 'failed');
  // 2026-12-21: every video of the @chassidus channel, and the ytchassidus series that hold one
  const yRows = readDataset<{ series_key: string }>(sitesRoot, '../ytchassidus/data/archive_ids').rows;
  // 2026-12-23: every file of R' Yoel Kahn's chazaras, and its series
  const kRows = existsSync(join(sitesRoot, '../yoelchazara/data/archive_ids/manifest.json')) ? readDataset<{ series_key: string }>(sitesRoot, '../yoelchazara/data/archive_ids').rows : [];
  // 2026-12-25: the copied Drives, every file in R2, and their series
  const dRows = DRIVE_SRCS.map((p) => ({ p, rows: readDataset<{ series_key: string }>(sitesRoot, `../${p}/data/archive_ids`).rows }));
  const unifiedSids = readDataset<USubject>(sitesRoot, '../unified/data/subjects').rows.map((s) => s.sid);
  const n = index.n;
  const k = manifest.counts;
  const want = {
    unified: summary.datasets['recordings'] ?? -1,
    speakers: summary.datasets['speakers'] ?? -1,
    subjects: summary.datasets['subjects'] ?? -1,
    series: summary.datasets['series'] ?? -1,
    gurari: teacherUploaded('gurari'),
    baras: teacherUploaded('baras'),
    mgourarie: channelUploaded.length,
    // a channel series is a folder only where it holds a row it does not file in a gurari folder
    folders: teacherFolders('gurari') + teacherFolders('baras') + channelOwnFolders,
    zichronos: readJson<{ rows: number }>(join(sitesRoot, '../zichronos/data/recordings/manifest.json')).rows,
    chasidut: cKept.length,
    chasidutSeries: new Set(cKept.map((a) => a.series_key).filter((x) => x)).size,
    ytchassidus: yRows.length,
    ytchassidusSeries: new Set(yRows.map((a) => a.series_key).filter((x) => x)).size,
    yoelchazara: kRows.length,
    yoelchazaraSeries: new Set(kRows.map((a) => a.series_key)).size,
  };
  const eq = (what: string, got: number, exp: number): void => {
    report.push(`${what.padEnd(28)} ${String(got).padStart(7)}   expected ${exp}${got === exp ? '' : '   MISMATCH'}`);
    if (got !== exp) bad(`${what}: ${got}, expected ${exp}`);
  };
  eq('unified recordings', k.by_src.hm + k.by_src.otzer, want.unified);
  eq('gurari files', k.by_src.gurari, want.gurari);
  eq('baras files', k.by_src.baras, want.baras);
  eq('zichronos recordings', k.by_src.zichronos ?? 0, want.zichronos);
  eq('mgourarie files (not gurari)', k.by_src.mgourarie ?? 0, want.mgourarie);
  eq('chasidut items (audio not lost)', k.by_src.chasidut ?? 0, want.chasidut);
  eq('ytchassidus videos', k.by_src.ytchassidus ?? 0, want.ytchassidus);
  eq('yoelchazara files', k.by_src.yoelchazara ?? 0, want.yoelchazara);
  for (const { p, rows: r } of dRows) {
    eq(`${p} files`, k.by_src[p] ?? 0, r.length);
    eq(`${p} series`, series.filter((s) => s.kind === 'series' && s.src === p).length, new Set(r.map((a) => a.series_key).filter((x) => x)).size);
  }
  eq('recordings (index n)', n, want.unified + want.gurari + want.baras + want.zichronos + want.mgourarie + want.chasidut + want.ytchassidus + want.yoelchazara + dRows.reduce((a, d) => a + d.rows.length, 0));
  // Rabbi Baras and the other source teachers are unified rows since 2026-12-21 (unified/scripts/source_speakers.py)
  eq('unified speakers', speakers.length, want.speakers);
  const sidSet = new Set(subjects.map((s) => s.sid));
  const unifiedPresent = unifiedSids.filter((s) => sidSet.has(s)).length;
  eq('unified subjects', unifiedPresent, want.subjects);
  eq('unified series', series.filter((s) => s.kind === 'series' && s.src !== 'chasidut' && s.src !== 'ytchassidus' && s.src !== 'yoelchazara' && !(DRIVE_SRCS as readonly Src[]).includes(s.src)).length, want.series);
  eq('yoelchazara series', series.filter((s) => s.kind === 'series' && s.src === 'yoelchazara').length, want.yoelchazaraSeries);
  eq('ytchassidus series', series.filter((s) => s.kind === 'series' && s.src === 'ytchassidus').length, want.ytchassidusSeries);
  eq('chasidut series', series.filter((s) => s.kind === 'series' && s.src === 'chasidut').length, want.chasidutSeries);
  eq('teacher folders', series.filter((s) => s.kind === 'teacher_folder').length, want.folders);
  const unifiedSet = new Set(unifiedSids);
  const extra = subjects.filter((s) => !unifiedSet.has(s.sid));
  if (extra.some((s) => s.facet !== 'piece')) bad('a subject not in unified is not a teacher piece');
  eq('detail rows', details.length, n);
  eq('manifest counts.recordings', k.recordings, n);
  eq('manifest counts.subjects', k.subjects, subjects.length);
  eq('manifest counts.units', k.units, units.length);
  eq('manifest counts.clusters', k.clusters, clusters.length);
  eq('manifest counts.pieces', k.pieces, pieces.length);
  eq('manifest counts.canonical', k.canonical, index.c.filter((c) => c === null).length);
  eq('manifest counts.playable', k.playable, index.pl.filter((p) => p === 1).length);

  // ---- references
  for (const [key, col] of Object.entries(index)) if (Array.isArray(col) && col.length !== n) bad(`index.${key}: ${col.length} long, n = ${n}`);
  for (const [key, col] of Object.entries(audio)) if (Array.isArray(col) && !key.endsWith('bases') && col.length !== n) bad(`audio.${key}: wrong length`);
  const ids = new Map(index.id.map((id, o) => [id, o]));
  if (ids.size !== n) bad('recording ids are not unique');
  const speakerIds = new Set(speakers.map((s) => s.id));
  const seriesIds = new Set(series.map((s) => s.id));
  const unitIds = new Set(units.map((u) => u.uid));
  const ordOk = (o: number): boolean => Number.isInteger(o) && o >= 0 && o < n;
  subjects.forEach((s, i) => {
    if (s.i !== i) bad(`subject ${s.sid}: i ${s.i} at position ${i}`);
    if (s.parent !== null && !subjects[s.parent]) bad(`subject ${s.sid}: parent ${s.parent} missing`);
  });
  if (subjects.some((s, i) => i > 0 && !((subjects[i - 1] as Subject).sid < s.sid))) bad('subjects are not sorted by sid');
  for (let o = 0; o < n; o++) {
    const d = details[o] as RecordingDetail;
    const sp = index.sp[o];
    if (sp != null && !speakerIds.has(sp)) bad(`row ${o}: speaker ${sp} missing`);
    for (const i of index.f[o] ?? []) if (!subjects[i]) bad(`row ${o}: subject ${i} missing`);
    const se = index.se[o];
    if (se != null && !seriesIds.has(se)) bad(`row ${o}: series ${se} missing`);
    const u = index.u[o];
    if (u != null && !unitIds.has(u)) bad(`row ${o}: unit ${u} missing`);
    const c = index.c[o];
    if (c != null && (!ordOk(c) || index.c[c] !== null)) bad(`row ${o}: canonical ${c} is not a canonical row`);
    if (d.o !== o || d.id !== index.id[o] || JSON.stringify(d.f) !== JSON.stringify(index.f[o])) bad(`row ${o}: detail and index disagree`);
    if ((d.play ? 1 : 0) !== index.pl[o] || (c === null) !== d.canonical) bad(`row ${o}: pl or c disagree with detail`);
    if (d.cluster && !d.canonical && ids.get(d.cluster.canonical) !== c) bad(`row ${o}: c is not the cluster's canonical`);
    for (const s of [...d.rebbe, ...d.work, ...d.section, ...d.parsha, ...d.cal, ...d.year, ...d.genre, ...d.topics, ...d.persons]) {
      if (!sidSet.has(s)) bad(`row ${o}: sid ${s} missing`);
    }
    if (d.piece_sid !== null && !sidSet.has(d.piece_sid)) bad(`row ${o}: piece ${d.piece_sid} missing`);
    for (const x of d.units) if (!unitIds.has(x.uid)) bad(`row ${o}: unit ${x.uid} missing`);
    for (const m of d.cluster?.members ?? []) if (!ids.has(m)) bad(`row ${o}: cluster member ${m} missing`);
    const pu = audio.pb[o] == null ? null : (audio.play_bases[audio.pb[o] as number] ?? '?') + audio.pu[o];
    const lu = audio.lb[o] == null ? null : (audio.link_bases[audio.lb[o] as number] ?? '?') + audio.lu[o];
    if (pu !== (d.play?.url ?? null) || lu !== (d.link?.url ?? null)) bad(`row ${o}: audio.json disagrees with detail`);
    if (audio.dl && audio.dl[o] !== (d.download ? 1 : 0)) bad(`row ${o}: audio.json dl disagrees with detail download`);
  }
  for (const s of series) for (const o of s.r) if (!ordOk(o) || details[o]?.series_id !== s.id) bad(`series ${s.id}: member ${o} wrong`);
  for (const s of series) for (const l of s.links) if (!seriesIds.has(l.id)) bad(`series ${s.id}: link ${l.id} missing`);
  for (const u of units) {
    if (u.r.length < 2) bad(`unit ${u.uid}: fewer than two recordings`);
    for (const o of u.r) if (!ordOk(o) || !details[o]?.units.some((x) => x.uid === u.uid)) bad(`unit ${u.uid}: member ${o} wrong`);
    if (u.match !== null && !unitIds.has(u.match)) bad(`unit ${u.uid}: match ${u.match} missing`);
  }
  for (const p of pieces) for (const o of p.r) if (!ordOk(o) || !details[o]?.canonical) bad(`piece ${p.sid}: member ${o} wrong`);
  // upstream-gaps rows 21, 22: the sids the new fields name are subjects
  for (const p of pieces) if (p.section !== undefined && !sidSet.has(p.section)) bad(`piece ${p.sid}: section ${p.section} is not a subject`);
  for (const s of subjects) if (s.also_in && (!sidSet.has(s.also_in.sid) || (s.also_in.section !== null && !sidSet.has(s.also_in.section)))) bad(`subject ${s.sid}: also_in names a missing subject`);
  if (manifest.files.some((f) => f.path === DATA_FILES.courses)) {
    for (const c of read<Course[]>(DATA_FILES.courses)) for (const x of [c.subject, c.year]) if (x != null && !sidSet.has(x)) bad(`course ${c.id}: ${x} is not a subject`);
  }
  for (const c of clusters) {
    if (!c.members.includes(c.canonical)) bad(`cluster ${c.id}: canonical not a member`);
    for (const m of c.members) if (!ids.has(m)) bad(`cluster ${c.id}: member ${m} missing`);
  }
  for (const d of luach.days) {
    for (const s of [d.cal, ...d.parsha, ...d.parsha_il, ...d.named]) if (!sidSet.has(s)) bad(`luach ${d.d}: ${s} is not a subject`);
    for (const l of [d.learning.rambam1, d.learning.rambam3, d.learning.tanya]) for (const s of l?.sids ?? []) if (!sidSet.has(s)) bad(`luach ${d.d}: ${s} is not a subject`);
  }
  for (const s of [...Object.keys(calCounts.cal), ...Object.keys(calCounts.parsha)]) if (!sidSet.has(s)) bad(`calendar counts: ${s} is not a subject`);
  // ---- d1-10: Tanya Yomi portions. Every chapter sid is a subject; a portion's rows are daily-Tanya rows that
  // name it in `tanya_portion`; by_sid indexes exactly the portions that cover each sid; a luach portion is a portion.
  // follow/<chapter>.json: every class is a playable recording, every place a real paragraph, in order. The words are checked where the text is (apps/texts)
  for (const p of expected.filter((x) => x.startsWith('follow/'))) {
    const c = read<FollowChapter>(p);
    check(C.FollowChapterC, c, p);
    for (const s of c.sids) if (!sidSet.has(s)) bad(`${p}: ${s} is not a subject`);
    for (const k of c.classes) {
      if (!details[k.o]?.play) bad(`${p}: class ${k.o} does not play`);
      if ((k.role === 'main') === (k.on !== undefined) || k.on === c.sec) bad(`${p}: class ${k.o} is ${k.role} here and on ${k.on}`);
      if (k.stays[0]?.[0] !== k.visits[0]?.s) bad(`${p}: class ${k.o}: its first stay is not its first visit`);
      k.visits.forEach((v, i) => {
        if (v.e < v.s || (i > 0 && v.s < (k.visits[i - 1]?.s ?? 0))) bad(`${p}: class ${k.o}: times out of order at ${v.s}`);
        if (v.p < 1 || v.p > c.paras) bad(`${p}: class ${k.o}: there is no paragraph ${v.p}`);
      });
    }
  }
  if (tanyaYomi) {
    const byTyid = new Map(tanyaYomi.portions.map((p) => [p.tyid, p]));
    for (const p of tanyaYomi.portions) {
      for (const c of p.chapters) {
        if (c.sid !== null && !sidSet.has(c.sid)) bad(`tanya-yomi ${p.tyid}: ${c.sid} is not a subject`);
        if (c.sid !== null && !(tanyaYomi.by_sid[c.sid] ?? []).includes(p.tyid)) bad(`tanya-yomi ${p.tyid}: by_sid ${c.sid} misses it`);
      }
      for (const o of p.r) if (!ordOk(o) || details[o]?.tanya_portion?.tyid !== p.tyid) bad(`tanya-yomi ${p.tyid}: row ${o} is not its portion`);
      if (p.he && !(details[p.he.o]?.l === 'he' && details[p.he.o]?.canonical && p.he.s < p.he.e)) bad(`tanya-yomi ${p.tyid}: row ${p.he.o} is not a Hebrew class on it`);
      for (const c of p.classes ?? []) {
        const d = details[c.o];
        if (!d?.canonical || d.speaker_id === null || d.rebbe_speaks || !(c.s < c.e) || c.e > (d.duration_s ?? Infinity) + 1 || p.r.includes(c.o)) bad(`tanya-yomi ${p.tyid}: row ${c.o} is not another teacher's class on it`);
      }
    }
    for (const [s, ts] of Object.entries(tanyaYomi.by_sid)) for (const t of ts) if (!byTyid.get(t)?.chapters.some((c) => c.sid === s)) bad(`tanya-yomi by_sid ${s}: ${t} does not cover it`);
    for (const d of details) {
      const t = d.tanya_portion;
      if (t && !(byTyid.get(t.tyid)?.r.includes(d.o) ?? false)) bad(`${d.id}: tanya_portion ${t.tyid} does not list it`);
    }
    for (const d of luach.days) {
      const p = d.learning.tanya?.portion;
      const q = p && byTyid.get(p.tyid);
      if (p && JSON.stringify([q?.r, q?.he, q?.classes]) !== JSON.stringify([p.r, p.he, p.classes])) bad(`luach ${d.d}: Tanya portion ${p.tyid} is not a portion of tanya-yomi`);
    }
  }
  // ---- d1-3 additions (optional keys; checked when present)
  for (const d of luach.days) for (const e of d.events ?? []) if (e.sid !== null && !sidSet.has(e.sid)) bad(`luach ${d.d}: event ${e.desc} sid ${e.sid} is not a subject`);
  for (const [s, r] of Object.entries(calCounts.roles ?? {})) {
    if (!sidSet.has(s)) bad(`calendar roles: ${s} is not a subject`);
    for (const o of [...r.delivered, ...r.both]) if (!ordOk(o) || !(details[o]?.cal.includes(s) ?? false)) bad(`calendar roles ${s}: row ${o} is not tagged with it`);
  }
  for (const d of details) {
    const dup = d.teacher?.duplicate_of ?? null;
    if (dup !== null && (!ids.has(dup) || dup === d.id || details[ids.get(dup) as number]?.teacher?.duplicate_of != null)) bad(`${d.id}: duplicate_of ${dup} is not a kept teacher file`);
    if ((dup !== null) !== d.flags.includes('teacher_duplicate')) bad(`${d.id}: teacher_duplicate flag disagrees with duplicate_of`);
    // a chasidut stub (under 2 minutes) or deleted item (pipeline d1-15) is kept but counted like a copy
    const weak = (d.chasidut?.quality ?? []).some((q) => q === 'stub' || q === 'deleted');
    if (d.chasidut?.status === 'removed' && d.link !== null) bad(`${d.id}: removed from chasidut.net but still links there`);
    if (weak !== (d.flags.includes('chasidut_stub') || d.flags.includes('chasidut_deleted'))) bad(`${d.id}: chasidut quality and flags disagree`);
    // a ytchassidus stub (2026-12-21) likewise; a video the channel removed loses its YouTube link
    const yWeak = (d.ytchassidus?.quality ?? []).includes('stub');
    if (d.ytchassidus?.status === 'removed' && d.link !== null) bad(`${d.id}: removed from the channel but still links there`);
    if (yWeak !== d.flags.includes('ytchassidus_stub')) bad(`${d.id}: ytchassidus quality and flags disagree`);
    // owner decision 20 (2026-12-23): a chazara is no farbrengen and no part of one, whichever source it is from
    if (d.genre.includes('genre:chazara') && (d.genre.includes('genre:farbrengen') || d.event)) bad(`${d.id}: a chazara filed as a farbrengen`);
    if (d.src === 'yoelchazara' && !d.genre.includes('genre:chazara')) bad(`${d.id}: a yoelchazara row without genre:chazara`);
    const kWeak = (d.yoelchazara?.quality ?? []).includes('stub');
    if (kWeak !== d.flags.includes('yoelchazara_stub')) bad(`${d.id}: yoelchazara quality and flags disagree`);
    const dWeak = (d.drive?.quality ?? []).includes('stub');
    if (dWeak !== d.flags.includes('drive_stub')) bad(`${d.id}: drive quality and flags disagree`);
    if ((DRIVE_SRCS as readonly Src[]).includes(d.src) !== (d.drive !== undefined)) bad(`${d.id}: drive fields on a ${d.src} row`);
    if (index.dup && (index.dup[d.o] === 1) !== (dup !== null || (d.zichronos?.same_as ?? null) !== null || weak || yWeak || kWeak || dWeak)) bad(`${d.id}: index dup column disagrees with duplicate_of / zichronos.same_as / chasidut.quality / ytchassidus.quality / yoelchazara.quality`);
  }
  // ---- d1-11: zichronos. A copy names a zichronos row and has the flag; a piece's pc is its full recording's
  // ordinal; installments' pieces point back; index subjects' references resolve; the row's sids are its places'.
  for (const d of details) {
    const z = d.zichronos;
    if ((d.src === 'zichronos') !== (z !== undefined)) bad(`${d.id}: zichronos fields on a ${d.src} row`);
    if (!z) {
      if (index.pc && index.pc[d.o] !== null) bad(`${d.id}: pc set on a row that is no piece`);
      continue;
    }
    if (d.id !== `z-${z.site_id}`) bad(`${d.id}: id is not z-<site_id>`);
    if ((z.same_as !== null) !== d.flags.includes('zichronos_copy')) bad(`${d.id}: zichronos_copy flag disagrees with same_as`);
    if (z.same_as !== null && details[ids.get(z.same_as) ?? -1]?.src !== 'zichronos') bad(`${d.id}: same_as ${z.same_as} is not a zichronos row`);
    if ((z.piece_of !== null) !== d.flags.includes('zichronos_piece')) bad(`${d.id}: zichronos_piece flag disagrees with piece_of`);
    const full = z.piece_of ? ids.get(z.piece_of.id) : undefined;
    if (z.piece_of && full === undefined) bad(`${d.id}: piece_of ${z.piece_of.id} is no recording`);
    if (index.pc && index.pc[d.o] !== (full ?? null)) bad(`${d.id}: index pc disagrees with piece_of`);
    if ((z.listing === 'in_full') !== (z.piece_of !== null)) bad(`${d.id}: listing ${z.listing} disagrees with piece_of`);
    for (const t of z.installments) for (const p of t.pieces) {
      if (details[ids.get(p) ?? -1]?.zichronos?.piece_of?.id !== d.id) bad(`${d.id}: installment ${t.i} piece ${p} is not its piece`);
    }
    const want = [...(z.year_place ? [z.year_place.cal] : []), ...z.subject_cal].filter((x) => sidSet.has(x));
    if (JSON.stringify([...new Set(want)]) !== JSON.stringify(d.cal)) bad(`${d.id}: cal ${d.cal.join(';')} is not its year place and subjects' sids`);
    const facets = new Set([...d.topics ?? [], ...d.persons ?? [], ...d.work, ...d.parsha]);
    for (const x of z.subject_topics) if (sidSet.has(x) && !facets.has(x)) bad(`${d.id}: subject topic ${x} is in no facet`);
    if (!d.genre.includes('genre:story')) bad(`${d.id}: a zichronos row without genre:story`);
  }
  for (const zs of zSubjects ?? []) {
    for (const x of [...zs.cal, ...zs.year, ...zs.topics]) if (!sidSet.has(x)) bad(`zichronos subject ${zs.name}: ${x} is not a subject`);
    for (const r of zs.refs) if (index.id[r.o] !== r.id || index.src[r.o] !== 'zichronos') bad(`zichronos subject ${zs.name}: ref ${r.n} at ${r.o} is not ${r.id}`);
  }
  const kindOf = new Map(pieces.map((p) => [p.sid, p.kind]));
  for (const s of subjects) if (s.kind !== undefined && (s.facet !== 'piece' || (kindOf.has(s.sid) && kindOf.get(s.sid) !== s.kind))) bad(`subject ${s.sid}: kind ${s.kind} disagrees with pieces.json`);
  for (const d of details) if (d.piece_sid !== null && kindOf.get(d.piece_sid) !== undefined && (kindOf.get(d.piece_sid) !== 'maamar') !== d.flags.includes('piece_not_maamar')) bad(`${d.id}: piece_not_maamar flag disagrees with the piece kind`);
  if (k.headline && k.headline.recordings > k.canonical) bad('manifest headline recordings exceed canonical');
  for (const s of series) if (s.order === 'section') {
    const firstNum = (o: number): number | null => {
      const ns = (details[o]?.section ?? []).map((x) => /:(\d+)$/.exec(x)).filter((m): m is RegExpExecArray => m !== null).map((m) => Number(m[1]));
      return ns.length ? Math.min(...ns) : null;
    };
    const nums = s.r.map(firstNum).filter((x): x is number => x !== null);
    const work = new Set(s.r.flatMap((o) => (details[o]?.section ?? []).map((x) => x.replace(/:[^:]*$/, ''))));
    if (work.size === 1 && nums.some((x, i) => i > 0 && x < (nums[i - 1] as number))) bad(`series ${s.id}: section order is not ascending`);
  }
  const partsOk = (p: string, s: { part: number; parts: number; rows: RecordingDetail[] }, path: (part: number) => string): void => {
    if (p !== path(s.part) || s.part < 1 || s.part > s.parts) bad(`${p}: part ${s.part}/${s.parts} at the wrong path`);
    // d1-13: a part closes at SLICE_PART_ROWS rows or, earlier, at SLICE_PART_BYTES (build.ts paginate)
    if (s.rows.length > SLICE_PART_ROWS || (s.part < s.parts && s.rows.length === 0)) bad(`${p}: ${s.rows.length} rows in part ${s.part}/${s.parts}`);
    for (let q = 1; q <= s.parts; q++) if (!onDisk.includes(path(q))) bad(`${p}: part ${q} (${path(q)}) is missing`);
    if (s.rows.some((r, i) => i > 0 && (s.rows[i - 1] as RecordingDetail).o >= r.o)) bad(`${p}: rows not in ordinal order`);
  };
  for (const p of speakerSlices) {
    const s = read<SpeakerSlice>(p);
    if (!speakerIds.has(s.speaker_id) || s.rows.some((r) => r.speaker_id !== s.speaker_id)) bad(`${p}: wrong rows`);
    partsOk(p, s, (q) => speakerSlicePath(s.speaker_id, q));
  }
  for (const p of workSlices) {
    const s = read<WorkSlice>(p);
    if (!sidSet.has(s.sid) || s.subjects.some((i) => !subjects[i])) bad(`${p}: wrong references`);
    partsOk(p, s, (q) => workSlicePath(s.slug, q));
  }

  // ---- slugs and paths
  const seen = new Map<string, string>();
  const unique = (kind: string, value: string, owner: string): void => {
    const k2 = `${kind} ${value}`;
    const prev = seen.get(k2);
    if (prev !== undefined) bad(`${kind} "${value}" used by ${prev} and ${owner}`);
    else seen.set(k2, owner);
  };
  for (const s of subjects) {
    if (!SLUG.test(s.slug)) bad(`subject ${s.sid}: slug "${s.slug}" does not match ${SLUG}`);
    unique(`${s.facet} slug`, s.slug, s.sid);
    unique('path', s.path, s.sid);
  }
  for (const s of speakers) {
    if (s.slug !== '' && !SLUG.test(s.slug)) bad(`speaker ${s.id}: slug "${s.slug}"`);
    unique('path', s.path, `speaker ${s.id}`);
  }
  for (const s of series) unique('path', s.path, `series ${s.id}`);
  for (const u of units) unique('path', u.path, `unit ${u.uid}`);
  for (const e of entities) if (!seen.has(`path ${e.path}`)) bad(`entity ${e.k} ${e.id}: path ${e.path} is no page`);

  // ---- audio policy
  const site = readJson<SiteConfig>(join(sitesRoot, 'config/site.json'));
  const hosts = audioHosts(site.audio_host);
  const okPlay = (p: PlaySource, at: string): void => {
    let u: URL | null = null;
    try {
      u = new URL(p.url);
    } catch {
      u = null;
    }
    if (!u || u.protocol !== 'https:' || !hosts[p.src].includes(u.hostname)) bad(`${at}: play url ${p.url} is not https on a ${p.src} host`);
    if (manifest.audio[p.src] !== 'play') bad(`${at}: a ${p.src} url in ${manifest.audio[p.src]} mode`);
  };
  for (const d of details) {
    if (d.play) okPlay(d.play, d.id);
    for (const a of d.alts) {
      okPlay(a, `${d.id} alt`);
      if (a.url === d.play?.url) bad(`${d.id}: alts repeat play`);
    }
    // a chasidut row's link is its page on video.chasidut.net, which serves plain http only (pipeline d1-15)
    if (d.link && !d.link.url.startsWith('https://') && !(d.src === 'chasidut' && d.link.url.startsWith('http://video.chasidut.net/'))) bad(`${d.id}: link is not https`);
  }
  // No address a page would link to is on a host we don't link to (sources.ts NO_LINK_HOSTS): the source's page, a class's
  // PDF, a courtesy, or a file offered as a download. A class may still play from there.
  for (const d of details) {
    if (d.link && linkable(d.link.url) === null) bad(`${d.id}: links to a host in NO_LINK_HOSTS`);
    if (d.download && d.play && linkable(d.play.url) === null) bad(`${d.id}: offers a download from a host in NO_LINK_HOSTS`);
  }
  for (const s of speakers) for (const x of s.sites ?? []) if (linkable(x.url) === null) bad(`speaker ${s.id}: links to a host in NO_LINK_HOSTS`);
  for (const u of units) for (const url of [u.pdf, u.courtesy_url ?? null]) if (url !== null && linkable(url) === null) bad(`unit ${u.uid}: links to a host in NO_LINK_HOSTS`);
  for (const [s, re] of Object.entries(AUDIO_MARKERS) as [keyof typeof AUDIO_MARKERS, RegExp][]) {
    if (manifest.audio[s] === 'play') continue;
    for (const p of onDisk) if (re.test(text.get(p) ?? readFileSync(join(dir, p), 'utf8'))) bad(`${p}: contains ${s} audio while ${s} is in ${manifest.audio[s]} mode`);
  }

  // ---- size budgets of the index (build-plan D1)
  const ib = Buffer.from(text.get(DATA_FILES.index) ?? '', 'utf8');
  const igz = gzipSync(ib, { level: 9 }).length;
  if (ib.length >= 5_000_000) budget(`recordings/index.json: ${ib.length} bytes, budget 5 MB`);
  if (igz >= 700_000) budget(`recordings/index.json: ${igz} bytes gzip, budget 700 KB`);

  const kb = (b: number): string => `${(b / 1024).toFixed(0)} KB`;
  report.push(
    '',
    `files ${onDisk.length}, total ${(total / 1048576).toFixed(1)} MiB, largest ${largest.path} ${(largest.bytes / 1048576).toFixed(2)} MiB`,
    `recordings/index.json ${kb(ib.length)}, ${kb(igz)} gzip`,
    `canonical ${k.canonical}, playable ${k.playable} (audio ${JSON.stringify(manifest.audio)}), hours ${k.hours}, canonical hours ${k.canonical_hours}`,
    `speakers ${k.speakers}, subjects ${k.subjects}, series ${k.series} + ${k.teacher_folders} folders, units ${k.units}, clusters ${k.clusters}, pieces ${k.pieces}`,
    `by facet ${JSON.stringify(k.by_facet)}`,
    `luach ${luach.from} .. ${luach.to} (${luach.days.length} days), slices ${speakerSlices.length} speaker + ${workSlices.length} work, build ${manifest.build}`,
  );
  return { problems, overBudget, report };
}
