/** What the Worker serves. */
import type { FollowVisit, LangCode } from '@tlt/data/types';

/** `/index.json`: the only address that is not permanent. */
export interface TextIndex {
  books: TextBook[];
}

export interface TextBook {
  book: string;
  /** The npm package and version the text is from, such as `seforim-offline@0.1.0`. */
  package: string;
  /** Changes when any word of the book changes. */
  text_id: string;
  credit: Credit;
  /** In the order of the book. */
  chapters: {
    /** `<work>:<section>`, as in ../texts/data. */
    sec: string;
    /** A maamar's title. Null for a chapter that has only its number. */
    title_he: string | null;
    /** Its file, whose name changes with its content: `/tanya/likkutei_amarim.4.1a2b3c4d5e.json`. */
    file: string;
    classes: number;
  }[];
}

export interface Credit { source: string; edition: string; copyright: string; license: string }

/** A chapter or maamar: its text, and the classes' places in this very text. */
export interface TextChapter {
  sec: string;
  title_he: string | null;
  text_id: string;
  credit: Credit;
  /** `id`: the line's permanent id in the package. `breaks`: characters after which a line of print begins. */
  lines: { id: string; p: number; text: string; breaks?: number[] }[];
  /** `audio_url`: the file that was timed; the seconds are true of no other copy. Only sure places, only languages open in config/follow.json. */
  classes: { qid: string; lang: LangCode; audio_url: string; audio_sha256: string; visits: FollowVisit[] }[];
}
