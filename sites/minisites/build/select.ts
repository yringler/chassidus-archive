/**
 * The `select` DSL of site.json (concept-minisites.md "Filter notation"), evaluated
 * over detail rows.
 *
 *   {"all": [e, …]}  {"any": [e, …]}  {"not": e}
 *   {"has": [column, sid | sid*]}     list column contains the sid (trailing `*` = prefix)
 *   {"eq": [column, value]}           scalar column equals (null allowed)
 *   {"in": [column, [values]]}        scalar column is one of
 *   {"like": [column, "piece:none:*"]} scalar column matches a glob (`*` = any run of characters,
 *                                     anywhere; no `*` = equals); null and non-string values never match
 *   {"occasion": sid | [sids] | "*"}  a `cal` sid whose cal_role is occasion or both
 *   {"delivered": sid | [sids] | "*"} the same for delivered
 *   {"speaker": id | [ids] | null}    speaker_id (null = no speaker)
 *   {"src": src | [srcs]}
 *   {"lang_en": true}                 l = "en" (the row's language code)
 *   {"cycle": "regular" | "leap"}     daily-Tanya cycle derived from hm_paths (build/derive.ts)
 *   {"class_kind": kind | [kinds] | null}  `class_kind.kind` (unified `recording_facts.class_kind`):
 *                                     `summary`, `supplement`, `course_part`; null = a row with none
 *   {"lt": [column, number]}          numeric scalar column is below the number (`duration_s` < 600);
 *                                     null never matches
 *   {"taught_year": year | [years] | null}  `class_date.taught_year` (the Hebrew year the class was
 *                                     given, as its source states it); null = a row with none
 *   {"pass": key | [keys] | "*" | null}  `pass.key` (the pass through a work the class is in, compared whole,
 *                                     never split): `"*"` = a row with any pass, null = a row with none
 *
 * The top-level object may also carry `sources` (default DEFAULT_SOURCES: hm, otzer, chasidut,
 * ytchassidus, yoelchazara and the six copied Drives), `extra_sources` (added to it) and `include_copies`
 * (default false: canonical rows only, and no `drive_stub`).
 * The first four defaults are the general multi-teacher sources (Heichal Menachem, Otzer HaChassidus,
 * video.chasidut.net, the @chassidus YouTube channel; chasidut joined on 2026-12-18, owner decision:
 * docs/minisites/chasidut-default.md; ytchassidus on 2026-12-21: docs/minisites/ytchassidus-default.md);
 * yoelchazara, R' Yoel Kahn's chazaras, joined on 2026-12-23, because a chazara longer than Heichal Menachem's copy is the
 * main one, and a site without the source would lose the recording: docs/minisites/yoelchazara-default.md. The copied Drives (mayonei … kaplan)
 * joined on 2026-12-25 for the same reason: docs/minisites/drives-default.md.
 * A site that wants the teacher archives says `"extra_sources": ["gurari", "baras"]`; a site that
 * must not take one of the defaults names its sources outright (`"sources": ["hm", "otzer"]`).
 */
import type { ClassKind, RecordingDetail, Src } from '@tlt/data/types';

export type Expr =
  | { all: Expr[] }
  | { any: Expr[] }
  | { not: Expr }
  | { has: [string, string] }
  | { eq: [string, string | number | boolean | null] }
  | { in: [string, (string | number | null)[]] }
  | { like: [string, string] }
  | { occasion: string | string[] }
  | { delivered: string | string[] }
  | { speaker: number | null | (number | null)[] }
  | { src: Src | Src[] }
  | { lang_en: boolean }
  | { cycle: 'regular' | 'leap' }
  | { class_kind: ClassKind | null | (ClassKind | null)[] }
  | { lt: [string, number] }
  | { taught_year: number | null | (number | null)[] }
  | { pass: string | null | (string | null)[] };

export interface Selection {
  sources?: Src[];
  extra_sources?: Src[];
  include_copies?: boolean;
}

export type TopSelect = Selection & Partial<Record<string, unknown>>;

