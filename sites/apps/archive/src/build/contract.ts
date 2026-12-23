/**
 * The page-module contract of the archive generator (package A1; docs/build-plan.md).
 *
 * A page module is a file in `apps/archive/src/pages/` that default-exports a
 * `PageModule`. The driver (`build/build.ts`) lists that folder, imports every `*.ts`
 * file, calls `routes(model)` once, then `render(route, model, ctx)` once per route, and
 * writes the returned HTML to the route's file. Adding a page type never edits a shared
 * file. The documentation with examples is apps/archive/README.md.
 *
 * Everything here is types only; the implementations are `build/model.ts` (Model) and
 * `build/ctx.ts` (Ctx).
 */
import type {
  AudioPolicy,
  Bilingual,
  CalendarCounts,
  Cluster,
  Guide,
  HmCategory,
  Luach,
  Manifest,
  Ordinal,
  OtzerTerm,
  Piece,
  RecordingDetail,
  RecordingNotes,
  RecordingId,
  RecordingIndex,
  Series,
  SeriesId,
  Sid,
  SiteConfig,
  Speaker,
  SpeakerId,
  Subject,
  SubjectIndex,
  TanyaYomi,
  TanyaYomiPortion,
  Unit,
  RetiredSeries,
  RetiredSpeaker,
  ZichronosSubject,
  UnitId,
  ClusterId,
  CalRole,
  Facet,
} from '@tlt/data/types';

// ---------------------------------------------------------------------------
// Routes and page modules
// ---------------------------------------------------------------------------

/**
 * One page to write. `path` is the URL path: ASCII, lower case, starts with `/`, no
 * trailing slash, no query (`/`, `/r/5411`, `/speakers/8-reb-yoel-kahn/page/2`). The driver
 * writes `/` to `index.html` and every other path `p` to `p + '.html'`; Workers assets
 * (`html_handling: "drop-trailing-slash"`) serve it at `p`. Paths must be unique across all
 * modules; the driver fails the build on a duplicate or a path that does not match
 * `ROUTE_PATH`.
 */
export interface Route<D = unknown> {
  path: string;
  /** Whatever the module needs in `render`; the driver never looks inside. */
  data: D;
  /** Leave out of `sitemap.xml` (the 404 page, paged lists' later pages if you wish). Default: included. */
  sitemap?: boolean;
}

/** The regular expression every `Route.path` must match. */
export const ROUTE_PATH = /^\/(?:[a-z0-9_-]+(?:\/[a-z0-9_-]+)*)?$/;

/**
 * What a file in `src/pages/` default-exports. `render` must be a pure function of its
 * arguments (stack.md: the Free-plan fallback F1 calls the same functions at request time),
 * and must return a whole document, normally `ctx.layout({...})`.
 */
export interface PageModule<D = unknown> {
  routes(model: Model): Iterable<Route<D>>;
  render(route: Route<D>, model: Model, ctx: Ctx): string;
}

/** Helper for type inference: `export default definePage<MyData>({ routes, render })`. */
/**
 * Whether an otzer term gets a `/sources/otzer/<id>` page. Speaker and language terms do not:
 * the archive's own speaker pages cover the first, and a language term would list every class.
 */
export const otzerTermHasPage = (t: { taxonomy: string }): boolean => t.taxonomy === 'oz_litwork' || t.taxonomy === 'oz_topic';

export function definePage<D>(m: PageModule<D>): PageModule<D> {
  return m;
}

// ---------------------------------------------------------------------------
// The model: dist/data/v1 loaded once, plus lookups
// ---------------------------------------------------------------------------

/**
 * Every file of `dist/data/v1/` that pages use, loaded in memory, with lookup functions.
 * Read-only: a page module must not mutate anything here. All lists are in the file's own
 * order (`rows[o]` is ordinal `o`).
 */
export interface Model {
  manifest: Manifest;
  /** config/site.json (hosts, names, the interface-language policy). */
  site: SiteConfig;
  /** config/audio-policy.json. */
  policy: AudioPolicy;
  index: RecordingIndex;
  /** Every detail row, by ordinal. */
  rows: readonly RecordingDetail[];
  speakers: readonly Speaker[];
  /** By `i`: `subjects[i].i === i`. */
  subjects: readonly Subject[];
  series: readonly Series[];
  pieces: readonly Piece[];
  clusters: readonly Cluster[];
  units: readonly Unit[];
  hmCategories: readonly HmCategory[];
  otzerTerms: readonly OtzerTerm[];
  luach: Luach;
  calendarCounts: CalendarCounts;
  /** `calendar/tanya-yomi.json`; null when the build lacks it (the fixture, builds before pipeline d1-10). */
  tanyaYomi: TanyaYomi | null;
  /** `sources/zichronos-subjects.json` (Rabbi Seligson's subject index, pipeline d1-11); `[]` when the build lacks it (the fixture). */
  zichronosSubjects: readonly ZichronosSubject[];
  /** Series ids no build makes any more, each with the series its recordings are in now (`series-retired.json`; row 26): served as redirects. */
  seriesRetired: readonly RetiredSeries[];
  /** Speaker page addresses a decision retired, each with the page to go to (`speakers-retired.json`, 2026-12-22): served as redirects. */
  speakersRetired: readonly RetiredSpeaker[];

