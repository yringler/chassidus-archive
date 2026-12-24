/** What the Worker serves: this index, and `TextChapter` (@tlt/data/types), which the pages read too. */
import type { TextCredit } from '@tlt/data/types';

/** `/index.json`: what there is. */
export interface TextIndex {
  books: TextBook[];
}

export interface TextBook {
  book: string;
  /** The npm package and version the text is from, such as `seforim-offline@0.1.0`. */
  package: string;
  /** Changes when any word of the book changes. */
  text_id: string;
  credit: TextCredit;
  /** In the order of the book. */
  chapters: {
    /** `<work>:<section>`, as in ../texts/data. */
    sec: string;
    /** A maamar's title. Null for a chapter that has only its number. */
    title_he: string | null;
    /** Its file: `/tanya/likkutei_amarim.4.json`. */
    file: string;
    classes: number;
  }[];
}
