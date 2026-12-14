// @tlt/data-client: loader, Hebrew normalizer, slug rules, search, facet bitsets, playback
// resolution. No DOM or Node APIs: runs in a page, a Web Worker and Node.
export { normalize, queryWords } from './normalize';
export { slug, subjectSlug } from './slug';
export {
  dataUrl, loadJson, loadManifest, loadIndex, loadAudio, loadEntities, loadDetailChunk, loadDetail, loadSlice,
  openData, DataError, type DataSource, type DataClient, type Fetcher,
} from './load';
export {
  matchLevel, prepareEntities, searchEntities, prepareTitles, searchRecordings,
  type EntitySearch, type EntityHit, type RecordingSearchOptions, type RecordingHits,
} from './search';
export { Bitset } from './bitset';
export {
  buildFacets, select, counts, foldPieces, durationBucket, DURATION_BUCKETS,
  type FacetIndex, type PieceFold, type FacetGroup, type FacetValue, type Filter,
} from './facets';
export { listOnce } from './fold';
export { playback, nextSource, audioAt, type Playback } from './play';
