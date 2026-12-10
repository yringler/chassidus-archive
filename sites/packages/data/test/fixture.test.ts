/**
 * The fixture in fixtures/v1/ (and fixtures/mini/) type-checks against src/types.ts.
 *
 * JSON imports widen string literals, so each file is checked by compiling a
 * synthetic module `const v: T = <file contents>;` with the TypeScript compiler,
 * using the workspace's own compiler options. Literal unions, excess properties,
 * nulls and `exactOptionalPropertyTypes` are all checked exactly as in app code.
 * A few cross-file invariants follow.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import {
  DATA_FILES,
  DETAIL_CHUNK_SIZE,
  detailChunkPath,
  type AudioIndex,
  type DetailChunk,
  type Manifest,
  type RecordingIndex,
  type Subject,
  type Unit,
  type Series,
  type Cluster,
  type Luach,
} from '../src/types';

const pkg = resolve(import.meta.dirname, '..');
const v1 = join(pkg, 'fixtures/v1');
const mini = join(pkg, 'fixtures/mini');
const sitesRoot = resolve(pkg, '../..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Which type each file must satisfy. */
function typeOf(path: string): string {
  const fixed: Record<string, string> = {
    [DATA_FILES.manifest]: 'Manifest',
    [DATA_FILES.index]: 'RecordingIndex',
    [DATA_FILES.audio]: 'AudioIndex',
    [DATA_FILES.speakers]: 'Speaker[]',
    [DATA_FILES.subjects]: 'Subject[]',
    [DATA_FILES.series]: 'Series[]',
    [DATA_FILES.pieces]: 'Piece[]',
    [DATA_FILES.clusters]: 'Cluster[]',
    [DATA_FILES.units]: 'Unit[]',
    [DATA_FILES.hmCategories]: 'HmCategory[]',
    [DATA_FILES.otzerTerms]: 'OtzerTerm[]',
    [DATA_FILES.entities]: 'SearchEntity[]',
    [DATA_FILES.luach]: 'Luach',
    [DATA_FILES.calendarCounts]: 'CalendarCounts',
  };
  const t = fixed[path];
  if (t) return t;
  if (path.startsWith('recordings/detail/')) return 'DetailChunk';
  if (path.startsWith('slices/speaker/')) return 'SpeakerSlice';
  if (path.startsWith('slices/work/')) return 'WorkSlice';
  if (path.startsWith('mini/')) return 'Registry';
  throw new Error(`no type for ${path}`);
}

const files = [
  ...walk(v1).map((p) => ({ abs: p, rel: relative(v1, p).replaceAll('\\', '/') })),
  ...walk(mini).map((p) => ({ abs: p, rel: 'mini/' + relative(mini, p).replaceAll('\\', '/') })),
  { abs: join(sitesRoot, 'config/audio-policy.json'), rel: 'config/audio-policy.json' },
  { abs: join(sitesRoot, 'config/site.json'), rel: 'config/site.json' },
];
const configTypes: Record<string, string> = { 'config/audio-policy.json': 'AudioPolicy', 'config/site.json': 'SiteConfig' };

const read = <T>(rel: string): T => JSON.parse(readFileSync(join(v1, rel), 'utf8')) as T;

