# niggunim

A music player over the archive's niggunim (`docs/minisites/niggunim.md`). Build: `npm run build:mini -- --site niggunim`.

Site-local modules in `modules/`: `home` (shuffle mix, kinds, collections as walls of generated sleeves), `album` (one album in leading-number order), `tracks` (kinds, the Rebbe's farbrengens, every niggun). `lib.ts` holds the album table, the sleeves and the duplicate check. The home route's params (`collections`, `exclude_albums`, `editions`, `kinds`) configure the whole site.

The published albums (Zalman Goldstein, Nichoach, Heichal Negina) are featured first (owner decision 4).

## Draft, for owner review

- Collection names and notes, and the sixteen kinds with the HM categories each one gathers (`site.json`, home route).
- `content/about.en.md` and `content/about.he.md`.

Acceptance notes: `test/acceptance.md`.
