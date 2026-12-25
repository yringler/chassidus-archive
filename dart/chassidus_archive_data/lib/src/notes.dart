import 'bilingual.dart';

/// Notes on one class. AI wrote them from a computer transcript and nobody
/// checked them: show [notice] above them.
final class RecordingNotes {
  const RecordingNotes({
    required this.notice,
    required this.languages,
    required this.summary,
    required this.outline,
    required this.questions,
    required this.stories,
  });

  final Bilingual notice;

  /// The languages they are written in: `en`, `he`.
  final List<String> languages;

  final Bilingual? summary;

  /// The class's parts, in order.
  final List<NoteMoment> outline;

  /// What the class answers; [NoteMoment.text] is null.
  final List<NoteMoment> questions;
  final List<NoteMoment> stories;
}

final class NoteMoment {
  const NoteMoment({required this.start, required this.title, this.text});

  final Duration start;
  final Bilingual title;
  final Bilingual? text;
}