  /** A recording by id or ordinal. */
  recording(id: RecordingId | Ordinal): RecordingDetail | undefined;
  /** The study guides made from this recording (`guides.json`); their home is a mini-site. */
  guides(id: RecordingId): readonly Guide[];
  /** The class notes of a recording (`dist/notes/v1/<id>.json`, read when asked for); undefined when it has none. */
  notes(id: RecordingId): RecordingNotes | undefined;
  speaker(id: SpeakerId | null | undefined): Speaker | undefined;
  /** A subject by sid or index. */
  subject(s: Sid | SubjectIndex | null | undefined): Subject | undefined;
  seriesById(id: SeriesId | null | undefined): Series | undefined;
  unit(uid: UnitId | null | undefined): Unit | undefined;
  piece(sid: Sid | null | undefined): Piece | undefined;
  cluster(id: ClusterId | null | undefined): Cluster | undefined;
  hmCategory(id: number | null | undefined): HmCategory | undefined;
  otzerTerm(id: number | null | undefined): OtzerTerm | undefined;

  /** Child subjects of a subject (by `parent`), sorted by `ord` then sid; `null` gives the roots. */
  children(parent: SubjectIndex | null): readonly SubjectIndex[];
  /** The subject's parent chain, root first, the subject itself last. */
  ancestors(i: SubjectIndex): readonly Subject[];
  /** Every ordinal whose index `f` column contains the subject (copies included), ascending. */
  bySubject(i: SubjectIndex): readonly Ordinal[];
  /** Every ordinal of a speaker (`null`: rows with no speaker), ascending. */
  bySpeaker(id: SpeakerId | null): readonly Ordinal[];
  /** Every ordinal of a series in series order (`Series.r`). */
  bySeries(id: SeriesId): readonly Ordinal[];
  /** Child HM categories (`null`: roots), in file order. */
  hmChildren(parent: number | null): readonly number[];
  /** Child otzer terms (`null`: roots), in file order. */
  otzerChildren(parent: number | null): readonly number[];
  /** The facet subjects present in `subjects` with at least one recording, per facet. */
  facetSubjects(facet: Facet): readonly SubjectIndex[];
  /** The Tanya Yomi portions that cover a chapter (`TanyaYomi.by_sid`), in `tyid` order; empty without the file. */
  tanyaPortions(sid: Sid): readonly TanyaYomiPortion[];
  /** A Tanya Yomi portion by `tyid`. */
  tanyaPortion(tyid: number): TanyaYomiPortion | undefined;
  /**
   * The collection's pages dedicated to a speaker (a teacher's own site, a rambam or tanya teacher page, a
   * hemshechim course), from the collection's registry `dist/mini/sites.json` (`RegistryEntry.speaker_pages`),
   * in registry order (site slug, then path); empty when the build had no registry.
   */
  miniPages(id: SpeakerId): readonly MiniSpeakerPage[];
}

/** One collection page dedicated to a speaker (`Model.miniPages`). */
export interface MiniSpeakerPage {
  /** The mini-site's slug and name. */
  slug: string;
  site: Bilingual;
  /** Collection path: `/rambam/teachers/99/`. */
  path: string;
  /** The page's title (the site's name for a teacher's own site). */
  title: Bilingual;
}

// ---------------------------------------------------------------------------
// ctx: the rendering helpers every page gets
// ---------------------------------------------------------------------------

/** One breadcrumb. `label` is HTML (build it with ctx helpers); `href` absent = current page. */
export interface Crumb {
  label: string;
  href?: string;
  /** Plain-text name for the BreadcrumbList JSON-LD; default: `label` with tags stripped. */
  name?: string;
}

/** What `ctx.layout` needs. Every string that is not marked HTML is escaped by the layout. */
export interface PageSpec {
  /** Plain text for `<title>` (the site name is appended). Untrusted text is fine. */
  title: string;
  /** The route path (for the canonical URL and the language links). */
  path: string;
  /** HTML of `<main>`, including its `<h1>`. */
  main: string;
  /** Breadcrumbs after Home (Home is added unless `path` is `/`). Empty or absent: none shown. */
  crumbs?: Crumb[];
  /** Canonical path when it is not `path` (a non-canonical recording). */
  canonical?: string;
  /** Plain-text meta description. */
  description?: string;
  /** Extra JSON-LD objects (BreadcrumbList is added by the layout from `crumbs`). */
  jsonLd?: object[];
  /** Asset names of module scripts to load (`'player.js'`, or a client script A3 builds: `'filter.js'`). Unknown names fail the build. */
  scripts?: string[];
  /** Path on the explore site for the footer's "Explore this" link; default `/`. */
  explore?: string;
  /** `<meta name="robots" content="noindex">`. */
  noindex?: boolean;
  /** Extra class on `<body>`, e.g. `page-recording`. */
  bodyClass?: string;
}

