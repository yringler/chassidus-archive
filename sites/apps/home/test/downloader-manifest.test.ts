import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { DOWNLOADER_FILES, DOWNLOADER_MANIFEST, DOWNLOADER_SUMS } from '../src/downloader';
import {
  EXPECTED_ASSETS,
  MANIFEST_KEY,
  SUMS_NAME,
  buildManifest,
  contentTypeOf,
  keyOf,
  parseSums,
  pathOf,
  planTsv,
  releasedDate,
  uploadPlan,
  versionOf,
  type Asset,
} from '../scripts/downloader-manifest';

const SCRIPT = fileURLToPath(new URL('../scripts/downloader-manifest.ts', import.meta.url));
const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const hex = (s: string) => createHash('sha256').update(s).digest('hex');
const ASSETS: Asset[] = EXPECTED_ASSETS.map((name, i) => ({ name, size: 1000 + i, sha256: hex(name) }));
const SUMS = new Map(ASSETS.map((a) => [a.name, a.sha256]));

describe('the page, the release and the upload agree', () => {
  it('on the five file names, their paths, SHA256SUMS.txt and the manifest', () => {
    expect([...EXPECTED_ASSETS]).toEqual(DOWNLOADER_FILES.map((f) => f.name));
    for (const f of DOWNLOADER_FILES) expect(pathOf(f.name)).toBe(f.path);
    expect(DOWNLOADER_SUMS).toEqual({ name: SUMS_NAME, path: pathOf(SUMS_NAME) });
    // The bucket is served at the audio host's root: key k is path /k.
    expect(`/${MANIFEST_KEY}`).toBe(DOWNLOADER_MANIFEST);
  });

  it('with the names downloader/publish.sh gives and the release workflow checksums', () => {
    const publish = readFileSync(join(REPO, 'downloader/publish.sh'), 'utf8');
    const given = [...publish.matchAll(/echo "(Chassidus-Downloader-[^"]+)"/g)].map((m) => m[1]);
    expect(given.sort()).toEqual([...EXPECTED_ASSETS].sort());
    const release = readFileSync(join(REPO, '.github/workflows/downloader-release.yml'), 'utf8');
    expect(release).toContain('sha256sum Chassidus-Downloader-* > SHA256SUMS.txt');
    expect(release).toContain('uses: ./.github/workflows/downloader-site.yml');
  });
});

describe('versionOf and releasedDate', () => {
  it('accepts only downloader-vX.Y.Z', () => {
    expect(versionOf('downloader-v1.1.0')).toBe('1.1.0');
    for (const bad of ['v1.1.0', 'downloader-v1.1', 'downloader-v1.1.0-rc1', 'downloader-v1.1.0\n', 'x downloader-v1.1.0']) {
      expect(() => versionOf(bad)).toThrow(/downloader-v1\.2\.3/);
    }
  });
  it('turns a date or a gh timestamp into the UTC date', () => {
    expect(releasedDate('2026-11-20')).toBe('2026-11-20');
    expect(releasedDate('2026-11-20T23:30:00Z')).toBe('2026-11-20');
    expect(releasedDate('2026-11-21T01:00:00+02:00')).toBe('2026-11-20');
    expect(() => releasedDate('20 Nov 2026')).toThrow(/ISO/);
    expect(() => releasedDate('2026-13-45')).toThrow(/ISO/);
    expect(() => releasedDate('2026-02-30')).toThrow(/ISO/);
  });
});

describe('parseSums', () => {
  it('reads sha256sum output in text and binary mode', () => {
    const a = hex('a');
    const b = hex('b').toUpperCase();
    expect([...parseSums(`${a}  A.exe\n${b} *B.zip\r\n\n`)]).toEqual([
      ['A.exe', a],
      ['B.zip', b.toLowerCase()],
    ]);
  });
  it('rejects malformed lines and duplicates', () => {
    expect(() => parseSums('abc  A.exe')).toThrow(/line 1/);
    expect(() => parseSums(`${hex('a')}  A.exe\n${hex('b')}  A.exe`)).toThrow(/twice/);
  });
});

