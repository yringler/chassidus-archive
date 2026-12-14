/**
 * The registry's `speaker_pages` (generate.ts `speakerPages`): a one-voice site's home for its speaker, every
 * page whose `:speaker` variable or `PageSpec.speaker` names a speaker, first pages only, the shallowest page
 * of a speaker. The archive's speaker page links to each.
 */
import { describe, expect, it } from 'vitest';
import type { RecordingDetail } from '@tlt/data/types';
import type { SiteJson } from '../config';
import type { PageSpec } from '../context';
import { speakerPages } from '../generate';

const site = (group: string): SiteJson => ({ slug: 's', name: { en: 'S', he: 'ס' }, group } as unknown as SiteJson);
const rows = (...sp: (number | null)[]) => sp.map((speaker_id) => ({ speaker_id }) as RecordingDetail);
const pg = (path: string, vars: Record<string, string> = {}, speaker?: number): PageSpec => ({
  path, vars, title: { en: path, he: path }, ...(speaker === undefined ? {} : { speaker }),
});
const known = (id: number) => id !== 404;

describe('speakerPages', () => {
  it('lists a one-voice site home for the speaker holding more than half its rows', () => {
    expect(speakerPages(site('voices'), '/s', rows(5, 5, 6), [pg('/')], known)).toEqual([{ speaker: 5, path: '/s/', title: { en: 'S', he: 'ס' } }]);
    expect(speakerPages(site('voices'), '/s', rows(5, 6), [pg('/')], known)).toEqual([]);   // half is not more than half
    expect(speakerPages(site('table'), '/s', rows(5, 5, 6), [pg('/')], known)).toEqual([]); // a topic site
  });

  it('reads :speaker and PageSpec.speaker, first pages and the shallowest page only', () => {
    const pages = [
      pg('/teachers/', {}), pg('/teachers/7/', { speaker: '7' }), pg('/teachers/7/page/2/', { speaker: '7' }),
      pg('/teachers/7/torah-or/', { speaker: '7' }), pg('/who/x/', { speaker: 'x' }), pg('/teachers/404/', { speaker: '404' }),
      pg('/course/hm-9/', { series: 'hm-9' }, 9), pg('/course/123/', { series: '123' }),
    ];
    expect(speakerPages(site('sefarim'), '/s', rows(7, 9), pages, known).map((p) => [p.speaker, p.path])).toEqual([
      [7, '/s/teachers/7/'], [9, '/s/course/hm-9/'],
    ]);
  });

  it('on a teacher site, his own pages are under its home', () => {
    const pages = [pg('/'), pg('/teachers/5/', { speaker: '5' }), pg('/teachers/6/', { speaker: '6' })];
    expect(speakerPages(site('voices'), '/s', rows(5, 5, 6), pages, known).map((p) => p.path)).toEqual(['/s/', '/s/teachers/6/']);
  });
});