/** Anything `ctx.link` / `ctx.href` / `ctx.label` accept. Discriminated structurally. */
export type Entity = RecordingDetail | Speaker | Subject | Series | Unit | Piece | HmCategory | OtzerTerm;

export interface RecordingRowOptions {
  /** Show the speaker (default true; false on a speaker's own page). */
  speaker?: boolean;
  /** Mark this row as the current one (`aria-current`). */
  current?: boolean;
  /** A label before the title (a part number `3`, or `"Part 3"` built with ctx.ui). HTML. */
  lead?: string;
  /** Show "N copies" when the row has tier-A copies (default true). */
  copies?: boolean;
}

export interface ChipOptions {
  /** `cal_role` per cal sid, to say "for 19 Kislev" / "said on 19 Kislev". */
  roles?: Readonly<Record<Sid, CalRole>>;
  /** Group chips under facet headings in a `<dl>` (default: one flat `<ul>`). */
  grouped?: boolean;
}

export interface Ctx {
  /** Escape for text content and quoted attribute values (`& < > " '`). `null`/`undefined` → `''`. */
  esc(text: string | number | null | undefined): string;
  /** Chrome string in both languages: `<t-e>en</t-e><t-h>he</t-h>` (page.css shows the set of `html[data-ui]`). Both arguments are trusted literals (HTML). */
  ui(en: string, he: string): string;
  /** Untrusted data text with its language and direction: `<bdi lang="he" dir="rtl">…</bdi>` for Hebrew script, `dir="auto"` otherwise. `lang` overrides the guess (`yi` for a Yiddish title). */
  text(s: string | null | undefined, lang?: string | null): string;
  /** A bilingual entity name, both shown where both exist (`Reb Yoel Kahn · ר' יואל כהן`), the interface language's one first. */
  name(he: string | null | undefined, en: string | null | undefined): string;
  /** A label that follows the interface language: English in English chrome, Hebrew in Hebrew chrome; the one that exists when only one does. */
  pick(he: string | null | undefined, en: string | null | undefined): string;

  /** The archive path of an entity, or null when it has no page. */
  href(e: Entity): string | null;
  /** The entity's display label as HTML (subjects: `pick`; speakers: `name`; series: the readable title; recordings: the title). */
  label(e: Entity): string;
  /** `<a href>` around `label(e)` (or `html` when given); plain label when the entity has no page. */
  link(e: Entity, html?: string): string;
  /** Breadcrumbs for a subject page: the facet's index page, then the parent chain; the subject itself last, without href. */
  crumbs(s: Subject): Crumb[];
  /** Facet chips of a recording (grouped by facet) or of a list of sids / indexes. `''` when there are none. */
  chips(of: RecordingDetail | readonly (Sid | SubjectIndex)[], opts?: ChipOptions): string;
  /** One `<li class="rec">` for a recording list: title link, part, speaker, duration, copies. Wrap rows in `<ol class="recs">` / `<ul class="recs">`. */
  recordingRow(r: Ordinal | RecordingDetail, opts?: RecordingRowOptions): string;
  /**
   * Readable series title (HM: last two path segments; otzer: "work — speaker (language)"). HTML.
   * `within` names what the page is already about: the work's part of the path and the speaker's
   * name are then left out (`''` when nothing is left; the caller shows the speaker instead).
   */
  seriesTitle(s: Series, within?: SeriesTitleWithin): string;

  /** `1:02:03` / `42:10`; `''` for null. */
  duration(seconds: number | null | undefined): string;
  /** `1,234`. */
  count(n: number): string;
  /** `12.5 h` as bilingual chrome. */
  hours(h: number): string;

  /** The URL of a built asset by name (`player.js`, `archive.css`); throws on an unknown name. */
  asset(name: string): string;
  /** Absolute URL on the archive host (`https://archive.shiurim…/r/5411`). */
  abs(path: string): string;
  /** Absolute URL on the explore site. */
  explore(path?: string): string;
  /** The whole HTML document around `main`: head, header, breadcrumbs, footer, language snippet. */
  layout(page: PageSpec): string;
}

/** What a page is already about, for `ctx.seriesTitle(s, within)`. */
export interface SeriesTitleWithin {
  work?: Sid | null;
  speaker?: SpeakerId | null;
}
