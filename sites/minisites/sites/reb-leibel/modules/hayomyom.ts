/**
 * `site:hayomyom`: his daily Hayom Yom classes by date (owner decision 2026-12-22), the by-day list this site shares with
 * yomi and farkash (_lib/daily.ts): the months, then a month's days with the newest class year first. Every day links to the
 * same day on yomi, where the other teachers are.
 */
import type { ModuleDef } from '../../../build/context';
import daily from '../../_lib/daily';
import { oneTeacher } from './lib';

const mod: ModuleDef = { name: 'site:hayomyom', pages: daily.pages, render: (page, route, ctx) => oneTeacher(ctx, daily.render(page, route, ctx)) };
export default mod;
