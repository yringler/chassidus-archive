/**
 * The files the phone app downloads (../README.md), read by the Dart package `chassidus_archive_data` (../../../../dart):
 * change the two together. A breaking change raises `APP_SCHEMA`, which is the package's major version and the folder the
 * files are served in. A recording is named by its number in the catalog, which holds only within one build, so only the
 * catalog and the contents, which change with every build anyway, may name one that way; what a device saves are the ids.
 */
import type { ClassRound, Facet, FollowRead, LangCode, LineBlock, LinePassage, Sid, SpeakerId, Speaker, TextPair, UiLang } from '@tlt/data/types';

export const APP_SCHEMA = 2;

/**
 * `v<schema>/manifest.json`: every other file, by the path the format knows it by. It is served, gzipped, at
 * `v<schema>/files/<sha256>.json.gz`; `bytes` and `sha256` are of that gzipped file.
 */
export interface AppManifest {
  schema: typeof APP_SCHEMA;
  /** Names what is in the files: the same files, the same build. */
  build: string;
  counts: { recordings: number; notes: number; chapters: number };
  files: { path: string; bytes: number; sha256: string }[];
}

/** `catalog.json`. Recordings are columns, every one as long as `id`. */
export interface AppCatalog {
  schema: typeof APP_SCHEMA;
  /** `parent` is a number in this list. `ord`: its place among its siblings. `short`: a label where the context says the rest. */
  subjects: { id: Sid; facet: Facet; name: TextPair; short?: TextPair; parent: number | null; ord: number }[];
  speakers: { id: SpeakerId; name: TextPair; role: Speaker['role'] }[];
  groups: AppGroup[];
  /** The times a teacher taught one chapter or maamar he taught more than once. */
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
    /** Its notes are in `notes/<n>.json`; null when it has none. */
    notes: (number | null)[];
  };
}

/** A series (`s-<series id>`) or a class in parts (`c-<unit id>`): two recordings or more, in order. */
export interface AppGroup { id: string; t: string; r: number[] }

/** A `ClassRound`: `id` is its `key`; `about`, a number in `subjects`; `ord`: its place among the teacher's. Teachers whose rounds of one thing read the same share one. */
export interface AppRound { id: ClassRound['key']; name: TextPair; about: number; ord: number }

/** `notes/<n>.json`: by recording id. Written by AI; `notice` says so and goes above them. */
export interface AppNotes {
  notice: TextPair;
  langs: UiLang[];
  summary: TextPair | null;
  outline: (readonly [s: number, title: TextPair, gist: TextPair | null])[];
  questions: (readonly [s: number, question: TextPair])[];
  stories: (readonly [s: number, title: TextPair, gist: TextPair])[];
}

/** `contents.json`: the books' tables of contents. */
export interface AppContents { books: AppBook[] }
export interface AppBook {
  id: string;
  name: TextPair;
  nodes: AppTextNode[];
  /** Each edition its text is from; a page that shows the text names it. */
  credits: { edition: TextPair; copyright: string; license: string }[];
}
export interface AppTextNode { id: string; name: TextPair; nodes: AppTextNode[]; chapters: AppTextChapter[] }
/** `guides/<n>.json`: by `sec`, the study guides of a chapter, one of each teacher. Written by AI; `notice` goes above them. */
export interface AppGuides { notice: TextPair; guides: AppGuide[] }
/** In English, whatever the reader's language. */
export interface AppGuide {
  speaker: SpeakerId;
  title: string;
  overview: string;
  /** The classes it is made of, in order, by recording id: from when to when each is on this chapter, and the `sec` it reads on into. Those it only takes something from come last, with no times. */
  classes: (readonly [id: string, s: number | null, e: number | null, on: string | null])[];
  sections: { title: string; summary: string; passages: AppPassage[] }[];
}
/** A stretch of one of `classes`, by its number there. */
export type AppClip = readonly [of: number, s: number, e: number];
/** `lines`: ids of lines of the chapter's text. */
export interface AppPassage {
  lines: string[];
  skip?: LinePassage['skip'];
  /** The text phrase by phrase, with the lines each is on, the teacher's words for it and where he says them. */
  phrases?: (readonly [he: string, lines: string[], en?: string, at?: AppClip])[];
  blocks: (Omit<LineBlock, 'audio'> & { audio: AppClip[] })[];
}
/** Where a chapter's text is, `texts/<pack>.json`, and the recordings that read from it. */
export interface AppPlace {
  pack: number;
  classes: number[];
  /** Of `classes`, those that read this chapter before any other: what they say before it is their introduction. */
  opens: number[];
  /** Of `classes`, those that are on the chapter before or after this one (its `sec`) and only go on into this, or finish it first. Absent when none are. */
  over?: (readonly [recording: number, sec: string])[];
  /** The file that has its study guides, `guides/<n>.json`. Absent when it has none. */
  guides?: number;
}
/** `n`: its number, when it has no name of its own. */
export interface AppTextChapter extends AppPlace { sec: string; name: TextPair; n: number | null }

/** `texts/<pack>.json`: by `sec`. */
export interface AppChapterText {
  /** `[permanent id, text]`, and a 1 after them on a line set smaller: a note (הגהה) in the text, or a comment of Rashi's after its verse. A verse has its number in front, `(יב)`. */
  lines: (readonly [id: string, text: string, note?: 1])[];
  /** The stays of each of the chapter's `classes` (`AppPlace`), in that order. */
  stays: AppStay[][];
}
/**
 * From which second to which a class is on which line (from 0), and what it reads of it then: from second to second, the
 * characters of the line's text from the first up to the second. What is between two readings is explanation, or anything else.
 */
export type AppStay = readonly [s: number, e: number, line: number, reads: FollowRead[]];
