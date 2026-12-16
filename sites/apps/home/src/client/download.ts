/**
 * The script of the `/download` page (render.ts `renderDownload`), inlined at the end of `<body>`.
 * The page is complete without it: every link works and both big buttons are filled. This only
 *
 * - highlights the visitor's computer (`detectPlatform`): on Windows and Mac the matching big button
 *   gets "Your computer", moves first, its first-time steps open and its row in the file list is
 *   marked; on Windows on ARM (from `userAgentData`'s high-entropy `architecture`, nothing else) the
 *   Windows button gets the ARM file; on Linux and on phones a note is shown. A Mac's chip is never
 *   guessed (Safari and Firefox cannot tell), so both Mac rows are marked;
 * - fills in the version, the release date and the file sizes from the release manifest
 *   (`latest.json` on the audio host, the section's `data-manifest`), with `textContent` only, and
 *   points the GitHub link at the release's own page. Any failure leaves the page as it is.
 *
 * Every element it reveals was rendered `hidden`. The decisions are pure (src/downloader.ts) and
 * tested without a DOM (test/download.test.ts).
 */
import { DOWNLOADER_RELEASES, detectPlatform, fileFor, formatDay, formatSize, parseManifest, type DlPlatform } from '../downloader';

interface UaData {
  readonly platform?: string;
  getHighEntropyValues?(hints: string[]): Promise<{ readonly architecture?: string }>;
}

const doc = document;
const section = doc.querySelector<HTMLElement>('[data-download]');

const show = (el: Element | null | undefined): void => {
  if (el instanceof HTMLElement) el.hidden = false;
};

function markRows(platforms: readonly DlPlatform[]): void {
  for (const row of doc.querySelectorAll<HTMLElement>('.dl-files .dl-row')) {
    row.toggleAttribute('data-match', platforms.includes(row.dataset['platform'] as DlPlatform));
  }
}

let sizes: ReadonlyMap<string, number> | null = null;

/** Every `[data-size-of="<path>"]` (rendered hidden, with a `<bdi>` inside) gets its file's size. */
function fillSizes(): void {
  if (!sizes) return;
  for (const span of doc.querySelectorAll<HTMLElement>('[data-size-of]')) {
    const size = sizes.get(span.dataset['sizeOf'] ?? '');
    const b = span.querySelector('bdi') ?? span;
    if (size === undefined) {
      span.hidden = true;
      continue;
    }
    b.textContent = formatSize(size);
    span.hidden = false;
  }
}

if (section) {
  const nav = navigator as Navigator & { readonly userAgentData?: UaData };
  const ua = nav.userAgentData;
  const platform = detectPlatform({ ua: nav.userAgent, uaPlatform: ua?.platform, maxTouchPoints: nav.maxTouchPoints });

  if (platform === 'windows' || platform === 'mac') {
    const cell = section.querySelector<HTMLElement>(`.dl-cell[data-platform="${platform}"]`);
    if (cell) {
      cell.setAttribute('data-match', '');
      show(cell.querySelector('.dl-yours'));
      cell.parentElement?.prepend(cell);
    }
    const howto = doc.querySelector<HTMLDetailsElement>(`details.dl-howto[data-platform="${platform}"]`);
    if (howto) howto.open = true;
    markRows(platform === 'windows' ? ['windows'] : ['mac-apple', 'mac-intel']);
  } else if (platform === 'linux') {
    show(section.querySelector('[data-note="linux"]'));
    markRows(['linux']);
  } else if (platform === 'phone') {
    show(section.querySelector('[data-note="phone"]'));
  }

  if (platform === 'windows' && typeof ua?.getHighEntropyValues === 'function') {
    ua.getHighEntropyValues(['architecture'])
      .then(({ architecture }) => {
        if (architecture !== 'arm') return;
        const btn = section.querySelector<HTMLAnchorElement>('.dl-cell[data-platform="windows"] .dl-btn');
        if (!btn) return;
        const arm = fileFor('windows-arm');
        btn.href = new URL(arm.path, btn.href).href;
        for (const el of btn.querySelectorAll<HTMLElement>('[data-size-of]')) el.dataset['sizeOf'] = arm.path;
        for (const el of btn.querySelectorAll<HTMLElement>('[data-for]')) {
          const alt = el.dataset['armFor'];
          if (alt !== undefined) el.textContent = alt;
        }
        show(section.querySelector('[data-arm-other]'));
        markRows(['windows-arm']);
        fillSizes();
      })
      .catch(() => undefined);
  }

  const manifestUrl = section.dataset['manifest'];
  if (manifestUrl) {
    const timeout = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(5000) : undefined;
    fetch(manifestUrl, timeout ? { signal: timeout } : {})
      .then((r) => (r.ok ? r.json() : null))
      .then((raw: unknown) => {
        const m = parseManifest(raw);
        if (!m) return;
        sizes = new Map(m.files.map((f) => [f.path, f.size]));
        fillSizes();
        for (const el of doc.querySelectorAll<HTMLElement>('[data-v]')) el.textContent = m.version;
        for (const el of doc.querySelectorAll<HTMLElement>('[data-d]')) el.textContent = formatDay(m.day, el.dataset['d'] === 'he' ? 'he' : 'en-US');
        show(doc.querySelector('[data-version]'));
        for (const a of doc.querySelectorAll<HTMLAnchorElement>('a[data-release]')) a.href = `${DOWNLOADER_RELEASES}/tag/${encodeURIComponent(m.tag)}`;
      })
      .catch(() => undefined);
  }
}
