import 'bilingual.dart';

/// A sefer's table of contents; its text is in files of its own.
final class ArchiveBook {
  const ArchiveBook({
    required this.id,
    required this.name,
    required this.nodes,
    required this.credits,
  });

  /// Permanent: `tanya`, `rambam`.
  final String id;
  final Bilingual name;
  final List<BookNode> nodes;

  /// The editions of its text. The licenses ask that whoever shows the text
  /// names them, and most don't allow commercial use.
  final List<BookCredit> credits;
}

final class BookCredit {
  const BookCredit({
    required this.edition,
    required this.copyright,
    required this.license,
  });

  final Bilingual edition;
  final String copyright;
  final String license;
}

/// A part of a sefer: a parsha, a book of the Rambam, its halachos.
final class BookNode {
  const BookNode({
    required this.id,
    required this.name,
    required this.nodes,
    required this.chapters,
  });

  /// Unique among all the books' nodes.
  final String id;
  final Bilingual name;
  final List<BookNode> nodes;
  final List<BookChapter> chapters;
}

/// A chapter, or a maamar.
final class BookChapter {
  const BookChapter({
    required this.id,
    required this.name,
    required this.number,
    required this.pack,
    required this.recordings,
    required this.opens,
    this.over = const {},
    this.guidesPack,
  });

  /// Permanent, and unique among all the books' chapters.
  final String id;
  final Bilingual name;

  /// Null when it goes by a title and not a number.
  final int? number;

  /// The file its text is in.
  final int pack;

  /// The places in the catalog of the classes that read from it.
  final List<int> recordings;

  /// Of [recordings], those that read it before any other chapter: what they
  /// say before its first line is the class's introduction.
  final List<int> opens;

  /// Of [recordings], those that are on another chapter (by its [id]), the one
  /// before or after this: they go on into this one, or finish it first.
  final Map<int, String> over;

  /// The file its study guides are in, or null when it has none.
  final int? guidesPack;
}

/// A chapter's words, and when each class reads them.
final class ChapterText {
  const ChapterText({required this.lines, required this.readings});

  final List<TextLine> lines;

  /// By a class's place in the catalog.
  final Map<int, List<Reading>> readings;
}

final class TextLine {
  const TextLine({required this.id, required this.text, required this.isNote});

  /// Permanent: the line's id in `seforim_offline`.
  final String id;
  final String text;

  /// Set smaller: a note (הגהה) in the text, or a comment of Rashi's after its
  /// verse.
  final bool isNote;
}

/// A stay of a class on a line. Lines are matched to the class by computer.
final class Reading {
  const Reading({
    required this.start,
    required this.end,
    required this.line,
    this.words = const [],
  });

  final Duration start;
  final Duration end;

  /// The line's place in [ChapterText.lines].
  final int line;

  /// What of the line it reads when, in the order it is read. Between two of
  /// them the class explains, or anything else.
  final List<WordsRead> words;
}

/// Words of a line, and when a class reads them.
final class WordsRead {
  const WordsRead({
    required this.start,
    required this.end,
    required this.from,
    required this.to,
  });

  final Duration start;
  final Duration end;

  /// They are `text.substring(from, to)` of the line's [TextLine.text].
  final int from;
  final int to;
}
