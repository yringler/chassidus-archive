/**
 * The mini-site collection's Worker script (stack.md#wrangler). Static assets answer every
 * real page; this script runs only for the paths in `run_worker_first` and for misses:
 *
 * - `/<slug>/today` and `/today`: take the civil date in the visitor's time zone
 *   (`request.cf.timezone`, rolling to the next day at 18:00 local as an approximation of
 *   sunset), look it up in the site's `/<slug>/_/data/today.json` (written by the build from
 *   the luach; no Hebrew date is computed here) and redirect. `/today` uses `TODAY_SITE`.
 *   `?date=YYYY-MM-DD&hour=H` and `?tz=Area/City` override the inputs (tests, sharing a day).
 *   When today.json has `p_il` (Israel's schedule, e.g. a parsha site in a week Israel reads ahead),
 *   it is used for visitors in Israel: `request.cf.country` IL or the time zone Asia/Jerusalem
 *   (`?il=1` / `?il=0` override).
 * - a miss under `/<slug>/` when the site wrote `/<slug>/_/data/moved.json` (`ctx.shard('moved', …)`: pages it no
 *   longer builds): a redirect (302: a page may come back in a later build) to the page that holds the content now,
 *   by exact address, else by the first pattern whose target exists. farbrengen's one-recording evenings use it.
 * - any other miss under `/<slug>/`: that site's themed `/<slug>/404.html`, status 404; anything else
 *   the index's `/404.html`.
 */

interface Fetcher {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}
export interface Env {
  ASSETS: Fetcher;
  /** Site whose today rule `/today` follows (default `yomi`). */
  TODAY_SITE?: string;
}
interface TodayFile {
  from: string;
  to: string;
  p: string[];
  /** Optional: the same for visitors in Israel. */
  p_il?: string[];
}

/** `moved.json`: site-relative addresses with a trailing slash; pattern targets take `$1`… from the match. */
export interface MovedFile {
  exact: Record<string, string>;
  patterns: [string, string][];
}

/** Where a removed page's content is now, site-relative and in order of preference. */
export function movedTargets(m: MovedFile, path: string): string[] {
  const out: string[] = [];
  const x = Object.hasOwn(m.exact, path) ? m.exact[path] : undefined;
  if (x) out.push(x);
  for (const [re, to] of m.patterns) {
    const hit = new RegExp(re).exec(path);
    if (hit) out.push(to.replace(/\$(\d)/g, (_, i: string) => hit[Number(i)] ?? ''));
  }
  return out;
}

/** Is the visitor in Israel (by country, else time zone)? */
export function inIsrael(country: string | null | undefined, tz: string | null | undefined): boolean {
  return country === 'IL' || tz === 'Asia/Jerusalem' || tz === 'Asia/Tel_Aviv';
}

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** Civil date and hour at `now` in a time zone (falls back to UTC on an unknown zone). */
export function localParts(now: Date, tz: string): { date: string; hour: number } {
  let f: Intl.DateTimeFormat;
  try {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  } catch {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  }
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p['year']}-${p['month']}-${p['day']}`, hour: Number(p['hour']) % 24 };
}

/** The day whose learning applies: the civil date, or the next one from 18:00. */
export function effectiveDate(date: string, hour: number): string {
  if (hour < 18) return date;
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function targetFor(t: TodayFile, date: string, il = false): string | null {
  const i = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${t.from}T00:00:00Z`)) / 86400000);
  return (il && Array.isArray(t.p_il) ? t.p_il[i] : undefined) ?? t.p[i] ?? null;
}

async function today(req: Request, env: Env, slug: string): Promise<Response> {
  const url = new URL(req.url);
  const res = await env.ASSETS.fetch(new Request(new URL(`/${slug}/_/data/today.json`, url)));
  if (!res.ok) return notFound(req, env, slug);
  const t = (await res.json()) as TodayFile;
  const cf = (req as Request & { cf?: { timezone?: string; country?: string } }).cf;
  const tz = url.searchParams.get('tz') ?? cf?.timezone ?? 'UTC';
  let { date, hour } = localParts(new Date(), tz);
  const qd = url.searchParams.get('date');
  if (qd && /^\d{4}-\d\d-\d\d$/.test(qd)) {
    date = qd;
    hour = Number(url.searchParams.get('hour') ?? '12');
  }
  const qil = url.searchParams.get('il');
  const il = qil !== null ? qil === '1' : inIsrael(cf?.country, tz);
  const target = targetFor(t, effectiveDate(date, hour), il) ?? `/${slug}/`;
  return new Response(null, { status: 302, headers: { location: new URL(target, url).toString(), 'cache-control': 'no-store' } });
}

/** A redirect for a page the site no longer builds, or null (the site has no `moved.json`, or nothing in it fits). */
async function moved(req: Request, env: Env, slug: string): Promise<Response | null> {
  const url = new URL(req.url);
  const res = await env.ASSETS.fetch(new Request(new URL(`/${slug}/_/data/moved.json`, url)));
  if (!res.ok) return null;
  const path = `${url.pathname.slice(slug.length + 1).replace(/\/$/, '')}/`;
  for (const to of movedTargets((await res.json()) as MovedFile, path)) {
    const target = new URL(`/${slug}${to}`, url);
    if (!(await env.ASSETS.fetch(new Request(new URL(target.pathname, url)))).ok) continue;
    target.search = url.search;
    return new Response(null, { status: 302, headers: { location: target.toString(), 'cache-control': 'no-store' } });
  }
  return null;
}

async function notFound(req: Request, env: Env, slug: string | null): Promise<Response> {
  const url = new URL(req.url);
  for (const p of slug ? [`/${slug}/404.html`, '/404.html'] : ['/404.html']) {
    const r = await env.ASSETS.fetch(new Request(new URL(p, url)));
    if (r.ok) return new Response(r.body, { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  return new Response('Not found', { status: 404 });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length === 1 && parts[0] === 'today') return today(req, env, env.TODAY_SITE ?? 'yomi');
    const slug = parts[0] && SLUG.test(parts[0]) ? parts[0] : null;
    if (slug && parts.length === 2 && parts[1] === 'today') return today(req, env, slug);
    // Not a dynamic path: try the asset (only misses reach here with run_worker_first limited).
    const a = await env.ASSETS.fetch(req);
    if (a.status !== 404) return a;
    return (slug && parts.length > 1 ? await moved(req, env, slug) : null) ?? notFound(req, env, slug);
  },
};