describe('fixture type-checks against types.ts', () => {
  it('every file is assignable to its type', () => {
    const typesPath = join(pkg, 'src/types.ts');
    const cfgPath = join(pkg, 'tsconfig.json');
    const cfg = ts.getParsedCommandLineOfConfigFile(cfgPath, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
    if (!cfg) throw new Error('cannot read tsconfig.json');
    const options: ts.CompilerOptions = { ...cfg.options, noEmit: true, composite: false, declaration: false, emitDeclarationOnly: false, incremental: false, types: [] };

    const virtual = new Map<string, string>();
    for (const f of files) {
      const type = configTypes[f.rel] ?? typeOf(f.rel);
      const name = join(pkg, '.fixture-check', f.rel.replace(/[^a-zA-Z0-9]/g, '_') + '.ts');
      const imp = relative(join(pkg, '.fixture-check'), typesPath).replace(/\.ts$/, '').replaceAll('\\', '/');
      const base = type.replace('[]', '');
      virtual.set(name, `import type { ${base} } from '${imp}';\nexport const v: ${type} = ${readFileSync(f.abs, 'utf8')};\n`);
    }
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (fileName, lang, ...rest) => {
      const text = virtual.get(resolve(fileName));
      return text !== undefined ? ts.createSourceFile(fileName, text, lang) : getSourceFile(fileName, lang, ...rest);
    };
    const fileExists = host.fileExists.bind(host);
    host.fileExists = (f) => virtual.has(resolve(f)) || fileExists(f);
    const readFile = host.readFile.bind(host);
    host.readFile = (f) => virtual.get(resolve(f)) ?? readFile(f);

    const program = ts.createProgram([...virtual.keys()], options, host);
    const diags = ts.getPreEmitDiagnostics(program).map((d) => {
      const where = d.file ? `${relative(pkg, d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}` : '';
      return `${where} ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`;
    });
    expect(diags).toEqual([]);
  }, 120_000);
});

describe('fixture invariants', () => {
  const manifest = read<Manifest>(DATA_FILES.manifest);
  const index = read<RecordingIndex>(DATA_FILES.index);
  const chunk = read<DetailChunk>(detailChunkPath(0));

  it('manifest lists every other file with its bytes and sha256', () => {
    const onDisk = walk(v1).map((p) => relative(v1, p).replaceAll('\\', '/')).filter((p) => p !== DATA_FILES.manifest).sort();
    expect(manifest.files.map((f) => f.path)).toEqual(onDisk);
    for (const f of manifest.files) {
      const b = readFileSync(join(v1, f.path));
      expect(b.length, f.path).toBe(f.bytes);
      expect(createHash('sha256').update(b).digest('hex'), f.path).toBe(f.sha256);
      expect(b.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), `${f.path} has a BOM`).toBe(false);
    }
  });

  it('columns are n long and agree with the detail rows', () => {
    const audio = read<AudioIndex>(DATA_FILES.audio);
    for (const [k, col] of Object.entries(index)) if (Array.isArray(col)) expect(col.length, k).toBe(index.n);
    for (const [k, col] of Object.entries(audio)) if (Array.isArray(col) && !k.endsWith('bases')) expect(col.length, k).toBe(audio.n);
    expect(index.n).toBe(manifest.counts.recordings);
    expect(index.n).toBeLessThanOrEqual(DETAIL_CHUNK_SIZE);
    chunk.rows.forEach((r, o) => {
      expect(r.o).toBe(o);
      expect(index.id[o]).toBe(r.id);
      expect(index.f[o]).toEqual(r.f);
      expect(index.pl[o]).toBe(r.play ? 1 : 0);
      expect(index.c[o] === null).toBe(r.canonical);
      const url = audio.pb[o] == null ? null : audio.play_bases[audio.pb[o]!]! + audio.pu[o];
      expect(url).toBe(r.play?.url ?? null);
    });
  });

  it('every reference resolves', () => {
    const subjects = read<Subject[]>(DATA_FILES.subjects);
    const sids = new Set(subjects.map((s) => s.sid));
    subjects.forEach((s, i) => expect(s.i).toBe(i));
    const units = new Set(read<Unit[]>(DATA_FILES.units).map((u) => u.uid));
    const series = new Set(read<Series[]>(DATA_FILES.series).map((s) => s.id));
    const ids = new Set(index.id);
    for (const r of chunk.rows) {
      for (const i of r.f) expect(subjects[i]).toBeDefined();
      for (const s of [...r.rebbe, ...r.work, ...r.section, ...r.parsha, ...r.cal, ...r.year, ...r.genre, ...r.topics, ...r.persons]) expect(sids.has(s), s).toBe(true);
      for (const u of r.units) expect(units.has(u.uid)).toBe(true);
      if (r.series_id !== null) expect(series.has(r.series_id)).toBe(true);
      for (const m of r.cluster?.members ?? []) expect(ids.has(m)).toBe(true);
    }
    for (const c of read<Cluster[]>(DATA_FILES.clusters)) expect(c.members).toContain(c.canonical);
    for (const d of read<Luach>(DATA_FILES.luach).days) {
      for (const s of [d.cal, ...d.parsha, ...d.parsha_il, ...d.named]) expect(sids.has(s), `${d.d} ${s}`).toBe(true);
      for (const l of [d.learning.rambam1, d.learning.rambam3, d.learning.tanya]) for (const s of l?.sids ?? []) expect(sids.has(s), s).toBe(true);
    }
  });

  it('covers the cases phase 1 and 2 rely on', () => {
    const rows = chunk.rows;
    const hebrew = /[א-ת]/;
    expect(rows.some((r) => r.l === 'he' && hebrew.test(r.title))).toBe(true);
    expect(rows.some((r) => r.l === 'yi')).toBe(true);
    expect(rows.some((r) => r.l === 'en' && !hebrew.test(r.title))).toBe(true);
    expect(rows.some((r) => r.speaker_id === null)).toBe(true);
    expect(rows.some((r) => r.f.length === 0)).toBe(true);
    expect(read<Unit[]>(DATA_FILES.units).some((u) => u.r.length === 12)).toBe(true);
    expect(rows.some((r) => r.cluster?.kind === 'cross_site')).toBe(true);
    expect(rows.some((r) => r.dead && r.play === null && r.link !== null)).toBe(true);
    expect(rows.filter((r) => r.src === 'gurari').length).toBeGreaterThanOrEqual(1);
    expect(rows.filter((r) => r.src === 'baras').length).toBeGreaterThanOrEqual(1);
    const facets = new Set(read<Subject[]>(DATA_FILES.subjects).filter((s) => s.canonical > 0).map((s) => s.facet));
    for (const f of ['rebbe', 'work', 'section', 'piece', 'parsha', 'calendar', 'year', 'genre', 'topic', 'tag', 'person']) expect(facets.has(f as Subject['facet']), f).toBe(true);
  });
});
