/**
 * The real pipeline, end to end (D1 acceptance): build from the committed data into a
 * temporary folder twice, check the two runs are byte-identical, run `verify`, and
 * compile a sample of every output file against types.ts with the TypeScript compiler
 * (as fixture.test.ts does for the fixture). Skipped when the sibling data folders are absent.
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build } from '../src/build';
import { verify } from '../src/verify';
import { DATA_FILES, DRIVE_SRCS, SPEAKERS_RETIRED_FILE, detailChunkPath, workSlicePath, type CalendarCounts, type Cluster, type Course, type DetailChunk, type Luach, type Piece, type RecordingDetail, type RecordingIndex, type Series, type Subject, type Speaker, type TanyaYomi, type WorkSlice, type ZichronosSubject } from '../src/types';

const DRIVE = new Set<string | null>(DRIVE_SRCS);
const pkg = resolve(import.meta.dirname, '..');
const sitesRoot = resolve(pkg, '../..');
const haveData = existsSync(join(sitesRoot, '../unified/data/recordings/manifest.json'));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function typeOf(path: string): string {
  const fixed: Record<string, string> = {
    [DATA_FILES.manifest]: 'Manifest', [DATA_FILES.index]: 'RecordingIndex', [DATA_FILES.audio]: 'AudioIndex',
    [DATA_FILES.speakers]: 'Speaker[]', [DATA_FILES.subjects]: 'Subject[]', [DATA_FILES.series]: 'Series[]',
    [DATA_FILES.pieces]: 'Piece[]', [DATA_FILES.clusters]: 'Cluster[]', [DATA_FILES.units]: 'Unit[]',
    [DATA_FILES.hmCategories]: 'HmCategory[]', [DATA_FILES.otzerTerms]: 'OtzerTerm[]', [DATA_FILES.entities]: 'SearchEntity[]',
    [DATA_FILES.luach]: 'Luach', [DATA_FILES.calendarCounts]: 'CalendarCounts', [DATA_FILES.hemshechim]: 'Hemshech[]', [DATA_FILES.basiLegani]: 'BasiLegani',
    [DATA_FILES.tanyaYomi]: 'TanyaYomi', [DATA_FILES.zichronosSubjects]: 'ZichronosSubject[]', [DATA_FILES.courses]: 'Course[]', [DATA_FILES.seriesRetired]: 'RetiredSeries[]', [SPEAKERS_RETIRED_FILE]: 'RetiredSpeaker[]',
  };
  const t = fixed[path];
  if (t) return t;
  if (path.startsWith('recordings/detail/')) return 'DetailChunk';
  if (path.startsWith('slices/speaker/')) return 'SpeakerSlice';
  if (path.startsWith('slices/work/')) return 'WorkSlice';
  if (path === 'guides.json') return 'Guide[]';
  if (path === 'line-guides.json') return 'LineGuide[]';
  if (path === 'aids.json') return 'Aids';
  if (path.startsWith('follow/')) return 'FollowChapter';
  throw new Error(`no type for ${path}`);
}

/** Long arrays keep their first 40 and last 10 elements; records with many keys their first 40 (and every key of a smaller object). */
function sample(v: unknown): unknown {
  if (Array.isArray(v)) return (v.length > 50 ? [...v.slice(0, 40), ...v.slice(-10)] : v).map(sample);
  if (v !== null && typeof v === 'object') {
    const e = Object.entries(v);
    return Object.fromEntries((e.length > 60 ? e.slice(0, 40) : e).map(([k, x]) => [k, sample(x)]));
  }
  return v;
}