const LIST_COLUMNS = new Set(['rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics', 'persons', 'flags']);
const SCALAR_COLUMNS = new Set([
  'id', 'src', 'title', 'speaker_id', 'lang', 'spoken_lang', 'l', 'duration_s', 'part_no', 'piece_sid', 'piece_method',
  'series_id', 'canonical', 'xmatch_tier', 'dead', 'transcript', 'download',
]);
const OPS = new Set(['all', 'any', 'not', 'has', 'eq', 'in', 'like', 'occasion', 'delivered', 'speaker', 'src', 'lang_en', 'cycle', 'class_kind', 'lt', 'taught_year', 'pass']);
const NUMERIC_COLUMNS = new Set(['duration_s', 'part_no', 'speaker_id']);
const CLASS_KINDS = new Set<ClassKind | null>(['summary', 'supplement', 'course_part', null]);
const TOP_KEYS = new Set(['sources', 'extra_sources', 'include_copies']);
/** The sources every site selects from unless its `select` names `sources` (the owner's decision). */
export const DEFAULT_SOURCES: readonly Src[] = ['hm', 'otzer', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud'];
const SRCS = new Set<Src>(['hm', 'otzer', 'gurari', 'baras', 'zichronos', 'mgourarie', 'chasidut', 'ytchassidus', 'yoelchazara', 'mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin', 'emunas', 'shaarhayichud']);

export type Pred = (r: RecordingDetail) => boolean;
export interface EvalEnv {
  /** Daily-Tanya cycle per recording id (derive.ts); rows not in it have no cycle. */
  cycle?: Map<string, 'regular' | 'leap'>;
}

function sidMatch(pattern: string): (s: string) => boolean {
  if (pattern.endsWith('*')) {
    const p = pattern.slice(0, -1);
    return (s) => s.startsWith(p);
  }
  return (s) => s === pattern;
}

/** A glob over a whole string: `*` matches any run of characters (`piece:none:*`, `*:none:*`). */
export function globMatch(pattern: string): (s: string) => boolean {
  if (!pattern.includes('*')) return (s) => s === pattern;
  const re = new RegExp(`^${pattern.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 's');
  return (s) => re.test(s);
}

function many<T>(v: T | T[]): T[] {
  return Array.isArray(v) ? v : [v];
}

/** Throws with a path on a malformed expression. */
export function validateExpr(e: unknown, path = 'select'): void {
  if (typeof e !== 'object' || e === null || Array.isArray(e)) throw new Error(`${path}: expected an object`);
  const keys = Object.keys(e).filter((k) => !TOP_KEYS.has(k));
  if (keys.length !== 1) throw new Error(`${path}: expected exactly one operator, got ${keys.join(', ') || 'none'}`);
  const op = keys[0] as string;
  if (!OPS.has(op)) throw new Error(`${path}: unknown operator "${op}"`);
  const v = (e as Record<string, unknown>)[op];
  switch (op) {
    case 'all':
    case 'any':
      if (!Array.isArray(v)) throw new Error(`${path}.${op}: expected a list`);
      v.forEach((x, i) => validateExpr(x, `${path}.${op}[${i}]`));
      return;
    case 'not':
      validateExpr(v, `${path}.not`);
      return;
    case 'has':
      if (!Array.isArray(v) || v.length !== 2 || !LIST_COLUMNS.has(String(v[0])) || typeof v[1] !== 'string')
        throw new Error(`${path}.has: expected [list column, sid]; list columns: ${[...LIST_COLUMNS].join(', ')}`);
      return;
    case 'eq':
    case 'in':
      if (!Array.isArray(v) || v.length !== 2 || !SCALAR_COLUMNS.has(String(v[0])))
        throw new Error(`${path}.${op}: expected [scalar column, value]; columns: ${[...SCALAR_COLUMNS].join(', ')}`);
      if (op === 'in' && !Array.isArray(v[1])) throw new Error(`${path}.in: second item must be a list`);
      return;
    case 'like':
      if (!Array.isArray(v) || v.length !== 2 || !SCALAR_COLUMNS.has(String(v[0])) || typeof v[1] !== 'string')
        throw new Error(`${path}.like: expected [scalar column, "glob*"]; columns: ${[...SCALAR_COLUMNS].join(', ')}`);
      return;
    case 'occasion':
    case 'delivered':
      if (!(typeof v === 'string' || (Array.isArray(v) && v.every((x) => typeof x === 'string'))))
        throw new Error(`${path}.${op}: expected a cal sid, a list of them, or "*"`);
      return;
    case 'speaker':
      if (!many(v).every((x) => x === null || Number.isInteger(x))) throw new Error(`${path}.speaker: expected id(s) or null`);
      return;
    case 'src':
      if (!many(v).every((x) => SRCS.has(x as Src))) throw new Error(`${path}.src: expected hm, otzer, gurari, baras, zichronos, mgourarie, chasidut, ytchassidus, yoelchazara, mayonei, heichalmonsey, alperowitz, klyne, greenwald, kaplan or dalfin`);
      return;
    case 'lang_en':
      if (typeof v !== 'boolean') throw new Error(`${path}.lang_en: expected true or false`);
      return;
    case 'cycle':
      if (v !== 'regular' && v !== 'leap') throw new Error(`${path}.cycle: expected "regular" or "leap"`);
      return;
    case 'class_kind':
      if (!many(v).length || !many(v).every((x) => CLASS_KINDS.has(x as ClassKind | null))) throw new Error(`${path}.class_kind: expected summary, supplement, course_part or null, or a list of them`);
      return;
    case 'lt':
      if (!Array.isArray(v) || v.length !== 2 || !NUMERIC_COLUMNS.has(String(v[0])) || typeof v[1] !== 'number')
        throw new Error(`${path}.lt: expected [numeric column, number]; columns: ${[...NUMERIC_COLUMNS].join(', ')}`);
      return;
    case 'taught_year':
      if (!many(v).length || !many(v).every((x) => x === null || Number.isInteger(x))) throw new Error(`${path}.taught_year: expected a year, a list of years, or null`);
      return;
    case 'pass':
      if (!many(v).length || !many(v).every((x) => x === null || (typeof x === 'string' && x !== '')))
        throw new Error(`${path}.pass: expected a pass key, a list of them, "*" or null`);
      return;
  }
}

export function compile(e: Expr, env: EvalEnv = {}): Pred {
  const [op, v] = Object.entries(e).find(([k]) => OPS.has(k)) as [string, unknown];
  switch (op) {
    case 'all': {
      const ps = (v as Expr[]).map((x) => compile(x, env));
      return (r) => ps.every((p) => p(r));
    }
    case 'any': {
      const ps = (v as Expr[]).map((x) => compile(x, env));
      return (r) => ps.some((p) => p(r));
    }
    case 'not': {
      const p = compile(v as Expr, env);
      return (r) => !p(r);
    }
    case 'has': {
      const [col, sid] = v as [string, string];
      const m = sidMatch(sid);
      return (r) => ((r as unknown as Record<string, string[]>)[col] ?? []).some(m);
    }
    case 'eq': {
      const [col, val] = v as [string, unknown];
      return (r) => (r as unknown as Record<string, unknown>)[col] === val;
    }
    case 'in': {
      const [col, vals] = v as [string, unknown[]];
      const set = new Set(vals);
      return (r) => set.has((r as unknown as Record<string, unknown>)[col]);
    }
    case 'like': {
      const [col, pat] = v as [string, string];
      const m = globMatch(pat);
      return (r) => {
        const x = (r as unknown as Record<string, unknown>)[col];
        return typeof x === 'string' && m(x);
      };
    }
    case 'occasion':
    case 'delivered': {
      const ms = many(v as string | string[]).map((s) => (s === '*' ? () => true : sidMatch(s)));
      return (r) =>
        r.cal.some((sid) => {
          const role = r.cal_role[sid];
          return (role === op || role === 'both') && ms.some((m) => m(sid));
        });
    }
    case 'speaker': {
      const set = new Set(many(v as number | null));
      return (r) => set.has(r.speaker_id);
    }
    case 'src': {
      const set = new Set(many(v as Src));
      return (r) => set.has(r.src);
    }
    case 'lang_en':
      // The row's language code (`l`: the spoken language when set, else the source's, mapped in packages/data).
      return v ? (r) => r.l === 'en' : (r) => r.l !== 'en';
    case 'cycle':
      return (r) => env.cycle?.get(r.id) === v;
    case 'class_kind': {
      const set = new Set(many(v as ClassKind | null));
      return (r) => set.has(r.class_kind?.kind ?? null);
    }
    case 'lt': {
      const [col, n] = v as [string, number];
      return (r) => {
        const x = (r as unknown as Record<string, unknown>)[col];
        return typeof x === 'number' && x < n;
      };
    }
    case 'taught_year': {
      const set = new Set(many(v as number | null));
      return (r) => set.has(r.class_date?.taught_year ?? null);
    }
    case 'pass': {
      const vals = many(v as string | null);
      const any = vals.includes('*');
      const set = new Set(vals.filter((x) => x !== '*'));
      return (r) => {
        const k = r.pass?.key ?? null;
        return (any && k !== null) || set.has(k);
      };
    }
  }
  throw new Error(`unknown operator ${op}`);
}

/** The expression part of a top-level select (without sources / extra_sources / include_copies). */
export function exprOf(top: TopSelect): Expr | null {
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(top)) if (!TOP_KEYS.has(k)) rest[k] = v;
  return Object.keys(rest).length ? (rest as Expr) : null;
}

/** Resolves a site's `select` into its rows (ordinal order). */
export function select(rows: RecordingDetail[], top: TopSelect, env: EvalEnv = {}): RecordingDetail[] {
  const sources = new Set<Src>([...(top.sources ?? DEFAULT_SOURCES), ...(top.extra_sources ?? [])]);
  const e = exprOf(top);
  const p = e ? compile(e, env) : () => true;
  const copies = top.include_copies === true;
  // a copied Drive's file under two minutes (a cut recording) is never a class of a site
  return rows.filter((r) => sources.has(r.src) && (copies || (r.canonical && !r.flags?.includes('drive_stub'))) && p(r));
}
