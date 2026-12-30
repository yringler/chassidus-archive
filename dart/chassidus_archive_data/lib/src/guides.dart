import 'bilingual.dart';

/// The study guides of a chapter: a text gone through phrase by phrase, out of
/// one teacher's classes on it. AI wrote them: show [notice] above them.
final class ChapterGuides {
  const ChapterGuides({required this.notice, required this.guides});

  final Bilingual notice;

  /// One of each teacher.
  final List<ChapterGuide> guides;
}

/// A teacher's study guide of a chapter. It is in English. Its texts may have
/// `*italics*` and `**bold**`.
final class ChapterGuide {
  const ChapterGuide({
    required this.speaker,
    required this.title,
    required this.overview,
    required this.classes,
    required this.sections,
  });

  /// The teacher, by `Speaker.id`.
  final int speaker;
  final String title;
  final String overview;

  /// The classes on the chapter, in order.
  final List<GuideClass> classes;
  final List<GuideSection> sections;
}

/// A class's part on a chapter.
final class GuideClass {
  const GuideClass({
    required this.recording,
    required this.start,
    required this.end,
    required this.continuesIn,
  });

  /// By `Recording.id`.
  final String recording;
  final Duration start;
  final Duration end;

  /// The chapter (`BookChapter.id`) it goes on into.
  final String? continuesIn;
}

final class GuideSection {
  const GuideSection({
    required this.title,
    required this.summary,
    required this.passages,
  });

  final String title;
  final String summary;
  final List<GuidePassage> passages;
}

/// What the guide has on some lines of the chapter.
final class GuidePassage {
  const GuidePassage({
    required this.lines,
    required this.skip,
    required this.phrases,
    required this.blocks,
  });

  /// By `TextLine.id`.
  final List<String> lines;

  /// Null but where the guide has nothing on the lines.
  final GuideSkip? skip;

  /// The text, phrase by phrase.
  final List<GuidePhrase> phrases;
  final List<GuideBlock> blocks;
}

/// Why a guide has nothing on lines: no class on them was recorded, or the
/// teacher only read them.
enum GuideSkip { noRecording, readOnly }

final class GuidePhrase {
  const GuidePhrase({
    required this.hebrew,
    required this.lines,
    required this.translation,
    required this.clip,
  });

  final String hebrew;

  /// The lines it is on, by `TextLine.id`.
  final List<String> lines;

  /// The teacher's words for it.
  final String? translation;

  /// Where the teacher says it.
  final GuideClip? clip;
}

/// What a class says, from when to when.
final class GuideClip {
  const GuideClip({
    required this.recording,
    required this.start,
    required this.end,
  });

  /// By `Recording.id`; it may be a class that isn't on the chapter.
  final String recording;
  final Duration start;
  final Duration end;
}

enum GuideBlockKind {
  explanation,
  mashal,
  question,
  keyPoint,
  avodah,
  digression,
  recap,
  story,
  aside,
}

/// Something the teacher says on a passage.
final class GuideBlock {
  const GuideBlock({
    required this.kind,
    required this.title,
    required this.question,
    required this.askedBy,
    required this.text,
    required this.clips,
    required this.joins,
    required this.isElsewhere,
  });

  final GuideBlockKind kind;
  final String? title;

  /// What [text] answers, and who asked it: `student` or `teacher`.
  final String? question;
  final String? askedBy;
  final String text;
  final List<GuideClip> clips;

  /// It goes on in the paragraph of the block before it.
  final bool joins;

  /// It was said elsewhere in the class, and is here for its subject.
  final bool isElsewhere;
}
