import 'bilingual.dart';

/// The classes and everything they are filed under.
final class ArchiveCatalog {
  ArchiveCatalog({
    required this.build,
    required this.subjects,
    required this.speakers,
    required this.groups,
    required this.recordings,
    required this.sources,
    this.movedRecordings = const {},
    this.movedGroups = const {},
  });

  /// Which build of the archive's data this is.
  final String build;

  final List<Subject> subjects;
  final List<Speaker> speakers;
  final List<RecordingGroup> groups;

  /// Each distinct recording once. A recording's place in this list is what
  /// the other files name it by; it changes from version to version, and
  /// [Recording.id] does not.
  final List<Recording> recordings;

  /// Where the recordings come from. An app that plays them names these.
  final List<Source> sources;

  /// Ids that nothing here has any more, each with the [Recording.id] or
  /// [RecordingGroup.id] that has what it named: a recording found to be a
  /// copy of another, a series merged into another. Look a saved id up here
  /// when it isn't found.
  final Map<String, String> movedRecordings;
  final Map<String, String> movedGroups;
}

/// A sefer, a chapter, a maamar, a day, a topic: what a class is about.
final class Subject {
  const Subject({
    required this.id,
    required this.facet,
    required this.name,
    required this.short,
    required this.parent,
    required this.order,
  });

  /// Permanent: `work:tanya/likkutei_amarim`, `cal:03-19`.
  final String id;

  /// `rebbe`, `work`, `section`, `piece` (a maamar or sicha), `chumash`,
  /// `parsha`, `calendar`, `year` (of the text, not of the class), `genre`,
  /// `topic` or `person`.
  final String facet;

  final Bilingual name;

  /// A label for where [parent] is already named; [name] when there is none.
  final Bilingual short;

  final Subject? parent;

  /// Its place among its siblings.
  final int order;
}

/// Who a speaker entry is. The Rebbe stands apart from the teachers: an app
/// doesn't rank or count him with them.
enum SpeakerRole { teacher, collection, rebbe, rebbeCollection }

final class Speaker {
  const Speaker({required this.id, required this.name, required this.role});

  final int id;
  final Bilingual name;
  final SpeakerRole role;

  bool get isRebbe =>
      role == SpeakerRole.rebbe || role == SpeakerRole.rebbeCollection;
}

/// A series, or a class recorded in parts: two recordings or more, in order.
final class RecordingGroup {
  RecordingGroup({required this.id, required this.title});

  final String id;
  final String title;
  late final List<Recording> recordings;
}

/// One of the times a teacher taught a chapter or maamar that he taught more
/// than once. The classes of one teacher that have the same [Round.id] and
/// [Round.about] are of one round.
final class Round {
  const Round({
    required this.id,
    required this.name,
    required this.about,
    required this.order,
  });

  /// Fit for an address: `5773-5774`.
  final String id;

  /// Its number among the teacher's series, where it has one, and its years:
  /// `Series 5 · 5773–5774`. The number can change from version to version.
  final Bilingual name;

  /// The chapter or maamar; the sefer, for a class on no one chapter.
  final Subject about;

  /// Its place among the teacher's rounds: by year, those with none last.
  final int order;
}

/// The language a class is spoken in.
enum SpokenLanguage {
  english('en'),
  hebrew('he'),
  yiddish('yi');

  const SpokenLanguage(this.code);

  final String code;
}

final class Recording {
  const Recording({
    required this.index,
    required this.id,
    required this.title,
    required this.speaker,
    required this.duration,
    required this.language,
    required this.part,
    required this.subjects,
    required this.group,
    this.round,
    required this.audioUrl,
    required this.sourceUrl,
    required this.notesPack,
  });

  /// Its place in [ArchiveCatalog.recordings]: this version's only.
  final int index;

  /// Permanent.
  final String id;

  /// As its source gives it, usually in Hebrew.
  final String title;

  final Speaker? speaker;

  /// Null when it isn't known.
  final Duration? duration;

  /// Null for a niggun, and when it isn't known.
  final SpokenLanguage? language;

  final int? part;

  /// The most exact ones; what is above them isn't repeated.
  final List<Subject> subjects;

  final RecordingGroup? group;

  /// Null when its teacher taught this once.
  final Round? round;

  final String audioUrl;

  /// Its page on the site it comes from.
  final String? sourceUrl;

  /// The file its notes are in; null when it has none.
  final int? notesPack;
}

final class Source {
  const Source({required this.name, required this.url});

  final Bilingual name;
  final String? url;
}
