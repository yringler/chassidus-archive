import { describe, expect, it } from 'vitest';
import { readBrowse, slugMap, writeBrowse } from '../../src/lib/browse';
import { subjects } from './fixture';

describe('browse URL encoding', () => {
  const look = slugMap(subjects);
  it('round-trips', () => {
    const work = subjects.find((s) => s.sid === 'work:tanya/likkutei_amarim')!;
    const q = new URLSearchParams(`work=${work.slug}&language=yi&sp=73&q=tanya&copies=1&sort=title`);
    const s = readBrowse(q, look);
    expect(s.filter).toEqual({ work: [work.i], l: ['yi'], sp: [73] });
    expect(s).toMatchObject({ text: 'tanya', copies: true, sort: 'title' });
    expect(readBrowse(writeBrowse(s, look), look)).toEqual(s);
  });
  it('drops unknown slugs and bad values', () => {
    expect(readBrowse(new URLSearchParams('work=nope&language=xx&sort=bad'), look)).toMatchObject({ filter: {}, sort: null });
  });
});
