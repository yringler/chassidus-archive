/**
 * search.worker.js: loads the search data once (entities first, then the recording index and
 * the speakers) through @tlt/data-client's loader, pinned to the manifest's build, and
 * answers queries. Each query gets an entities answer as soon as `search/entities.json` is
 * in, then a full answer when the index is. Messages: `{base}` once, then `Query`s.
 */
import type { RecordingIndex, SearchEntity, Speaker } from '@tlt/data/types';
import { loadEntities, loadIndex, loadJson, loadManifest, type DataSource } from '@tlt/data-client';
import { addIndex, entities, prepare, recordings, type Answer, type Loaded, type Query } from './search.core';

interface Scope {
  postMessage(m: Answer | { error: string; id: number }): void;
  onmessage: ((e: MessageEvent<Query | { base: string }>) => void) | null;
}
const scope = self as unknown as Scope;

let src: Promise<DataSource>;
let ents: Promise<Loaded>;
let full: Promise<Loaded> | undefined;
/** The newest query; older ones that are still waiting are dropped. */
let latest = 0;

scope.onmessage = async ({ data: m }) => {
  if ('base' in m) {
    // The manifest first: every other file is asked for with its build (`?b=`).
    const base = m.base;
    src = loadManifest({ base }).then((x) => ({ base, build: x.build }));
    ents = src.then(loadEntities).then((e: SearchEntity[]) => prepare(e));
    return;
  }
  latest = m.id;
  try {
    const x = await ents;
    if (m.id !== latest) return;
    const first = entities(x, m);
    scope.postMessage(first);
    if (m.ent) return;
    const s = await src;
    full ??= Promise.all([loadIndex(s), loadJson<Speaker[]>(s, 'speakers.json')]).then(
      ([ix, sp]: [RecordingIndex, Speaker[]]) => (addIndex(x, ix, sp), x),
    );
    await full;
    if (m.id === latest) scope.postMessage(recordings(x, m, first));
  } catch (e) {
    full = undefined;
    scope.postMessage({ error: String(e), id: m.id });
  }
};
