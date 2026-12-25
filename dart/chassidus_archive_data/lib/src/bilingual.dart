/// A text in English, in Hebrew, or in both.
final class Bilingual {
  const Bilingual(this.en, this.he);

  Bilingual.fromJson(List<Object?> json)
    : en = json[0] as String?,
      he = json[1] as String?;

  static Bilingual? orNull(Object? json) =>
      json == null ? null : Bilingual.fromJson(json as List<Object?>);

  final String? en;
  final String? he;

  /// The English, or the Hebrew where there is no English.
  String get text => en ?? he ?? '';

  /// Whether [text] is in Hebrew letters.
  bool get isHebrew => en == null;

  @override
  String toString() => text;
}