describe.skipIf(!haveData)('the real build', () => {
  const a = mkdtempSync(join(tmpdir(), 'tlt-data-a-'));
  const b = mkdtempSync(join(tmpdir(), 'tlt-data-b-'));
  beforeAll(() => {
    build({ sitesRoot, out: a, luachFrom: '2026-12-01' });
    build({ sitesRoot, out: b, luachFrom: '2026-12-01' });
  }, 120_000);
  afterAll(() => {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  });

  it('two runs give byte-identical output', () => {
    const fa = walk(a).map((p) => relative(a, p)).sort();
    expect(walk(b).map((p) => relative(b, p)).sort()).toEqual(fa);
    for (const p of fa) expect(readFileSync(join(a, p)).equals(readFileSync(join(b, p))), p).toBe(true);
  });

  it('verify passes (budgets reported separately)', () => {
    const r = verify(sitesRoot, a);
    expect(r.problems).toEqual([]);
    expect(r.report.join('\n')).not.toMatch(/MISMATCH/);
  }, 60_000);

  it('a sample of every output file type-checks against types.ts', () => {
    const typesPath = join(pkg, 'src/types.ts');
    const cfg = ts.getParsedCommandLineOfConfigFile(join(pkg, 'tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
    if (!cfg) throw new Error('cannot read tsconfig.json');
    const options: ts.CompilerOptions = { ...cfg.options, noEmit: true, composite: false, declaration: false, emitDeclarationOnly: false, incremental: false, types: [] };
    const virtual = new Map<string, string>();
    const vdir = join(pkg, '.real-check');
    const imp = relative(vdir, typesPath).replace(/\.ts$/, '').replaceAll('\\', '/');
    for (const abs of walk(a)) {
      const rel = relative(a, abs).replaceAll('\\', '/');
      const type = typeOf(rel);
      const value = sample(JSON.parse(readFileSync(abs, 'utf8')));
      virtual.set(join(vdir, rel.replace(/[^a-zA-Z0-9]/g, '_') + '.ts'), `import type { ${type.replace('[]', '')} } from '${imp}';\nexport const v: ${type} = ${JSON.stringify(value)};\n`);
    }
    expect(virtual.size).toBeGreaterThan(100);
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (f, lang, ...rest) => {
      const t = virtual.get(resolve(f));
      return t !== undefined ? ts.createSourceFile(f, t, lang) : getSourceFile(f, lang, ...rest);
    };
    const fileExists = host.fileExists.bind(host);
    host.fileExists = (f) => virtual.has(resolve(f)) || fileExists(f);
    const readFile = host.readFile.bind(host);
    host.readFile = (f) => virtual.get(resolve(f)) ?? readFile(f);
    const program = ts.createProgram([...virtual.keys()], options, host);
    const diags = ts.getPreEmitDiagnostics(program).slice(0, 20).map((d) => {
      const where = d.file ? relative(pkg, d.file.fileName) : '';
      return `${where} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`;
    });
    expect(diags).toEqual([]);
  }, 180_000);

  it('d1-3: totals, series order, piece kinds, duplicates, calendar', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const subjects = j<Subject[]>(DATA_FILES.subjects);
    const tanya = subjects.find((s) => s.sid === 'work:tanya') as Subject;
    // the work slice's rows, canonical and not duplicates, are exactly the headline count
    const parts = j<WorkSlice>('slices/work/tanya.json').parts;
    const rows = Array.from({ length: parts }, (_, i) => j<WorkSlice>(workSlicePath('tanya', i + 1)).rows).flat();
    // chasidut stubs and deleted items (d1-15) are left out like duplicates
    // and so are ytchassidus stubs (d1-16)
    const weak = (d: { flags: string[] }): boolean => d.flags.includes('chasidut_stub') || d.flags.includes('chasidut_deleted') || d.flags.includes('ytchassidus_stub') || d.flags.includes('yoelchazara_stub') || d.flags.includes('drive_stub');
    expect(tanya.total?.recordings).toBe(rows.filter((d) => d.canonical && !d.teacher?.duplicate_of && !weak(d)).length);
    // `canonical` counts the rows that carry work:tanya itself, duplicates included; the total drops the duplicates
    // and adds rows that carry only a Tanya part or chapter. Since unified adds a section's parent work to the row
    // (data gap 9, `recording_facts` `section_parent`) the second set is nearly empty, so the total is at least
    // `canonical` less the duplicates (it was larger than `canonical` before).
    const dupRows = rows.filter((d) => d.canonical && (d.teacher?.duplicate_of || d.flags.includes('zichronos_copy') || weak(d))).length;
    expect(tanya.total?.recordings).toBeGreaterThanOrEqual(tanya.canonical - dupRows);
    // series 717 (Reb Yoel, Tanya by phone): chapter 6 before chapter 10
    const series = j<Series[]>(DATA_FILES.series);
    const s717 = series.find((s) => s.id === '717') as Series;
    expect(s717.order).toBe('section');
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const sub = new Map(subjects.map((s) => [s.i, s.sid]));
    const chapter = (o: number): number => Number(/:(\d+)$/.exec(idx.f[o]?.map((i) => sub.get(i) ?? '').find((x) => x.startsWith('sec:')) ?? '')?.[1] ?? -1);
    const chs = s717.r.map(chapter).filter((c) => c > 0);
    expect(chs.indexOf(6)).toBeLessThan(chs.indexOf(10));
    expect([...chs].sort((x, y) => x - y)).toEqual(chs);
    // row 26: one class, one series (Pirkei Avos ch. 2 of speaker 88); the mirror copy names its main series
    expect(series.find((s) => s.id === '51185')?.count).toBe(18);
    expect(series.find((s) => s.id === '51178')).toBeUndefined();
    expect(series.find((s) => s.id === '35234')?.mirror_of).toBe('32259');
    const retired = j<{ id: string; to: string }[]>(DATA_FILES.seriesRetired);
    expect(retired.find((x) => x.id === '51178')?.to).toBe('51185');
    // 2026-12-22: a merged speaker's page leads to the one who has him now, a renamed one's to his new address
    const gone = j<{ id: number; path: string; to: string }[]>(SPEAKERS_RETIRED_FILE);
    expect(gone.find((x) => x.id === 1884)).toMatchObject({ path: '/speakers/1884-rabbi-efraim-piekarski', to: '/speakers/14-reb-ephraim-piekarski-crown-heights' });
    expect(gone.find((x) => x.id === 14)?.path).toBe('/speakers/14-reb-ephraim-piekarski');
    const pieces = j<Piece[]>(DATA_FILES.pieces);
    expect(pieces.filter((p) => p.sid.startsWith('piece:none:')).every((p) => p.kind === 'category')).toBe(true);
    // pipeline d1-6: a speaker's series label no longer mints a piece upstream (unified/docs/maamarim.md)
    expect(pieces.find((p) => p.sid === 'piece:derech_mitzvosecha:0:ר_יואל_כהן')).toBeUndefined();
    const luach = j<Luach>(DATA_FILES.luach);
    const k30 = luach.days.find((d) => d.d === '2026-12-10');
    expect(k30?.events?.map((e) => e.desc)).toEqual(expect.arrayContaining(['Rosh Chodesh Tevet', 'Chanukah: 7 Candles']));
    expect(k30?.events?.find((e) => e.desc.startsWith('Chanukah'))?.day).toBe(6);
    expect(k30?.learning.rambam1?.halachos?.[0]?.he).toBe('הלכות שחיטה');
    // d1-6: hebcal's flags by name, its basename, and a year-free name (Rosh Hashana alone renders a year).
    const chan = k30?.events?.find((e) => e.day === 6);
    expect(chan?.kinds).toEqual(expect.arrayContaining(['CHANUKAH_CANDLES', 'MINOR_HOLIDAY']));
    expect(chan?.base).toBe('Chanukah');
    const rh = luach.days.find((d) => d.d === '2027-10-02')?.events?.find((e) => e.base === 'Rosh Hashana' && e.chag);
    expect(rh?.desc).toBe('Rosh Hashana 5788');
    expect(rh?.name).toEqual({ en: 'Rosh Hashana', he: 'ראש השנה' });
    const eve = luach.days.find((d) => d.d === '2026-12-04')?.events?.find((e) => e.base === 'Chanukah');
    expect(eve?.day).toBeNull();
    expect(eve?.kinds).toEqual(expect.arrayContaining(['CHANUKAH_CANDLES', 'EREV']));
    const subs = new Map(j<Subject[]>(DATA_FILES.subjects).map((x) => [x.sid, x]));
    expect([subs.get('cal:03')?.cal_kind, subs.get('cal:03-05')?.cal_kind, subs.get('cal:03-25')?.cal_kind, subs.get('cal:shabbos_shuva')?.cal_kind]).toEqual(['month', 'date', 'named_date', 'named']);
    expect(subs.get('work:tanya')?.cal_kind).toBeUndefined();
    const counts = j<CalendarCounts>(DATA_FILES.calendarCounts);
    expect(counts.by_role?.['cal:03-30']).toBeDefined();
  }, 60_000);

  it('d1-9: series span and rank carried from unified', () => {
    const series = JSON.parse(readFileSync(join(a, DATA_FILES.series), 'utf8')) as Series[];
    const unified = series.filter((s) => s.kind === 'series' && s.src !== 'chasidut' && s.src !== 'ytchassidus' && s.src !== 'yoelchazara' && !DRIVE.has(s.src));
    // series_ord: 1..N over the unified series once each; null on teacher folders
    expect(unified.map((s) => s.series_ord).sort((x, y) => (x ?? 0) - (y ?? 0))).toEqual(unified.map((_, i) => i + 1));
    expect(series.filter((s) => s.kind === 'teacher_folder').every((s) => s.series_ord === null && s.span_method === null)).toBe(true);
    // Reb Yoel's Series #4 on Likkutei Amarim (HM 703): chapters 9–16, from its members
    const s703 = series.find((s) => s.id === '703') as Series;
    expect([s703.start_section, s703.end_section, s703.span_method]).toEqual(['sec:tanya/likkutei_amarim:9', 'sec:tanya/likkutei_amarim:16', 'members']);
    // the series of one speaker are contiguous in series_ord
    const bySp = new Map<number | null, number[]>();
    for (const s of unified) bySp.set(s.speaker_id, [...(bySp.get(s.speaker_id) ?? []), s.series_ord as number]);
    for (const ords of bySp.values()) expect(Math.max(...ords) - Math.min(...ords) + 1).toBe(ords.length);
  }, 60_000);

  it('d1-10: Tanya Yomi portions in the luach, the detail rows and calendar/tanya-yomi.json', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const ty = j<TanyaYomi>(DATA_FILES.tanyaYomi);
    expect(ty.portions.length).toBe(744);
    expect(ty.portions.every((p) => p.r.length > 0)).toBe(true);
    // a Hebrew class on every portion whose text is in the data; the eight others are the title page, the Approbation and the Foreword
    expect(ty.portions.filter((p) => !p.he).every((p) => /Title Page|Approbation|Foreword/.test(p.from))).toBe(true);
    const luach = j<Luach>(DATA_FILES.luach);
    const day = (d: string) => luach.days.find((x) => x.d === d)?.learning.tanya;
    // 30 Kislev 5787: the cycle begun 19 Kislev 5787, a leap year; LA 4:2 -> 4:5
    const k30 = day('2026-12-10');
    expect(k30?.portion).toMatchObject({ cycle: 'leap', cycle_year: 5787, cal: ['cal:03-30'], chapters: [{ sid: 'sec:tanya/likkutei_amarim:4', unit: 'LA 4', part: 'middle' }] });
    expect(k30?.sids).toEqual(['sec:tanya/likkutei_amarim:4']);
    // 1 Tishrei 5788 (a regular year) still belongs to the leap cycle begun in 5787
    expect(day('2027-10-02')?.portion).toMatchObject({ cycle: 'leap', cycle_year: 5787 });
    // every day has a portion; its rows are daily-Tanya rows naming that portion
    expect(luach.days.every((d) => d.learning.tanya?.portion !== undefined)).toBe(true);
    const o = k30?.portion?.r[0] as number;
    const row = j<DetailChunk>(detailChunkPath(o)).rows.find((x) => x.o === o);
    expect(row?.work).toContain('work:tanya/daily');
    expect(row?.tanya_portion?.tyid).toBe(k30?.portion?.tyid);
    expect(row?.section).toEqual([]);
    // a chapter lists its portions: LA 5 is covered by three regular-cycle portions and one leap one
    expect(ty.by_sid['sec:tanya/likkutei_amarim:5']?.length).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('d1-11: zichronos rows, pieces, copies, totals, calendar', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const z = idx.src.flatMap((s, o) => (s === 'zichronos' ? [o] : []));
    expect(z.length).toBe(916);
    // the zichronos rows come last but for the chasidut rows (d1-15) and the ytchassidus rows (d1-16), z-<site id>
    const nC = idx.src.filter((s) => s === 'chasidut' || s === 'ytchassidus' || s === 'yoelchazara' || DRIVE.has(s)).length;
    expect(z[0]).toBe(idx.n - 916 - nC);
    expect(idx.id[z[0] as number]).toMatch(/^z-[a-z0-9-]+$/);
    // 405 pieces point at their full recording; 19 copies are dup rows
    expect(z.filter((o) => idx.pc?.[o] != null).length).toBe(405);
    expect(z.filter((o) => idx.dup?.[o] === 1).length).toBe(19);
    // counted: the 492 the site lists plus one unlisted recording whose `same` is null
    const counted = z.filter((o) => idx.c[o] === null && idx.dup?.[o] !== 1 && idx.pc?.[o] == null);
    expect(counted.length).toBe(493);
    const sel = j<Speaker[]>(DATA_FILES.speakers).find((s) => s.id === 98) as Speaker;
    expect(sel.by_src.zichronos).toBe(909);
    // a piece: its full recording lists it among an installment's pieces
    const rowOf = (o: number) => j<DetailChunk>(detailChunkPath(o)).rows.find((x) => x.o === o);
    const pieceO = z.find((o) => idx.pc?.[o] != null && rowOf(o)?.zichronos?.piece_of?.installment != null) as number;
    const piece = rowOf(pieceO);
    const full = rowOf(idx.pc?.[pieceO] as number);
    expect(full?.zichronos?.installments.some((t) => t.pieces.includes(piece?.id ?? ''))).toBe(true);
    expect(piece?.flags).toContain('zichronos_piece');
    // stories for 19 Kislev: zichronos rows carry the day sid in `f`, and the index finds them
    const subjects = j<Subject[]>(DATA_FILES.subjects);
    const k19 = subjects.find((s) => s.sid === 'cal:03-19') as Subject;
    expect(z.filter((o) => idx.f[o]?.includes(k19.i)).length).toBeGreaterThanOrEqual(3);
    // Rabbi Seligson's index: Purim Katan is 14 Adar I
    const zs = j<ZichronosSubject[]>(DATA_FILES.zichronosSubjects);
    expect(zs.length).toBe(237);
    expect(zs.find((s) => s.name === 'Purim Katan')?.cal).toEqual(['cal:13-14']);
    // d1-12: every zichronos row is a story (owner statement); topic subjects carry archive subjects into the facets
    const kStory = subjects.find((s) => s.sid === 'genre:story') as Subject;
    expect(z.every((o) => idx.f[o]?.includes(kStory.i))).toBe(true);
    expect(zs.filter((s) => s.kind === 'topic' && s.topic_method !== null).length).toBe(165);
    expect(zs.find((s) => s.name === 'Rashi')).toMatchObject({ topics: ['person:rashi'], topic_method: 'derived_exact_name' });
    const rashiO = zs.find((s) => s.name === 'Rashi')?.refs[0]?.o as number;
    expect(rowOf(rashiO)?.persons).toContain('person:rashi');
  }, 60_000);

  it('class names: one kind of name for every series of a teacher on a sefer', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const row = (id: string) => {
      const o = idx.id.findIndex((x) => String(x) === id);
      return j<DetailChunk>(detailChunkPath(o)).rows.find((x) => x.o === o)!;
    };
    // chasidut 5959: the tenth class of its series, the first on chapter 2
    const c = row('c-4lj');
    expect(c.title).toBe('דרך חיים פרק ב – חלק א (תשע"ג–תשע"ד)');
    expect([idx.t[c.o], c.part_no, c.title_method]).toEqual([c.title, 1, 'class_name']);
    expect(c.class_name).toMatchObject({ method: 'built', source_title: 'ספר דרך חיים שערי תשובה חלק י', part_method: 'counted', source_part_no: 10 });
    expect(c.round).toEqual({ key: '5773-5774', about: 'sec:derech_chaim:2', no: 5, ord: 5, he: 'סדרה 5 · תשע"ג–תשע"ד', en: 'Series 5 · 5773–5774', year: 5773, method: 'pass' });
    // 14865 and 14864 were put up last part first
    expect(row('c-bgx').series_pos!).toBeLessThan(row('c-bgw').series_pos!);
  }, 60_000);

  it('d1-14: mgourarie rows: only what gurari lacks, filed in gurari folders where the series continues', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const rowOf = (o: number) => j<DetailChunk>(detailChunkPath(o)).rows.find((x) => x.o === o);
    const m = idx.src.flatMap((s, o) => (s === 'mgourarie' ? [o] : [])).map((o) => rowOf(o)!);
    // the 10 uploads; none of the 173 messages crosswalked to a gurari file comes again
    expect(m.length).toBe(10);
    expect(m.every((r) => r.speaker_id === 73 && r.id.startsWith('m-') && r.play?.src === 'r2' && r.link?.src === 'mgourarie')).toBe(true);
    expect(m.every((r) => r.teacher?.source_id?.startsWith('tg:mgourarie/') && r.ids.drive_id === null)).toBe(true);
    const gurari = idx.src.flatMap((s, o) => (s === 'gurari' ? [o] : [])).map((o) => rowOf(o)!);
    expect(gurari.filter((r) => r.teacher?.telegram_url?.startsWith('https://t.me/mgourarie/')).length).toBe(173);
    const titles = new Set(gurari.map((r) => r.title));
    expect(m.filter((r) => titles.has(r.title))).toEqual([]);
    // Tanya 17 part B: in gurari's English Likkutei Amorim folder, chapter 17, numbered after gurari's 17 part A (46)
    const series = j<Series[]>(DATA_FILES.series);
    const t17 = m.find((r) => r.section.includes('sec:tanya/likkutei_amarim:17'))!;
    const la = series.find((s) => s.id === t17.series_id)!;
    expect(la.src).toBe('gurari');
    expect(la.teacher?.folder_path).toBe('תניא - אנגלית/1. Likkutei Amorim');
    expect(t17.part_no).toBe(47);
    expect(la.r.indexOf(t17.o)).toBe(la.r.length - 1);
    expect(rowOf(la.r[la.r.length - 2] as number)?.part_no).toBe(46);
    // the three series gurari has none of are folders of their own; a channel series with no rows is no folder
    const own = series.filter((s) => s.src === 'mgourarie');
    expect(own.map((s) => [s.label, s.count]).sort()).toEqual([['Maamarim/Basi LeGani 5740 (Sikum)', 2], ['Maamarim/Padah Vesholom 5739', 3], ['Moadim', 2]]);
    expect(own.every((s) => s.path.startsWith('/teachers/mgourarie/'))).toBe(true);
    const sp = j<Speaker[]>(DATA_FILES.speakers).find((s) => s.id === 73) as Speaker;
    expect(sp.by_src.mgourarie).toBe(10);
  }, 60_000);

  it('2026-12-22: the channel\'s courses, as chasidut\'s: carried onto the rows and into courses.json', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const rowOf = (o: number) => j<DetailChunk>(detailChunkPath(o)).rows.find((x) => x.o === o);
    const at = (id: string) => rowOf(idx.id.indexOf(id))!;
    const courses = j<Course[]>(DATA_FILES.courses);
    const byId = new Map(courses.map((c) => [c.id, c]));
    expect(byId.size).toBe(courses.length);
    // R' Shlomo Kaplan's Samach-Vav classes (החודש הזה לכם, ויולך): the hemshech, and one course of that year
    const ks = ['y-63k', 'y-64l', 'y-697', 'y-6g6'].map(at);
    expect(ks.every((r) => r.work.includes('work:hemshech_samach_vav') && r.course !== undefined)).toBe(true);
    // his Hadranim join the course HM's recordings of them are in (unified's id for the speaker and key)
    const had = byId.get(at('y-5fl').course!.id)!;
    expect(had).toMatchObject({ speaker_id: 59, key: 'w:work:hadranim:year:5735' });
    expect(new Set(had.r.map((o) => idx.src[o])).has('hm')).toBe(true);
    expect(had.r).toContain(idx.id.indexOf('y-5fl'));
    // a course only the channel has: a numbered run of titles
    const run = byId.get(at('y-1rw').course!.id)!;
    expect(run).toMatchObject({ method: 'stem', name: 'Bitachon & Emunah', speaker_id: 12 });
    expect(run.r.every((o) => idx.src[o] === 'ytchassidus')).toBe(true);
    // a daily Hayom Yom class is in no course
    expect(at('y-9if').course).toBeUndefined();
  }, 60_000);

  it('2026-12-30: the Tanya classes of Emunas: each in Likkutei Amarim, on a chapter, by one teacher, linked to its page there, never copied', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const rows = idx.src.flatMap((s, o) => (s === 'emunas' ? [j<DetailChunk>(detailChunkPath(o)).rows.find((r) => r.o === o) as RecordingDetail] : []));
    expect(rows.length).toBeGreaterThan(90);   // read online at each build (../../../../linked/README.md): one can come or go without a commit here
    expect(rows.every((r) => /^d-[0-9a-z]+$/.test(r.id) && r.speaker_id === 184)).toBe(true);
    expect(rows.every((r) => r.play?.url.startsWith('https://media.emunas.com/'))).toBe(true);
    expect(rows.every((r) => /^https:\/\/library\.emunas\.com\/(en|yi)\/shiur\/[\w-]+\/$/.test(r.link?.url ?? ''))).toBe(true);
    expect(new Set(rows.map((r) => r.lang))).toEqual(new Set(['en', 'yi']));
  }, 60_000);

  it('2026-12-30: the classes of Shaar HaYichud Resources: two teachers, linked and not copied, the original recordings a round of their own, a chapter for all but the introduction and the addenda', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const rows = idx.src.flatMap((s, o) => (s === 'shaarhayichud' ? [j<DetailChunk>(detailChunkPath(o)).rows.find((r) => r.o === o) as RecordingDetail] : []));
    expect(rows.length).toBeGreaterThan(350);   // read online at each build (../../../../linked/README.md), like Emunas's
    expect(new Set(rows.map((r) => r.speaker_id))).toEqual(new Set([30032, 30033]));
    expect(rows.every((r) => r.lang === 'en' && r.play?.url.startsWith('https://media.shaarhayichudresources.com/') && r.link?.url.startsWith('https://www.shaarhayichudresources.com/classes/'))).toBe(true);
    const sefer = rows.filter((r) => r.work.includes('work:shaar_hayichud_mitteler'));
    const chapters = (rs: RecordingDetail[]): Set<string> => new Set(rs.flatMap((r) => r.section));
    expect(chapters(sefer).size).toBe(54);
    const [original, full] = ['original', 'full'].map((k) => chapters(sefer.filter((r) => r.round?.key === k))) as [Set<string>, Set<string>];
    expect(original.size).toBeGreaterThan(0);
    expect(full).toEqual(original);
    expect(sefer.filter((r) => !r.section.length).length).toBeLessThan(50);
  }, 60_000);

  it('2026-12-25: the copied Drives: every file a row, its longer version of a recording the main one, no link to a Drive that is not open; 2026-12-26: every video a row that links to YouTube', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    // the linked sources are not copied: their own tests are above
    const os = idx.src.flatMap((s, o) => (DRIVE.has(s) && s !== 'emunas' && s !== 'shaarhayichud' ? [o] : []));
    const chunks = new Map<string, Map<number, RecordingDetail>>();
    const rowOf = (o: number): RecordingDetail => {
      const p = detailChunkPath(o);
      let c = chunks.get(p);
      if (!c) chunks.set(p, (c = new Map(j<DetailChunk>(p).rows.map((r) => [r.o, r]))));
      return c.get(o) as RecordingDetail;
    };
    const rows = os.map(rowOf);
    expect(rows.length).toBeGreaterThanOrEqual(3452);
    expect(rows.every((r) => /^d-[0-9a-z]+$/.test(r.id) && r.drive !== undefined && r.play?.src === 'r2')).toBe(true);
    expect(rows.filter((r) => r.src === 'kaplan').every((r) => r.link === null)).toBe(true);
    const files = rows.filter((r) => r.drive?.video_id === null);
    const videos = rows.filter((r) => r.drive?.video_id !== null);
    expect(files.filter((r) => r.src !== 'kaplan' && r.drive?.status === 'live').every((r) => r.link?.url.startsWith('https://drive.google.com/file/d/'))).toBe(true);
    expect(files.every((r) => r.ids.drive_id !== null)).toBe(true);
    // the channels of mayonei, heichalmonsey and dalfin: a video's link is its watch page, it has no Drive id or path
    expect(videos.length).toBeGreaterThanOrEqual(1800);
    expect(new Set(videos.map((r) => r.src))).toEqual(new Set(['mayonei', 'heichalmonsey', 'dalfin']));
    expect(videos.every((r) => r.ids.drive_id === null && r.drive?.path === '')).toBe(true);
    expect(videos.filter((r) => r.drive?.status === 'live').every((r) => r.link?.url === `https://www.youtube.com/watch?v=${r.drive?.video_id}`)).toBe(true);
    expect(rows.filter((r) => r.src === 'dalfin').every((r) => r.speaker_id === 10052 && r.drive?.video_id !== null)).toBe(true);
    // a video's playlists by name, a Drive file has none (2026-12-27)
    expect(files.every((r) => r.drive?.playlists === undefined)).toBe(true);
    expect(rows.filter((r) => r.src === 'dalfin' && r.drive?.playlists?.some((p) => p.name === 'History')).length).toBeGreaterThan(200);
    // confirmed by audio: in one cluster with the recording it holds, and counted once
    const cl = new Map(j<Cluster[]>(DATA_FILES.clusters).map((c) => [c.id, c]));
    const same = rows.filter((r) => r.drive?.same_as?.tier === 'A');
    expect(same.length).toBeGreaterThan(50);
    for (const r of same) {
      const c = cl.get(r.cluster?.id as number) as Cluster;
      expect(c.members).toContain(r.id);
      expect(c.members.filter((m) => idx.c[idx.id.indexOf(m)] === null)).toEqual([c.canonical]);
    }
  }, 60_000);

  it('2026-12-22: the longer version of a recording is the canonical row, and the copy stays linked', () => {
    const j = <T>(p: string): T => JSON.parse(readFileSync(join(a, p), 'utf8')) as T;
    const idx = j<RecordingIndex>(DATA_FILES.index);
    const rowOf = (o: number) => j<DetailChunk>(detailChunkPath(o)).rows.find((x) => x.o === o);
    const at = (id: string) => rowOf(idx.id.indexOf(id))!;
    // c-4on is HM 12464 and 20 minutes more; HM 12462 and 12463 (c-4oh's evening) stay the main rows of their own
    const main = at('c-4on');
    const copy = at('12464');
    expect([main.canonical, copy.canonical]).toEqual([true, false]);
    expect(copy.cluster).toEqual(main.cluster);
    // (with y-2zf, the channel's whole evening, which plays most of its length in 12464)
    expect(main.cluster).toMatchObject({ canonical: 'c-4on', members: ['12464', 'c-4on', 'y-2zf'] });
    expect(j<Cluster[]>(DATA_FILES.clusters).find((c) => c.canonical === 'c-4on')?.canonical_method).toBe('event_audio_longer');
    expect([at('12462').canonical, at('12463').canonical]).toEqual([true, true]);
    // counted once, by the longer one; it plays its own file and offers the copy's
    expect(idx.c[idx.id.indexOf('12464')]).toBe(idx.id.indexOf('c-4on'));
    expect(idx.c[idx.id.indexOf('c-4on')]).toBeNull();
    expect(main.duration_s).toBeGreaterThan(copy.duration_s as number);
    expect(main.play?.src).toBe('r2');
    expect(main.alts.some((x) => x.src === 'hm')).toBe(true);
    // y-it keeps the day HM 12164 states (it has only the year)
    expect(at('y-it').class_date).toMatchObject({ recorded_date: '2012-06-23', method: 'from_contained_copy' });
    // several recordings inside one: all in its cluster
    expect(at('y-v7').cluster?.members).toEqual(expect.arrayContaining(['c-3xn', 'c-3xr', 'c-3xt', 'y-v7']));
    expect(at('y-v7').cluster?.canonical).toBe('y-v7');
  }, 60_000);

  it('with hm and otzer in link mode no file names their audio hosts', () => {
    const c = mkdtempSync(join(tmpdir(), 'tlt-data-link-'));
    try {
      build({ sitesRoot, out: c, luachFrom: '2026-12-01', modeOverride: { hm: 'link', otzer: 'link', zichronos: 'link' } });
      for (const p of walk(c)) expect(/media\.heichalapp\.com|linodeobjects\.com|anchor\.fm\/s\/|audio\.zichronos\.app/.test(readFileSync(p, 'utf8')), p).toBe(false);
      expect(verify(sitesRoot, c).problems).toEqual([]);
    } finally {
      rmSync(c, { recursive: true, force: true });
    }
  }, 120_000);
});
