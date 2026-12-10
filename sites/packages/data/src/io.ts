/**
 * Reading the committed shard datasets (with their sha256 checks) and writing
 * the output JSON. Every value read here is untrusted third-party data: it is
 * only parsed, copied and re-serialized, never evaluated.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ShardEntry {
  file: string;
  rows: number;
  sha256: string;
}

export interface DatasetManifest {
  rows: number;
  shards: ShardEntry[];
}

export interface Dataset<T> {
  /** Relative to `sites/`, e.g. `../unified/data/recordings`. */
  path: string;
  rows: T[];
  /** sha256 over the manifest's shard hashes, in shard order. */
  sha256: string;
}

export function sha256(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

export function readJson<T>(abs: string): T {
  return JSON.parse(readFileSync(abs, 'utf8')) as T;
}

/**
 * Read a JSONL shard dataset through its `manifest.json`: every shard's bytes must
 * match the manifest's sha256 and row count, and the total must match `rows`.
 */
export function readDataset<T>(sitesRoot: string, rel: string): Dataset<T> {
  const dir = join(sitesRoot, rel);
  const manifest = readJson<DatasetManifest>(join(dir, 'manifest.json'));
  if (!Array.isArray(manifest.shards)) throw new Error(`${rel}: manifest has no shards`);
  const rows: T[] = [];
  for (const shard of manifest.shards) {
    if (!/^[\w.-]+\.jsonl$/.test(shard.file)) throw new Error(`${rel}: bad shard name ${shard.file}`);
    const bytes = readFileSync(join(dir, shard.file));
    const got = sha256(bytes);
    if (got !== shard.sha256) throw new Error(`${rel}/${shard.file}: sha256 ${got} does not match the manifest (${shard.sha256})`);
    const lines = bytes.toString('utf8').split('\n').filter((l) => l.length > 0);
    if (lines.length !== shard.rows) throw new Error(`${rel}/${shard.file}: ${lines.length} rows, manifest says ${shard.rows}`);
    for (const line of lines) rows.push(JSON.parse(line) as T);
  }
  if (rows.length !== manifest.rows) throw new Error(`${rel}: ${rows.length} rows, manifest says ${manifest.rows}`);
  return { path: rel, rows, sha256: sha256(manifest.shards.map((s) => s.sha256).join('')) };
}

function isRecordArray(v: unknown): v is object[] {
  return Array.isArray(v) && v.length > 0 && v.every((x) => x !== null && typeof x === 'object' && !Array.isArray(x));
}

/**
 * Output JSON: UTF-8, Hebrew unescaped, no BOM, trailing newline. Arrays of objects
 * (top level, or a top-level key's value) get one element per line so a diff of two
 * builds is readable; everything else is compact.
 */
export function dump(value: unknown): string {
  const arr = (a: object[]): string => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
  if (isRecordArray(value)) return arr(value) + '\n';
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}\n';
    return (
      '{\n' +
      entries.map(([k, v]) => JSON.stringify(k) + ':' + (isRecordArray(v) ? arr(v) : JSON.stringify(v))).join(',\n') +
      '\n}\n'
    );
  }
  return JSON.stringify(value) + '\n';
}
