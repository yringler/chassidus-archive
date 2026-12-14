/**
 * Day pages for a teacher's calendar: the framework `today` (`by: "day"`), keeping only the days
 * that hold his classes. The framework emits a page for every luach day with an occasion, which
 * on a single teacher's site would be mostly empty pages.
 * params: those of `today` with `by: "day"`.
 */
import { type ModuleDef } from '../../../build/context';
import today, { emittedKeys } from '../../../framework/modules/today/index';

interface DayData { sid: string; chunks?: unknown[] }

const days: ModuleDef = {
  name: 'site:days',
  pages(route, ctx) {
    const all = today.pages(route, ctx);
    const keep = all.filter((pg) => ((pg.data as DayData | null)?.chunks?.length ?? 0) > 0);
    const kept = new Set(keep.map((pg) => (pg.data as DayData).sid));
    const emitted = emittedKeys(ctx, route.path);
    const left = emitted.filter((s) => kept.has(s));
    emitted.splice(0, emitted.length, ...left);
    return keep;
  },
  render: (page, route, ctx) => today.render(page, route, ctx),
};
export default days;
