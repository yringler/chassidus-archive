/**
 * Which door of farkash's site a recording is behind (not a module: no route names it). Every row is behind exactly one, the
 * first that fits, so the home's doors add up to the site:
 *
 *   farbrengens  `genre:farbrengen`
 *   hayomyom     `work:hayom_yom`
 *   tanya        Tanya and Kuntres Inyana shel Toras HaChassidus (`work`)
 *   maamarim     Sefer HaMaamarim, Melukat among it (`work`)
 *   weekly       the weekly shiur on Heichal Menachem (its series, WEEKLY)
 *   rebbe        a maamar of the Rebbe on neither, by the year it was said (`genre:maamar`, `rebbe:rebbe`, `year`)
 *   talks        a talk for a parsha or a day: otzer's, and the channel's in a playlist whose `Series.shape` is `recurring`
 *                (the weekly parsha) or `occasion` (a yom tov), on no sefer
 *   more         the rest
 *
 * A route or a home door names its rows with `"door": "<key>"` (or a list) instead of `where`; `resolved` turns that into a
 * `where` of the rows' ids, so the framework's modules and reb-yoel's home take it as any other.
 */
import type { RecordingDetail } from '@tlt/data/types';
import type { RouteConfig } from '../../../build/config';
import type { SiteCtx } from '../../../build/context';

export type Door = 'farbrengens' | 'hayomyom' | 'tanya' | 'maamarim' | 'weekly' | 'rebbe' | 'talks' | 'more';

export const WEEKLY = '391490085';

function doorOf(ctx: SiteCtx, r: RecordingDetail): Door {
  const work = (p: string) => r.work.some((w) => w.startsWith(p));
  const maamar = r.genre.includes('genre:maamar');
  if (r.genre.includes('genre:farbrengen')) return 'farbrengens';
  if (work('work:hayom_yom')) return 'hayomyom';
  if (work('work:tanya') || work('work:kuntresim')) return 'tanya';
  if (work('work:sefer_hamaamarim')) return 'maamarim';
  if (r.series_id === WEEKLY) return 'weekly';
  if (maamar && r.year.length && r.rebbe.includes('rebbe:rebbe')) return 'rebbe';
  if (!r.work.length && !maamar) {
    const shape = r.series_id ? ctx.model.series.get(r.series_id)?.shape : null;
    if (r.src === 'otzer' || (r.src === 'ytchassidus' && (shape === 'recurring' || shape === 'occasion'))) return 'talks';
  }
  return 'more';
}

/** The rows behind one or more doors, in the site's order. */
export function doorRows(ctx: SiteCtx, door: Door | Door[]): RecordingDetail[] {
  const by = ctx.cache('fk:doors', () => {
    const m = new Map<Door, RecordingDetail[]>();
    for (const r of ctx.rows) m.set(doorOf(ctx, r), [...(m.get(doorOf(ctx, r)) ?? []), r]);
    return m;
  });
  const want = new Set(Array.isArray(door) ? door : [door]);
  return ctx.rows.filter((r) => [...want].some((d) => by.get(d)?.includes(r)));
}

type WithDoor = { door?: Door | Door[]; where?: unknown };

/** An object (a route's params, a home door, a card) with `door` turned into `where`. */
export function resolveDoor<T extends WithDoor>(ctx: SiteCtx, x: T): T {
  if (!x.door) return x;
  return ctx.cache(`fk:where:${JSON.stringify([x.door, x])}`, () => ({ ...x, where: { in: ['id', doorRows(ctx, x.door as Door).map((r) => r.id)] } }));
}

/** A route whose params name a door. */
export function resolved(ctx: SiteCtx, route: RouteConfig): RouteConfig {
  return route.params?.['door'] ? { ...route, params: resolveDoor(ctx, route.params as WithDoor) as Record<string, unknown> } : route;
}