describe('buildManifest', () => {
  it('lists the five programs in page order with lowercase paths, sizes and hashes', () => {
    const m = buildManifest('downloader-v1.1.0', '2026-11-20T10:00:00Z', [...ASSETS].reverse(), SUMS);
    expect(m.version).toBe('1.1.0');
    expect(m.tag).toBe('downloader-v1.1.0');
    expect(m.released).toBe('2026-11-20');
    expect(m.files.map((f) => f.name)).toEqual([...EXPECTED_ASSETS]);
    expect(m.files[0]).toEqual({
      name: 'Chassidus-Downloader-Windows.exe',
      path: '/downloader/latest/chassidus-downloader-windows.exe',
      size: 1000,
      sha256: hex('Chassidus-Downloader-Windows.exe'),
    });
  });
  it('refuses a missing, extra, empty or mismatched file, and a sums entry without a file', () => {
    const build = (assets: Asset[], sums: Map<string, string> = SUMS) => () => buildManifest('downloader-v1.1.0', '2026-11-20', assets, sums);
    expect(build(ASSETS.slice(1))).toThrow(/Chassidus-Downloader-Windows\.exe is missing/);
    const extra = { name: 'Chassidus-Downloader-Extra.exe', size: 5, sha256: hex('x') };
    expect(build([...ASSETS, extra], new Map([...SUMS, [extra.name, extra.sha256]]))).toThrow(/unexpected file Chassidus-Downloader-Extra\.exe/);
    expect(build(ASSETS.map((a, i) => (i === 2 ? { ...a, size: 0 } : a)))).toThrow(/is empty/);
    expect(build(ASSETS.map((a, i) => (i === 3 ? { ...a, sha256: hex('tampered') } : a)))).toThrow(/does not match SHA256SUMS\.txt/);
    const unlisted = new Map(SUMS);
    unlisted.delete('Chassidus-Downloader-Linux.zip');
    expect(build(ASSETS, unlisted)).toThrow(/Linux\.zip is not in SHA256SUMS\.txt/);
    expect(build(ASSETS, new Map([...SUMS, ['Other.zip', hex('o')]]))).toThrow(/lists Other\.zip, which is not in the release/);
    expect(() => buildManifest('downloader-v1', '2026-11-20', ASSETS, SUMS)).toThrow(/downloader-v1\.2\.3/);
  });
});

describe('uploadPlan', () => {
  it('puts the programs and SHA256SUMS.txt as attachments with their types, and the manifest last, all under downloader/', () => {
    const m = buildManifest('downloader-v1.1.0', '2026-11-20', ASSETS, SUMS);
    const plan = uploadPlan(m, '/a', '/o/latest.json');
    expect(plan).toHaveLength(7);
    expect(plan[0]).toEqual({
      file: '/a/Chassidus-Downloader-Windows.exe',
      key: 'downloader/latest/chassidus-downloader-windows.exe',
      contentType: 'application/vnd.microsoft.portable-executable',
      contentDisposition: 'attachment; filename="Chassidus-Downloader-Windows.exe"',
    });
    expect(plan[1]?.contentType).toBe('application/zip');
    expect(plan[5]).toEqual({
      file: '/a/SHA256SUMS.txt',
      key: 'downloader/latest/sha256sums.txt',
      contentType: 'text/plain; charset=utf-8',
      contentDisposition: 'attachment; filename="SHA256SUMS.txt"',
    });
    expect(plan[6]).toEqual({ file: '/o/latest.json', key: MANIFEST_KEY, contentType: 'application/json; charset=utf-8', contentDisposition: null });
    const lines = planTsv(plan).replace(/\n$/, '').split('\n');
    expect(lines).toHaveLength(7);
    expect(lines.every((l) => l.split('\t').length === 4 && l.split('\t')[1]!.startsWith('downloader/'))).toBe(true);
    expect(keyOf('X.EXE')).toBe('downloader/latest/x.exe');
    expect(() => planTsv([{ ...plan[0]!, key: 'gurari/audio/x.mp3' }])).toThrow(/outside downloader/);
  });
  it('has no content type for other extensions', () => {
    expect(() => contentTypeOf('x.dmg')).toThrow();
  });
});

describe('the command line (plain node, as the workflow runs it)', () => {
  let dir = '';
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('checks a release directory and writes latest.json and uploads.tsv', () => {
    dir = mkdtempSync(join(tmpdir(), 'dl-manifest-'));
    const assets = join(dir, 'assets');
    const out = join(dir, 'out');
    mkdirSync(assets);
    mkdirSync(out);
    const sums = EXPECTED_ASSETS.map((name) => {
      writeFileSync(join(assets, name), `bytes of ${name}`);
      return `${hex(`bytes of ${name}`)}  ${name}`;
    });
    writeFileSync(join(assets, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
    const run = () =>
      execFileSync(process.execPath, [SCRIPT, '--dir', assets, '--tag', 'downloader-v1.1.0', '--released', '2026-11-20T08:00:00Z', '--out', out], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    expect(run()).toContain('5 files checked');
    const manifest = JSON.parse(readFileSync(join(out, 'latest.json'), 'utf8')) as { version: string; released: string; files: { size: number }[] };
    expect(manifest.version).toBe('1.1.0');
    expect(manifest.released).toBe('2026-11-20');
    expect(manifest.files[0]?.size).toBe('bytes of Chassidus-Downloader-Windows.exe'.length);
    const tsv = readFileSync(join(out, 'uploads.tsv'), 'utf8').replace(/\n$/, '').split('\n');
    expect(tsv.at(-1)).toBe(`${join(out, 'latest.json')}\tdownloader/latest.json\tapplication/json; charset=utf-8\t`);

    writeFileSync(join(assets, 'Chassidus-Downloader-Linux.zip'), 'tampered');
    expect(run).toThrow(/Linux\.zip does not match/);
  });
});
