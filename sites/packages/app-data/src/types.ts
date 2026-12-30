/**
 * The files of the Dart package `chassidus_archive_snapshot`, read by `chassidus_archive_data` (../../../../dart): change
 * the two together. Every file but `manifest.json` is gzipped JSON; the ending is `.gzip` because Android unpacks
 * `.gz` assets and drops the ending. A breaking change raises `APP_SCHEMA`, which is the packages' major version. A
 * recording is named by its number in the catalog, which holds only within one build; what a device saves are the ids.
 */
import type { ClassRound, Facet, FollowRead, LangCode, Sid, SpeakerId, Speaker, TextPair, UiLang } from '@tlt/data/types';

export const APP_SCHEMA = 1;

/** `manifest.json`: every other file, by path. */
export interface AppManifest {
  schema: typeof APP_SCHEMA;
  /** `build` of the data's manifest. */
  build: string;
  counts: { recordings: number; notes: number; chapters: number };
  files: { path: string; bytes: number; sha256: string }[];
}

/** `catalog.json.gzip`. Recordings are columns, every one as long as `id`. */
export interface AppCatalog {
  schema: typeof APP_SCHEMA;
  build: string;
  /** `parent` is a number in this list. `ord`: its place among its siblings. `short`: a label where the context says the rest. */
  subjects: { id: Sid; facet: Facet; name: TextPair; short?: TextPair; parent: number | null; ord: number }[];
  speakers: { id: SpeakerId; name: TextPair; role: Speaker['role'] }[];
  groups: AppGroup[];
  /** The times a teacher taught one chapter or maamar he taught more than once. Absent from files made before 2026-12-28. */
  rounds: AppRound[];
  /**
   * Ids that no recording or group here has any more, each with the one that has what it named: a recording found to be a
   * copy of another, a series merged into another. For what a device saved under the old id. Either may be empty.
   */
  moved: { recordings: Record<string, string>; groups: Record<string, string> };
  play_bases: string[];
  link_bases: string[];
  sources: { name: TextPair; url: string | null }[];
  recordings: {
    id: string[]; title: string[]; speaker: (SpeakerId | null)[]; seconds: (number | null)[]; lang: (LangCode | null)[]; part: (number | null)[];
    /** Numbers in `subjects`; what is above them is not repeated. */
    subjects: number[][];
    /** A number in `groups`. */
    group: (number | null)[];
    /** A number in `rounds`. */
    round: (number | null)[];
    /** The audio is `play_bases[play_base] + play`; its page at the source, `link_bases[link_base] + link`. */
    play_base: number[]; play: string[]; link_base: (number | null)[]; link: (string | null)[];
    /** Its notes are in `notes/<n>.json.gzip`; null when it has none. */
    notes: (number | null)[];
  };
}

/** A series (`s-<series id>`) or a class in parts (`c-<unit id>`): two recordings or more, in order. */
export interface AppGroup { id: string; t: string; r: number[] }

/** A `ClassRound`: `id` is its `key`; `about`, a number in `subjects`; `ord`: its place among the teacher's. Teachers whose rounds of one thing read the same share one. */
export interface AppRound { id: ClassRound['key']; name: TextPair; about: number; ord: number }

/** `notes/<n>.json.gzip`: by recording id. Written by AI; `notice` says so and goes above them. */
export interface AppNotes {
  notice: TextPair;
  langs: UiLang[];
  summary: TextPair | null;
  outline: (readonly [s: number, title: TextPair, gist: TextPair | null])[];
  questions: (readonly [s: number, question: TextPair])[];
  stories: (readonly [s: number, title: TextPair, gist: TextPair])[];
}

/** `contents.json.gzip`: the books' tables of contents. */
export interface AppContents { books: AppBook[] }
export interface AppBook {
  id: string;
  name: TextPair;
  nodes: AppTextNode[];
  /** Each edition its text is from; a page that shows the text names it. */
  credits: { edition: TextPair; copyright: string; license: string }[];
}
export interface AppTextNode { id: string; name: TextPair; nodes: AppTextNode[]; chapters: AppTextChapter[] }
/** Where a chapter's text is, `texts/<pack>.json.gzip`, and the recordings that read from it. */
export interface AppPlace {
  pack: number;
  classes: number[];
  /** Of `classes`, those that read this chapter before any other: what they say before it is their introduction. */
  opens: number[];
  /** Of `classes`, those that are on the chapter before or after this one (its `sec`) and only go on into this, or finish it first. Absent when none are. */
  over?: (readonly [recording: number, sec: string])[];
}
/** `n`: its number, when it has no name of its own. */
export interface AppTextChapter extends AppPlace { sec: string; name: TextPair; n: number | null }

/** `texts/<pack>.json.gzip`: by `sec`. */
export interface AppChapterText {
  /** `[permanent id, text]`, and a 1 after them on a line set smaller: a note (הגהה) in the text, or a comment of Rashi's after its verse. A verse has its number in front, `(יב)`. */
  lines: (readonly [id: string, text: string, note?: 1])[];
  /** A recording, and its stays. */
  classes: (readonly [recording: number, visits: AppStay[]])[];
}
/**
 * From which second to which a class is on which line (from 0), and what it reads of it then: from second to second, the
 * characters of the line's text from the first up to the second. What is between two readings is explanation, or anything else.
 * `reads` is absent from files made before 2026-12-30.
 */
export type AppStay = readonly [s: number, e: number, line: number, reads: FollowRead[]];
