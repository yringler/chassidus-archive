/**
 * Class notes: what the public build of `../annotations/` made from a recording's transcript (its card, timed
 * outline and moments), one JSON file a recording in `dist/notes/v1/<id>.json` with the number of parts of each in
 * `index.json`. They are kept out of `dist/data/v1/`, which the archive and explore each copy whole: the archive
 * prints the notes into its pages, and explore's Worker serves the files to itself and to the mini-sites
 * (docs/transcript-features.md).
 *
 * The tables hold only what `annotations/scripts/public.py` lets through; nothing is filtered or derived here.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readDataset } from './io';
import type { LangCode, MomentKind, NoteMoment, NoteSection, NotesIndex, RecordingId, RecordingNotes, SectionKind, TextPair, UiLang } from './types';

type Texts<F extends string> = { [K in `${F}_${UiLang}`]?: string | null };
interface CardRow extends Texts<'title' | 'line'> {
  qid: string; lang: LangCode; langs: UiLang[]; made: string; map: boolean; sessions: number[]; sections: number; moments: number;
}
type SummaryRow = Texts<'summary'> & { qid: string };
type QuestionRow = Texts<'q'> & { qid: string; s: number };
type OutlineRow = Texts<'title' | 'gist'> & { qid: string; s: number; e: number; kind: SectionKind };
type MomentRow = Texts<'title' | 'gist' | 'teaches' | 'answer'> & {
  qid: string; s: number; e: number; kind: MomentKind; extent: NoteMoment['extent']; basis: NoteMoment['basis']; stands_alone: boolean; hedged: boolean;
};

/** Every row of a table: one dataset (a folder with a manifest) for each source and range of ids. */
function table<T>(dir: string, name: string): T[] {
  const d = join(dir, name);
  if (!existsSync(d)) return [];
  return readdirSync(d).sort().flatMap((part) => readDataset<T>(d, part).rows);
}

const PREFIX: Record<string, string> = { yt: 'y', cn: 'c', gu: 'g', ba: 'b', mg: 'm', yk: 'k' };

/** The site's id of a recording from the `qid` of `../transcripts/data/README.md#keys`; null when it has none. */
export function idOfQid(qid: string, zichronosId: ReadonlyMap<number, string>): RecordingId | null {
  const [src = '', n = ''] = qid.split(':');
  if (src === 'rid') return n;
  if (src === 'zi') return zichronosId.has(Number(n)) ? `z-${zichronosId.get(Number(n))}` : null;
  return PREFIX[src] ? `${PREFIX[src]}-${Number(n).toString(36)}` : null;
}

function pair<F extends string>(row: Texts<F>, field: F): TextPair | null {
  const r = row as Record<string, string | null | undefined>;
  const en = r[`${field}_en`] ?? null;
  const he = r[`${field}_he`] ?? null;
  return en === null && he === null ? null : [en, he];
}

function groups<T extends { qid: string }>(rows: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const l = out.get(r.qid);
    if (l) l.push(r);
    else out.set(r.qid, [r]);
  }
  return out;
}

/** The notes of every recording in the public tables in `dir`, by site id. Empty when the folder holds none. */
export function readNotes(dir: string, zichronosId: ReadonlyMap<number, string>, warnings: string[]): Map<RecordingId, RecordingNotes> {
  const summaries = groups(table<SummaryRow>(dir, 'summaries'));
  const questions = groups(table<QuestionRow>(dir, 'questions'));
  const outline = groups(table<OutlineRow>(dir, 'outline'));
  const moments = groups(table<MomentRow>(dir, 'moments'));
  const out = new Map<RecordingId, RecordingNotes>();
  for (const c of table<CardRow>(dir, 'cards')) {
    const id = idOfQid(c.qid, zichronosId);
    if (id === null) {
      warnings.push(`annotations: ${c.qid} is no recording of the archive`);
      continue;
    }
    const summary = summaries.get(c.qid)?.[0];
    out.set(id, {
      id, lang: c.lang, langs: c.langs, map: c.map, made: c.made, sessions: c.sessions,
      title: pair(c, 'title'), line: pair(c, 'line'), summary: summary ? pair(summary, 'summary') : null,
      questions: (questions.get(c.qid) ?? []).flatMap((q) => { const t = pair(q, 'q'); return t ? [{ s: q.s, q: t }] : []; }),
      outline: (outline.get(c.qid) ?? []).map((o): NoteSection => ({ s: o.s, e: o.e, kind: o.kind, title: pair(o, 'title') ?? [null, null], gist: pair(o, 'gist') })),
      moments: (moments.get(c.qid) ?? []).map((m): NoteMoment => ({
        s: m.s, e: m.e, kind: m.kind, title: pair(m, 'title') ?? [null, null], gist: pair(m, 'gist'), teaches: pair(m, 'teaches'), answer: pair(m, 'answer'),
        extent: m.extent, basis: m.basis, alone: m.stands_alone, hedged: m.hedged,
      })).sort((a, b) => a.s - b.s),
    });
  }
  return out;
}

export function writeNotes(out: string, build: string, notes: ReadonlyMap<RecordingId, RecordingNotes>): void {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [id, n] of notes) writeFileSync(join(out, `${id}.json`), JSON.stringify(n));
  const index: NotesIndex = { build, parts: Object.fromEntries([...notes].map(([id, n]) => [id, n.outline.length])) };
  writeFileSync(join(out, 'index.json'), JSON.stringify(index));
}

