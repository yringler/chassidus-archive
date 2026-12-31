/**
 * The explorer's Worker script. It runs for `/a/<slug>` and `/p/<slug>` only (`run_worker_first`, scripts/build.ts): a public answer or
 * playlist is sent around by WhatsApp and the like, whose previews read the page as the server gives it and run no script. So the
 * question and the beginning of the answer go into the shell's head; the page itself is the app's (views/shared,
 * views/playlist).
 */
export interface Env {
  ASSETS: { fetch(input: Request | string): Promise<Response> };
  /** From config/site.json, by the build. */
  SEARCH_HOST: string;
  HOME_HOST: string;
  NAME_EN: string;
  NAME_HE: string;
}
export interface SharedAnswer {
  q: string;
  paragraphs: (string | number)[][];
}
export interface SharedPlaylist {
  topic: string;
  parts: { s: number; e: number; title: [string | null, string | null] }[];
}
interface Head { title: string; description: string; lang: 'en' | 'he' }

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cut = (s: string, n: number): string => (s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, '')}…`);

/** What a preview says. That AI wrote it comes first: the end is what gets cut. */
export function headOf(a: SharedAnswer | SharedPlaylist): Head {
  if ('topic' in a) return playlistHead(a);
  const lang = /\p{Script=Hebrew}/u.test(a.q) ? 'he' : 'en';
  const text = a.paragraphs.map((p) => p.filter((x) => typeof x === 'string').join('')).join(' ').replace(/\s+/g, ' ').trim();
  const label = lang === 'he' ? 'תשובה שנכתבה בידי AI, ייתכנו טעויות. אפשר לשמוע את השיעורים עצמם.' : 'Written by AI, may be mistaken. Hear the classes it came from.';
  return { title: cut(a.q, 110), description: `${label} ${cut(text, 160)}`, lang };
}

function playlistHead({ topic, parts }: SharedPlaylist): Head {
  const lang = /\p{Script=Hebrew}/u.test(topic) ? 'he' : 'en';
  const l = lang === 'he' ? 1 : 0;
  const minutes = Math.max(1, Math.round(parts.reduce((n, p) => n + p.e - p.s, 0) / 60));
  const titles = parts.map((p) => p.title[l] ?? p.title[1 - l]).filter(Boolean).join(' · ');
  const label = l ? `${parts.length} קטעים מתוך שיעורים, ${minutes} דק׳. AI בחר אותם וכתב את כותרותיהם, וייתכנו טעויות.` : `${parts.length} parts of classes, ${minutes} min. AI chose them and wrote their titles, and may be mistaken.`;
  return { title: l ? `רשימת השמעה: ${cut(topic, 100)}` : `Playlist: ${cut(topic, 100)}`, description: `${label} ${cut(titles, 160)}`, lang };
}

/** The shell with this answer in its head; null for a link that leads to none. */
export function withHead(html: string, a: SharedAnswer | SharedPlaylist | null, url: string, env: Omit<Env, 'ASSETS'>, what = 'answer'): string {
  const h = a ? headOf(a) : { title: `This ${what} isn’t here`, description: 'It may have been taken down. The classes are still here to hear.', lang: 'en' };
  const og = (name: string, v: string): string => `<meta property="og:${name}" content="${esc(v)}" />`;
  const image = `https://${env.HOME_HOST}/og.jpg`;
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(h.title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () =>
      [
        `<meta name="description" content="${esc(h.description)}" />`,
        og('type', 'article'), og('site_name', h.lang === 'he' ? env.NAME_HE : env.NAME_EN), og('title', h.title), og('description', h.description),
        og('url', url), og('image', image), og('image:width', '1200'), og('image:height', '630'), '<meta name="twitter:card" content="summary" />',
      ].join('\n    '),
    );
}

/** Undefined when the search Worker didn't say: the page asks again by itself. */
async function sharedOf(path: string, slug: string, host: string): Promise<SharedAnswer | SharedPlaylist | null | undefined> {
  try {
    const r = await fetch(`https://${host}/v1/${path}?slug=${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(3000) });
    return r.ok ? ((await r.json()) as SharedAnswer | SharedPlaylist) : r.status === 404 ? null : undefined;
  } catch {
    return undefined;
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const [, kind, slug] = /^\/([ap])\/([^/]+)\/?$/.exec(url.pathname) ?? [];
    if (!slug) return env.ASSETS.fetch(req);
    const [shell, a] = await Promise.all([env.ASSETS.fetch(new URL('/', url).toString()), sharedOf(kind === 'p' ? 'playlists/shared' : 'shared', slug, env.SEARCH_HOST)]);
    if (!shell.ok) return shell;
    const headers = new Headers(shell.headers);
    for (const h of ['etag', 'content-length']) headers.delete(h);
    // Whoever shared it sent it to somebody; it isn't for search engines (and AI wrote it).
    headers.set('x-robots-tag', 'noindex');
    headers.set('cache-control', 'no-cache');
    const html = await shell.text();
    return new Response(a === undefined ? html : withHead(html, a, `${url.origin}/${kind}/${slug}`, env, kind === 'p' ? 'playlist' : 'answer'), { status: a === null ? 404 : 200, headers });
  },
};
