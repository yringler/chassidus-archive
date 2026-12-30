/** `buildAids`: which pages help with a chapter, a maamar and a recording, and what their links say (../src/aids.ts). */
import { describe, expect, it } from 'vitest';
import { buildAids, pieceKey } from '../src/aids';
import type { FollowChapter, Guide, LangCode, RecordingDetail, Subject } from '../src/types';

const sub = (sid: string, facet: string, parent: number | null, slug: string, level?: string): Subject => ({ sid, facet, parent, slug, level }) as unknown as Subject;
const subjects = [
  sub('work:tanya/likkutei_amarim', 'work', null, 'tanya/likkutei_amarim'), sub('sec:tanya/likkutei_amarim:3', 'section', 0, 'tanya/likkutei_amarim/3', 'chapter'),
  sub('sec:tanya/likkutei_amarim:הקדמה', 'section', 0, 'kabc', 'front_matter'), sub('piece:x:1:a', 'piece', null, 'k1'), sub('work:other', 'work', null, 'other'), sub('sec:other:1', 'section', 4, 'other/1', 'chapter'),
];
const rec = (o: number, l: LangCode | null, speaker_id: number, more: Partial<RecordingDetail> = {}): RecordingDetail => ({ o, id: `r${o}`, l, speaker_id, canonical: true, piece_sid: 'piece:x:1:a', ...more }) as unknown as RecordingDetail;
const details = [rec(0, 'he', 1), rec(1, 'yi', 2), rec(2, 'he', 2), rec(3, 'en', 87), rec(4, 'en', 5, { canonical: false }), rec(5, 'en', 6, { piece_sid: 'piece:x:2:b' })];
const cls = (o: number, s: number): FollowChapter['classes'][number] => ({ o, role: 'main', stays: [[s, s + 9]], visits: [{ s, e: s + 9, p: 1 }], away: [] });
const chapter = (sid: string, page: string | null, classes: FollowChapter['classes'], more: Partial<FollowChapter> = {}): FollowChapter =>
  ({ sec: sid.slice(4), book: 'tanya', n: 0, sids: [sid], title_he: null, part: null, page, file: '', edition: { en: '', he: '' }, copyright: '', license: '', paras: 1, classes, ...more });
const [THREE, INTRO] = ['/tanya/likkutei-amarim/3/text/', '/tanya/likkutei-amarim/kabc/text/'];
const speakers = [{ id: 1, name_en: 'Reb A', name_he: "ר' א" }];
const at = (...ids: number[]) => ids.map((o) => ({ id: `r${o}`, s: 0, title: ['t', null] as const, gist: null, rough: false }));
const passages = (...ids: number[]) => [{ piece: pieceKey('piece:x:1:a'), passages: [{ id: 'one', title: ['t', null] as const, at: at(...ids) }] }];
const guide = { site: 'a-site', slug: 'a-guide', speaker_id: 1, piece_sid: 'piece:x:1:a', classes: [{ id: 'r0' }] } as unknown as Guide;
const base = { details, subjects, speakers, follow: [], guides: [], passages: [] };

