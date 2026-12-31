/**
 * Brings the index up to the class notes in `dist/notes/v1`: adds the sections it does not have, then takes out those
 * that are no longer there. A vector's id holds a hash of its text (embed.ts), so nothing else has to be remembered, and
 * a run that was cut off is finished by the next one.
 *
 *   npm run sync --workspace @tlt/search [-- --dry-run | --make-index] [--force]
 *
 * Needs CLOUDFLARE_API_TOKEN (with Vectorize: Edit), CLOUDFLARE_ACCOUNT_ID and OPENROUTER_API_KEY.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { entriesOf, type NotesSearchIndex } from '@tlt/data/notes-search';
import type { RecordingNotes } from '@tlt/data/types';
import { DIMS, embed, FILTERS, kept, oldVectorId, sectionText, vectorId, type Kept } from './embed';

const NOTES = resolve(import.meta.dirname, '../../../dist/notes/v1');
const INDEX = 'shiurim-notes';
const BATCH = 64;
const AT_ONCE = 8;
/** Vectors Vectorize gives back in one call. */
const READ = 20;
/** Ids it takes out in one call. */
const DROP = 100;
/** Cloudflare allows an account 1,200 calls in five minutes. */
const ROUND_MS = 2500;

export interface Section {
  text: string;
  kept: Kept;
  /** The id of the same vector without its language. */
  was: string;
}
/** Every section to be found, by its id in the index. The recordings are those the word search has. */
export function sections(notes: Iterable<RecordingNotes>): Map<string, Section> {
  const out = new Map<string, Section>();
  for (const n of notes)
    entriesOf(n).forEach((e, i) => {
      const text = sectionText(e);
      if (!text) return;
      const id = vectorId(n.id, i, e.s, text, n.lang);
      if (Buffer.byteLength(id) > 64) throw new Error(`${id} is over the 64 bytes a vector's id can have`);
      out.set(id, { text, kept: kept(e, n), was: oldVectorId(n.id, i, e.s, text) });
    });
  return out;
}

export function plan(want: ReadonlyMap<string, unknown>, have: ReadonlySet<string>): { add: string[]; drop: string[] } {
  return { add: [...want.keys()].filter((k) => !have.has(k)), drop: [...have].filter((k) => !want.has(k)) };
}

/** Why a plan should not be carried out unasked: notes that went missing must not empty the search. */
export function doubt(want: ReadonlyMap<string, { was: string }>, have: ReadonlySet<string>): string | null {
  if (!want.size) return 'there are no notes to index';
  // A section that is there under its old id too, after a run that was cut off, is one section.
  const twice = [...want].filter(([id, x]) => have.has(id) && have.has(x.was)).length;
  const n = have.size - twice;
  return want.size < n / 2 ? `the notes have ${want.size} sections and the index ${n}` : null;
}

function* notesOf(dir: string): Generator<RecordingNotes> {
  const x = JSON.parse(readFileSync(join(dir, 'search/index.json'), 'utf8')) as NotesSearchIndex;
  for (const id of x.ids) yield JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')) as RecordingNotes;
}

const need = (k: string): string => process.env[k] || (() => { throw new Error(`${k} is not set`); })();

