// baras checks: the shared teacher-archive check (sites/gurari/test/check.mjs) for --site baras.
// Run from sites/: `node minisites/sites/baras/test/check.mjs [--shots]`.
process.argv.push('--site', 'baras');
await import('../../gurari/test/check.mjs');
