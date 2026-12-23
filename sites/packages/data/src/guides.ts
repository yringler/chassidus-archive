/**
 * Study guides: `../annotations/data/public/guides/<guide_id>/` (made for each build by `annotations/scripts/public.py`, which
 * decides what may be shown; not in git) as one `guides.json`. Only renames, and the archive's id for each `qid`; nothing is derived here.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { idOfQid } from './notes';
import type { Guide, GuideBlock, GuideChapter, GuideClip, GuideSection, RecordingId, TextPair } from './types';

interface ClipRow { qid: string; s: number; e: number; role: GuideClip['role'] }
interface BlockRow { block_id: string; kind: GuideBlock['kind']; audio: ClipRow[] }
interface SectionRow { section_id: string; opening_words_he: string | null; on_text: boolean; starts: { qid: string; s: number }; blocks: BlockRow[] }
type Links = { site: string; url: string }[];
interface ChapterRow {
  n: number; class_seconds: number; text_links: Links; questions: { section_id: string }[]; terms: { term_id: string }[]; sections: SectionRow[];
}
interface GuideRow {
  guide_id: string; site: string; slug: string; teacher_id: number; piece_sid: string;
  text_links: Links; classes: { qid: string; n: number; rough: boolean }[]; chapters: number[];
}

/** `<field>_en` and `<field>_he` of a row; null unless both are there. */
function pair(row: object, field: string): TextPair | null {
  const r = row as Record<string, unknown>;
  const [en, he] = [r[`${field}_en`], r[`${field}_he`]];
  return typeof en === 'string' && typeof he === 'string' ? [en, he] : null;
}

function need(row: object, field: string, where: string): TextPair {
  const p = pair(row, field);
  if (!p) throw new Error(`guides: ${where} has no ${field} in both languages`);
  return p;
}

const read = <T>(...path: string[]): T => JSON.parse(readFileSync(join(...path), 'utf8')) as T;

/** The guides in `dir`, by id. A guide with a class that is not in the build (`has`) is left out, with a warning. */
export function readGuides(dir: string, zichronosId: ReadonlyMap<number, string>, has: (id: RecordingId) => boolean, warnings: string[]): Guide[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort().flatMap((folder): Guide[] => {
    const g = read<GuideRow>(dir, folder, 'guide.json');
    const ids = new Map(g.classes.map((c) => [c.qid, idOfQid(c.qid, zichronosId)]));
    const lost = [...ids].filter(([, id]) => id === null || !has(id)).map(([q]) => q);
    if (lost.length) {
      warnings.push(`guides: ${folder} is left out: ${lost.join(', ')} not in this build`);
      return [];
    }
    const id = (qid: string): RecordingId => {
      const x = ids.get(qid);
      if (!x) throw new Error(`guides: ${folder}: ${qid} is not one of its classes`);
      return x;
    };
    const block = (b: BlockRow): GuideBlock => ({
      key: b.block_id, kind: b.kind, title: pair(b, 'title'), question: pair(b, 'question'), text: pair(b, 'text'), source: pair(b, 'source'),
      audio: b.audio.map((a) => ({ id: id(a.qid), s: a.s, e: a.e, role: a.role })),
    });
    const section = (s: SectionRow): GuideSection => ({
      key: s.section_id, on_text: s.on_text, title: need(s, 'title', s.section_id), summary: pair(s, 'summary'), in_maamar: pair(s, 'in_maamar'),
      opening: s.opening_words_he, starts: { id: id(s.starts.qid), s: s.starts.s }, blocks: s.blocks.map(block),
    });
    const chapter = (n: number): GuideChapter => {
      const c = read<ChapterRow>(dir, folder, `chapter-${String(n).padStart(2, '0')}.json`);
      const at = `${folder} chapter ${n}`;
      return {
        n: c.n, title: need(c, 'title', at), line: need(c, 'line', at), overview: need(c, 'overview', at), links: c.text_links, seconds: c.class_seconds,
        questions: c.questions.map((q) => ({ q: need(q, 'q', at), section: q.section_id })),
        terms: c.terms.map((t) => ({ key: t.term_id, term: need(t, 'term', at), gloss: need(t, 'gloss', at) })), sections: c.sections.map(section),
      };
    };
    return [{
      id: g.guide_id, site: g.site, slug: g.slug, speaker_id: g.teacher_id, piece_sid: g.piece_sid,
      title: need(g, 'title', folder), line: need(g, 'line', folder), overview: need(g, 'overview', folder), links: g.text_links,
      classes: g.classes.map((c) => ({ id: id(c.qid), n: c.n, title: need(c, 'title', c.qid), rough: c.rough })), chapters: g.chapters.map(chapter),
    }];
  });
}
