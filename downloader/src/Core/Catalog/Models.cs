using System.Text.Json.Serialization;

namespace Chassidus.Downloader.Catalog;

// The subset of the archive's open data (sites/packages/data/src/types.ts, `dist/data/v1/`) that the
// downloader reads. Field names are the JSON names; anything the app does not use is left out, and
// System.Text.Json ignores it. Keep these in step with types.ts: a renamed field there is a null here.

/// <summary><c>manifest.json</c>: read first; its <c>build</c> id is added to every other request.</summary>
public sealed record DataManifest(
    [property: JsonPropertyName("schema")] int Schema,
    [property: JsonPropertyName("build")] string Build,
    [property: JsonPropertyName("files")] IReadOnlyList<ManifestFile> Files);

public sealed record ManifestFile(
    [property: JsonPropertyName("path")] string Path,
    [property: JsonPropertyName("bytes")] long Bytes,
    [property: JsonPropertyName("sha256")] string Sha256);

/// <summary><c>recordings/index.json</c>: one array per column, indexed by ordinal.</summary>
public sealed record RecordingIndex(
    [property: JsonPropertyName("n")] int N,
    [property: JsonPropertyName("id")] string[] Id,
    [property: JsonPropertyName("t")] string[] Title,
    [property: JsonPropertyName("sp")] int?[] Speaker,
    [property: JsonPropertyName("d")] double?[] Duration,
    [property: JsonPropertyName("l")] string?[] Lang,
    [property: JsonPropertyName("src")] string[] Src,
    [property: JsonPropertyName("f")] int[][] Facets,
    [property: JsonPropertyName("se")] string?[] Series,
    [property: JsonPropertyName("p")] double?[] Part,
    [property: JsonPropertyName("c")] int?[] Canonical,
    [property: JsonPropertyName("dup")] int[]? Dup,
    [property: JsonPropertyName("pc")] int?[]? PieceOf);

/// <summary><c>recordings/audio.json</c>: play URL = <c>play_bases[pb] + pu</c>; <c>dl</c> = 1 when it may be downloaded.</summary>
public sealed record AudioIndex(
    [property: JsonPropertyName("n")] int N,
    [property: JsonPropertyName("play_bases")] string[] PlayBases,
    [property: JsonPropertyName("pb")] int?[] PlayBase,
    [property: JsonPropertyName("pu")] string?[] PlayPath,
    [property: JsonPropertyName("link_bases")] string[] LinkBases,
    [property: JsonPropertyName("lb")] int?[] LinkBase,
    [property: JsonPropertyName("lu")] string?[] LinkPath,
    [property: JsonPropertyName("dl")] int[]? Download);

public sealed record SpeakerRow(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("name_he")] string? NameHe,
    [property: JsonPropertyName("name_en")] string? NameEn,
    [property: JsonPropertyName("canonical")] int Canonical,
    [property: JsonPropertyName("hours")] double Hours);

public sealed record SubjectRow(
    [property: JsonPropertyName("i")] int I,
    [property: JsonPropertyName("sid")] string Sid,
    [property: JsonPropertyName("facet")] string Facet,
    [property: JsonPropertyName("label_he")] string? LabelHe,
    [property: JsonPropertyName("label_en")] string? LabelEn,
    [property: JsonPropertyName("parent")] int? Parent,
    [property: JsonPropertyName("ord")] double Ord,
    [property: JsonPropertyName("canonical")] int Canonical);

public sealed record SeriesRow(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("speaker_id")] int? SpeakerId,
    [property: JsonPropertyName("label")] string Label,
    [property: JsonPropertyName("name")] string? Name,
    [property: JsonPropertyName("r")] int[] Members);

[JsonSourceGenerationOptions(PropertyNameCaseInsensitive = false, NumberHandling = JsonNumberHandling.AllowReadingFromString)]
[JsonSerializable(typeof(DataManifest))]
[JsonSerializable(typeof(RecordingIndex))]
[JsonSerializable(typeof(AudioIndex))]
[JsonSerializable(typeof(List<SpeakerRow>))]
[JsonSerializable(typeof(List<SubjectRow>))]
[JsonSerializable(typeof(List<SeriesRow>))]
internal sealed partial class CatalogJson : JsonSerializerContext;
