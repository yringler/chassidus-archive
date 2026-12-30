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
import { DIMS, embed, kept, sectionText, vectorId, type Kept } from './embed';

const NOTES = resolve(import.meta.dirname, '../../../dist/notes/v1');
const INDEX = 'shiurim-notes';
const BATCH = 64;
const AT_ONCE = 8;

export interface Section {
  text: string;
  kept: Kept;
}
/** Every section to be found, by its id in the index. The recordings are those the word search has. */
export function sections(notes: Iterable<RecordingNotes>): Map<string, Section> {
  const out = new Map<string, Section>();
  for (const n of notes)
    entriesOf(n).forEach((e, i) => {
      const text = sectionText(e);
      if (!text) return;
      const id = vectorId(n.id, i, e.s, text);
      if (Buffer.byteLength(id) > 64) throw new Error(`${id} is over the 64 bytes a vector's id can have`);
      out.set(id, { text, kept: kept(e) });
    });
  return out;
}

export function plan(want: ReadonlyMap<string, unknown>, have: ReadonlySet<string>): { add: string[]; drop: string[] } {
  return { add: [...want.keys()].filter((k) => !have.has(k)), drop: [...have].filter((k) => !want.has(k)) };
}

/** Why a plan should not be carried out unasked: notes that went missing must not empty the search. */
export function doubt(want: ReadonlyMap<string, unknown>, have: ReadonlySet<string>): string | null {
  if (!want.size) return 'there are no notes to index';
  return want.size < have.size / 2 ? `the notes have ${want.size} sections and the index ${have.size}` : null;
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

  const key = add.length ? need('OPENROUTER_API_KEY') : '';
  for (let at = 0; at < add.length; at += BATCH * AT_ONCE) {
    const part = add.slice(at, at + BATCH * AT_ONCE);
    const batches = Array.from({ length: Math.ceil(part.length / BATCH) }, (_, k) => part.slice(k * BATCH, (k + 1) * BATCH));
    const lines = (await Promise.all(batches.map(async (ids) => {
      const vs = await again(() => embed(ids.map((id) => want.get(id)!.text), key, AbortSignal.timeout(60_000)));
      return ids.map((id, k) => JSON.stringify({ id, values: vs[k]!.map((x) => Number(x.toFixed(6))), metadata: want.get(id)!.kept }));
    }))).flat();
    const form = new FormData();
    form.append('vectors', new File([lines.join('\n')], 'vectors.ndjson', { type: 'application/x-ndjson' }));
    await again(() => cf(`/${INDEX}/upsert`, { method: 'POST', body: form }));
    console.log(`added ${Math.min(at + part.length, add.length)} of ${add.length}`);
  }
  for (let at = 0; at < drop.length; at += 1000) await again(() => cf(`/${INDEX}/delete_by_ids`, post({ ids: drop.slice(at, at + 1000) })));
}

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