async function main(argv: string[]): Promise<void> {
  if (!existsSync(join(NOTES, 'search/index.json'))) throw new Error(`${NOTES} is not built`);
  const makeOnly = argv.includes('--make-index');
  const want = makeOnly ? new Map<string, Section>() : sections(notesOf(NOTES));
  if (argv.includes('--dry-run')) {
    console.log(`${want.size} sections, ${[...want.values()].reduce((a, x) => a + x.text.length, 0)} characters`);
    return;
  }
  const base = `https://api.cloudflare.com/client/v4/accounts/${need('CLOUDFLARE_ACCOUNT_ID')}/vectorize/v2/indexes`;
  const auth = { authorization: `Bearer ${need('CLOUDFLARE_API_TOKEN')}` };
  const cf = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const r = await fetch(`${base}${path}`, { ...init, headers: { ...auth, ...(init.headers as Record<string, string>) } });
    const body = (await r.json().catch(() => null)) as { success: boolean; result: T; errors?: unknown } | null;
    if (!r.ok || !body?.success) throw Object.assign(new Error(`Vectorize ${path}: ${r.status} ${JSON.stringify(body?.errors ?? null)}`), { status: r.status });
    return body.result;
  };
  const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  const about = await cf<{ config: { dimensions: number; metric: string } }>(`/${INDEX}`).catch((e: Error & { status?: number }) => {
    if (e.status !== 404 && e.status !== 410) throw e;
    console.log(`making the index ${INDEX}`);
    return cf<{ config: { dimensions: number; metric: string } }>('', post({ name: INDEX, description: 'Sections of the class notes (sites/apps/search)', config: { dimensions: DIMS, metric: 'cosine' } }));
  });
  if (about.config.dimensions !== DIMS || about.config.metric !== 'cosine') throw new Error(`the index ${INDEX} has ${about.config.dimensions} dimensions and ${about.config.metric}`);
  const known = new Set((await cf<{ metadataIndexes: { propertyName: string }[] }>(`/${INDEX}/metadata_index/list`)).metadataIndexes.map((x) => x.propertyName));
  for (const propertyName of FILTERS) if (!known.has(propertyName)) await cf(`/${INDEX}/metadata_index/create`, post({ propertyName, indexType: 'string' }));
  if (makeOnly) return;

  const have = new Set<string>();
  for (let cursor: string | null | undefined; ; ) {
    const page = await cf<{ vectors: { id: string }[]; isTruncated: boolean; nextCursor?: string | null }>(`/${INDEX}/list?count=1000${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    for (const v of page.vectors) have.add(v.id);
    if (!page.isTruncated || !page.nextCursor) break;
    cursor = page.nextCursor;
  }
  const { add, drop } = plan(want, have);
  console.log(`${want.size} sections, ${have.size} in the index: ${add.length} to add, ${drop.length} to take out`);
  const why = doubt(want, have);
  if (why && !argv.includes('--force')) throw new Error(`${why}: nothing was changed (--force to go on)`);

  const put = async (vectors: { id: string; values: number[] }[]): Promise<void> => {
    if (!vectors.length) return;
    const lines = vectors.map((v) => JSON.stringify({ id: v.id, values: v.values.map((x) => Number(x.toFixed(6))), metadata: want.get(v.id)!.kept }));
    const form = new FormData();
    form.append('vectors', new File([lines.join('\n')], 'vectors.ndjson', { type: 'application/x-ndjson' }));
    await again(() => cf(`/${INDEX}/upsert`, { method: 'POST', body: form }));
  };

  // The same text under another id is read back and put in again: embedding everything anew would use up the key's month.
  // Once no index has the old ids, this and `was` can go.
  const copied = new Set<string>();
  const copies = add.filter((id) => have.has(want.get(id)!.was));
  for (let at = 0; at < copies.length; at += READ * AT_ONCE) {
    const round = new Promise((r) => setTimeout(r, ROUND_MS));
    const got = (await Promise.all(chunks(copies.slice(at, at + READ * AT_ONCE), READ).map(async (ids) => {
      const old = new Map(ids.map((id) => [want.get(id)!.was, id]));
      const vs = await again(() => cf<{ id: string; values: number[] }[]>(`/${INDEX}/get_by_ids`, post({ ids: [...old.keys()] })));
      return vs.flatMap((v) => (v.values?.length === DIMS && old.has(v.id) ? [{ id: old.get(v.id)!, values: v.values }] : []));
    }))).flat();
    await put(got);
    for (const v of got) copied.add(v.id);
    console.log(`copied ${copied.size} of ${copies.length}`);
    await round;
  }

  const fresh = add.filter((id) => !copied.has(id));
  const key = fresh.length ? need('OPENROUTER_API_KEY') : '';
  for (let at = 0; at < fresh.length; at += BATCH * AT_ONCE) {
    const part = fresh.slice(at, at + BATCH * AT_ONCE);
    await put((await Promise.all(chunks(part, BATCH).map(async (ids) => {
      const vs = await again(() => embed(ids.map((id) => want.get(id)!.text), key, AbortSignal.timeout(60_000)));
      return ids.map((id, k) => ({ id, values: vs[k]! }));
    }))).flat());
    console.log(`added ${at + part.length} of ${fresh.length}`);
  }
  for (let at = 0; at < drop.length; at += DROP * AT_ONCE) {
    const round = new Promise((r) => setTimeout(r, ROUND_MS));
    await Promise.all(chunks(drop.slice(at, at + DROP * AT_ONCE), DROP).map((ids) => again(() => cf(`/${INDEX}/delete_by_ids`, post({ ids })))));
    await round;
  }
  if (drop.length) console.log(`took out ${drop.length}`);
}

const chunks = <T>(xs: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(xs.length / n) }, (_, k) => xs.slice(k * n, (k + 1) * n));

async function again<T>(f: () => Promise<T>, tries = 4): Promise<T> {
  for (let k = 1; ; k++) {
    try {
      return await f();
    } catch (e) {
      if (k === tries) throw e;
      await new Promise((r) => setTimeout(r, 2 ** k * 1000));
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv.slice(2));
