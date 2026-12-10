// Public entry of @tlt/data: the contract, and the text rules shared with the browser
// (normalize, queryWords, slug, subjectSlug; no Node APIs). The pipeline itself is run
// through src/cli.ts and is not exported here, so browser bundles never pull in node:fs.
export * from './types';
export { normalize, queryWords } from './normalize';
export { slug, subjectSlug } from './slug';
