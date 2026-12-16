/**
 * The Chassidus Shiurim Downloader (`downloader/` at the repository root) as the `/download` page
 * offers it. Pure data and pure functions, imported by the page template (render.ts) and by the
 * page's browser script (client/download.ts); no Node or DOM imports.
 *
 * The files are the release assets of `.github/workflows/downloader-release.yml` (the names
 * `downloader/publish.sh` gives). `.github/workflows/downloader-site.yml` copies each release into
 * the R2 bucket `chassidus` under `downloader/latest/<name in lower case>` (with the original name
 * in Content-Disposition) and writes `downloader/latest.json` last; the bucket is served at the
 * audio host (`audio_host` in config/site.json, `chassidus.torahlearningtools.com`), so the page
 * links `https://<audio_host>/downloader/latest/…`, never github.com (filtered connections often
 * block it). `scripts/downloader-manifest.ts` checks a release against the same names
 * (test/download.test.ts keeps the two lists equal).
 */

export type DlPlatform = 'windows' | 'mac-apple' | 'windows-arm' | 'mac-intel' | 'linux';

export interface DlFile {
  readonly platform: DlPlatform;
  /** The release asset's name, shown on the page and sent in Content-Disposition. */
  readonly name: string;
  /** Path on the audio host: `/downloader/latest/` + the name in lower case. */
  readonly path: string;
  readonly ext: '.exe' | '.zip';
  /** The row's label in the file list, [en, he]. */
  readonly label: readonly [string, string];
}

/** Where the latest release lives on the audio host (the R2 key prefix with a leading slash). */
export const DOWNLOADER_BASE = '/downloader/latest/';
/** The release manifest: `{ version, released, tag, files: [{ name, path, size, sha256 }] }`. */
export const DOWNLOADER_MANIFEST = '/downloader/latest.json';
/** Every release, with its notes: the fallback where github.com is reachable. */
export const DOWNLOADER_RELEASES = 'https://github.com/yringler/chassidus-archive/releases';

const ASSET: Readonly<Record<DlPlatform, { suffix: string; ext: DlFile['ext']; label: readonly [string, string] }>> = {
  windows: { suffix: 'Windows', ext: '.exe', label: ['Windows (most computers)', 'Windows (רוב המחשבים)'] },
  'mac-apple': { suffix: 'Mac-AppleSilicon', ext: '.zip', label: ['Mac with an Apple chip (M1, M2, M3, M4…)', 'מק עם שבב Apple (M1, M2, M3, M4…)'] },
  'windows-arm': {
    suffix: 'Windows-ARM',
    ext: '.exe',
    label: ['Windows on ARM (Surface Pro X, Copilot+ laptops)', 'Windows על ARM (Surface Pro X, מחשבי Copilot+)'],
  },
  'mac-intel': { suffix: 'Mac-Intel', ext: '.zip', label: ['Mac with an Intel chip (older Macs)', 'מק עם מעבד Intel (מחשבי מק ישנים)'] },
  linux: { suffix: 'Linux', ext: '.zip', label: ['Linux', 'Linux'] },
};

/** Page order: the two big buttons first. */
export const DL_PLATFORMS: readonly DlPlatform[] = ['windows', 'mac-apple', 'windows-arm', 'mac-intel', 'linux'];

export const DOWNLOADER_FILES: readonly DlFile[] = DL_PLATFORMS.map((platform) => {
  const { suffix, ext, label } = ASSET[platform];
  const name = `Chassidus-Downloader-${suffix}${ext}`;
  return { platform, name, path: DOWNLOADER_BASE + name.toLowerCase(), ext, label };
});

export function fileFor(platform: DlPlatform): DlFile {
  const f = DOWNLOADER_FILES.find((x) => x.platform === platform);
  if (!f) throw new Error(`downloader: no file for ${platform}`);
  return f;
}

export const DOWNLOADER_SUMS = { name: 'SHA256SUMS.txt', path: `${DOWNLOADER_BASE}sha256sums.txt` } as const;

/** Every path on the audio host the page links. */
export const DOWNLOADER_PATHS: readonly string[] = [...DOWNLOADER_FILES.map((f) => f.path), DOWNLOADER_SUMS.path];

// ------------------------------------------------------------------------- browser decisions

export type Detected = 'windows' | 'mac' | 'linux' | 'phone' | null;

export interface PlatformInput {
  readonly ua: string;
  /** `navigator.userAgentData.platform` where the browser has it (Chromium). */
  readonly uaPlatform?: string | undefined;
  readonly maxTouchPoints?: number | undefined;
}

/** The visitor's kind of computer, from the user agent; null when unknown (ChromeOS included). */
export function detectPlatform({ ua, uaPlatform, maxTouchPoints = 0 }: PlatformInput): Detected {
  if (/Android|iPhone|iPad|iPod/.test(ua)) return 'phone';
  // iPadOS Safari presents itself as a Mac; a Mac has no touch points.
  if (/Macintosh/.test(ua) && maxTouchPoints > 1) return 'phone';
  const p = (uaPlatform ?? '').trim();
  if (p !== '') {
    if (p === 'Android' || p === 'iOS') return 'phone';
    if (p === 'Windows') return 'windows';
    if (p === 'macOS') return 'mac';
    if (p === 'Linux') return 'linux';
    return null;
  }
  if (/CrOS/.test(ua)) return null;
  if (/Windows NT/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/X11|Linux/.test(ua)) return 'linux';
  return null;
}

export interface ManifestFile {
  readonly path: string;
  readonly size: number;
}

export interface Manifest {
  readonly version: string;
  /** The release's calendar day, `YYYY-MM-DD`. */
  readonly day: string;
  readonly tag: string;
  readonly files: readonly ManifestFile[];
}

const VERSION = /^\d+\.\d+\.\d+$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * The parts of `latest.json` the page uses, or null when it is not one. Extra fields are ignored;
 * a version that is not `x.y.z`, a released day that is not a real `YYYY-MM-DD`, a tag that does
 * not match the version, or a file without a path and a positive whole size rejects it.
 */
export function parseManifest(raw: unknown): Manifest | null {
  if (!isRecord(raw)) return null;
  const { version, released, tag, files } = raw;
  if (typeof version !== 'string' || !VERSION.test(version)) return null;
  if (tag !== `downloader-v${version}`) return null;
  if (typeof released !== 'string') return null;
  const m = DAY.exec(released);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  if (!Array.isArray(files) || files.length === 0) return null;
  const out: ManifestFile[] = [];
  for (const f of files) {
    if (!isRecord(f)) return null;
    const { path, size } = f;
    if (typeof path !== 'string' || !path.startsWith(DOWNLOADER_BASE)) return null;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0) return null;
    out.push({ path, size });
  }
  return { version, day: released, tag, files: out };
}

/** 73400320 → "70 MB" (binary megabytes, as the file managers show them; whole numbers from 10 MB). */
export function formatSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 10) return `${Math.round(mb)} MB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The release day in the interface language ("December 14, 2026", "14 בדצמבר 2026"). */
export function formatDay(day: string, locale: 'en-US' | 'he'): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}
