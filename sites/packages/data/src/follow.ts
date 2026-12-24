/**
 * "Follow along with the text": ../texts/data/follow/ (where in the printed text each class is, second by second;
 * ../texts/docs/follow.md) and the text itself, as one file for each chapter.
 *
 * Two gates, both decided here and nowhere else:
 * - `config/follow.json` `langs`: only classes in a language that the owner has switched on. With none, no
 *   file is written and no site shows anything. FOLLOW_LANGS=he,yi overrides it for a local preview.
 * - The file a site plays must be the very file that was timed (`audio_url`): a copy may open differently, and every
 *   mark would be off.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FollowChapter, FollowRead, LangCode, RecordingDetail, Sid } from './types';

const FOLLOW = '../texts/data/follow';
const TEXTS = '../texts/data';

interface Files { file: string; rows: number }
interface ClassRow { qid: string; status: string; lang: LangCode; audio_url: string; audio_s: number }
interface VisitRow { qid: string; s: number; e: number; sec: string; p: number; sure: boolean; reads: FollowRead[] }
interface TextRow { work: string; section: string; p: number; text: string; breaks?: number[] }

const lines = <T>(file: string): T[] => readFileSync(file, 'utf8').split('\n').filter((l) => l).map((l) => JSON.parse(l) as T);
const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

/** The text with a line break in place of the space before each of `breaks`, so that every character keeps its place. */
const printed = (t: TextRow): string => (t.breaks ?? []).reduce((s, b) => `${s.slice(0, b - 1)}\n${s.slice(b)}`, t.text);

/** Path of a chapter's text with its classes' places (`FollowChapter`); the sid's own words, `:` and `/` as `.`. */
export function followPath(sid: Sid): string {
  return `follow/${sid.slice(4).replace(/[:/]/g, '.')}.json`;
}

/** The languages whose places may be shown. */
export function followLangs(sitesRoot: string, env: string | undefined = process.env['FOLLOW_LANGS']): LangCode[] {
  if (env !== undefined) return env.split(',').filter((x): x is LangCode => x === 'he' || x === 'yi' || x === 'en');
  const f = join(sitesRoot, 'config/follow.json');
  return existsSync(f) ? json<{ langs: LangCode[] }>(f).langs : [];
}

export function buildFollow(sitesRoot: string, details: readonly RecordingDetail[], langs: readonly LangCode[]): FollowChapter[] {
  const root = join(sitesRoot, FOLLOW);
  if (!langs.length || !existsSync(join(root, 'manifest.json'))) return [];
  const man = json<{ files: { classes: Files[]; visits: Files[] } }>(join(root, 'manifest.json'));
  const tm = json<{ texts: { tanya: { files: Files[]; source: string; copyright: string; license: string } } }>(join(sitesRoot, TEXTS, 'manifest.json')).texts.tanya;
  const byUrl = new Map<string, RecordingDetail>();
  for (const d of details) if (d.canonical && d.play && !byUrl.has(d.play.url)) byUrl.set(d.play.url, d);
  const of = new Map<string, RecordingDetail>();
  for (const f of man.files.classes) {
    for (const c of lines<ClassRow>(join(root, f.file))) {
      const d = c.status === 'timed' && langs.includes(c.lang) ? byUrl.get(c.audio_url) : undefined;
      if (d) of.set(c.qid, d);
    }
  }
  const visits = new Map<string, VisitRow[]>();
  for (const f of man.files.visits) {
    for (const v of lines<VisitRow>(join(root, f.file))) {
      if (!v.sure || !of.has(v.qid)) continue;
      const l = visits.get(v.qid);
      if (l) l.push(v);
      else visits.set(v.qid, [v]);
    }
  }
  const chapters = new Map<Sid, FollowChapter>();
  for (const f of tm.files) {
    for (const t of lines<TextRow>(join(sitesRoot, TEXTS, f.file))) {
      const sid = `sec:${t.work}:${t.section}`;
      let c = chapters.get(sid);
      if (!c) chapters.set(sid, (c = { sid, source: tm.source, copyright: tm.copyright, license: tm.license, paras: [], classes: [] }));
      c.paras.push({ p: t.p, text: printed(t) });
    }
  }
  for (const [qid, vs] of visits) {
    const d = of.get(qid) as RecordingDetail;
    for (const sid of new Set(vs.map((v): Sid => `sec:${v.sec}`))) {
      const here = vs.filter((v) => `sec:${v.sec}` === sid);
      const away: [number, Sid][] = [];
      vs.forEach((v, i) => {
        const s: Sid = `sec:${v.sec}`;
        if (s !== sid && (i === 0 || vs[i - 1]?.sec !== v.sec)) away.push([v.s, s]);
      });
      chapters.get(sid)?.classes.push({ o: d.o, visits: here.map((v) => ({ s: v.s, e: v.e, p: v.p, reads: v.reads })), away });
    }
  }
  for (const c of chapters.values()) c.classes.sort((a, b) => a.o - b.o);
  return [...chapters.values()];
}