describe('aids', () => {
  it('is empty when there is nothing', () => expect(buildAids(base)).toEqual({ subjects: {}, pieces: {}, recordings: {}, books: [] }));

  it('links a chapter to its text, with the number of classes and their languages, most first', () => {
    const a = buildAids({ ...base, follow: [chapter('sec:tanya/likkutei_amarim:3', THREE, [cls(0, 5), cls(1, 5), cls(2, 5)]), chapter('sec:tanya/likkutei_amarim:הקדמה', INTRO, [cls(1, 1)])] });
    const three = a.subjects['sec:tanya/likkutei_amarim:3']?.[0];
    expect(three?.href).toBe('/tanya/likkutei-amarim/3/text/');
    expect(three?.line[0]).toBe('The printed chapter. AI marks the place as the teacher reads. 3 classes, Hebrew and Yiddish.');
    expect(three?.line[1]).toContain('3 שיעורים, בעברית וביידיש.');
    expect(a.subjects['sec:tanya/likkutei_amarim:הקדמה']?.[0]).toMatchObject({ href: '/tanya/likkutei-amarim/kabc/text/', line: ['The printed text. AI marks the place as the teacher reads. 1 class, Yiddish.', expect.stringContaining('שיעור אחד, ביידיש.')] });
    // r1 reads the introduction first
    expect(a.recordings['r1']?.map((x) => x.href)).toEqual(['/tanya/likkutei-amarim/kabc/text/?with=r1']);
  });

  it('has no text link for a chapter with no text page, or with no class', () =>
    expect(buildAids({ ...base, follow: [chapter('sec:other:1', null, [cls(0, 5)]), chapter('sec:tanya/likkutei_amarim:3', THREE, [])] }).subjects).toEqual({}));

  it('links a maamar by each of its ids and keys, a biur with no id by its classes, and the list of the book', () => {
    const [one, biur] = ['/likkutei-torah/torah-or/text/noach/1/', '/likkutei-torah/torah-or/text/noach/2/'];
    const a = buildAids({ ...base, follow: [
      chapter('piece:x:1:a', one, [cls(0, 5)], { book: 'torah_or', title_he: 'א' }), chapter('', biur, [cls(1, 5)], { book: 'torah_or', title_he: 'ב', sids: [] }),
      chapter('', '/likkutei-torah/torah-or/text/noach/3/', [], { book: 'torah_or', title_he: 'ג', sids: [] }),
    ] });
    expect(a.subjects['piece:x:1:a']?.[0]).toMatchObject({ kind: 'text', href: one, line: ['The printed maamar. AI marks the place as the teacher reads. 1 class, Hebrew.', expect.stringContaining('המאמר כפי שנדפס')] });
    expect(a.pieces[pieceKey('piece:x:1:a')]).toEqual(a.subjects['piece:x:1:a']);
    expect(a.recordings['r1']?.[0]?.href).toBe(`${biur}?with=r1`);
    expect(a.books).toEqual([{ work: 'work:torah_or', href: '/likkutei-torah/torah-or/text/', texts: 2, unit: ['maamarim', 'מאמרים'] }]);
  });

  it('links a mitzvah whose text is in several chapters once, to them in the list of the book, and counts a class once', () => {
    const c = (n: number, classes: FollowChapter['classes']): FollowChapter =>
      chapter('sec:other:1', `/derech-mitzvosecha/text/x-y/${n}/`, classes, { sec: `derech_mitzvosecha:x_y/${n}`, book: 'derech_mitzvosecha', title_he: 'א' });
    const a = buildAids({ ...base, follow: [c(1, []), c(2, [cls(0, 5), cls(1, 5)]), c(3, [cls(1, 9)])] });
    expect(a.subjects['sec:other:1']).toHaveLength(1);
    expect(a.subjects['sec:other:1']?.[0]).toMatchObject({ href: '/derech-mitzvosecha/text/#x-y', line: ['The printed text. AI marks the place as the teacher reads. 2 classes, Hebrew and Yiddish.', expect.anything()] });
  });

  it('links a sefer to its guide, and each chapter and class to the chapter of the guide it is in', () => {
    const block = (id: string) => ({ blocks: [{ audio: [{ id }] }] });
    const whole = { ...guide, piece_sid: 'work:other', classes: [{ id: 'r0' }, { id: 'r1' }], chapters: [{ n: 1, sid: 'sec:other:1', sections: [block('r0'), block('r0')] }, { n: 2, sections: [block('r0'), block('r1')] }] } as unknown as Guide;
    const a = buildAids({ ...base, guides: [whole] });
    expect(a.subjects['work:other']?.map((x) => x.href)).toEqual(['/a-site/guides/a-guide/']);
    expect(a.subjects['sec:other:1']?.map((x) => x.href)).toEqual(['/a-site/guides/a-guide/1/']);
    expect(a.recordings['r0']?.map((x) => x.href)).toEqual(['/a-site/guides/a-guide/1/']);          // the first chapter it is in
    expect(a.recordings['r1']?.map((x) => x.href)).toEqual(['/a-site/guides/a-guide/2/']);
  });

  it('puts the guide before the comparison, on the maamar by sid and by key, and on their classes', () => {
    const a = buildAids({ ...base, guides: [guide], passages: passages(0, 1, 2, 3, 4, 5) });
    const l = a.subjects['piece:x:1:a'] ?? [];
    expect(l.map((x) => [x.kind, x.href])).toEqual([['guide', '/a-site/guides/a-guide/'], ['side', `/maamarim/m/${pieceKey('piece:x:1:a')}/passages/`]]);
    expect(a.pieces[pieceKey('piece:x:1:a')]).toEqual(l);
    expect(l[0]?.line[0]).toBe('The maamar chapter by chapter, from the classes of Reb A');
    expect(Object.fromEntries(Object.entries(a.recordings).map(([k, v]) => [k, v.map((x) => x.kind)]))).toEqual({ r0: ['guide', 'side'], r1: ['side'], r2: ['side'] });
  });

  it("counts only the maamar's own teachers: not the Rebbe, a copy, or a class on another maamar", () => {
    expect(buildAids({ ...base, passages: passages(0, 1, 2, 3, 4, 5) }).subjects['piece:x:1:a']?.[0]?.line[0]).toBe('What two teachers say on each passage');
    expect(buildAids({ ...base, passages: passages(1, 2, 3, 4, 5) }).subjects).toEqual({});
  });
});
