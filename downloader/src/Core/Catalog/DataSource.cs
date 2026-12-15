using System.Security.Cryptography;
using System.Text.Json;

namespace Chassidus.Downloader.Catalog;

/// <summary>Where the archive's data files come from: the archive site's <c>/data/v1/</c> or a local build folder.</summary>
public interface IDataSource
{
    /// <summary>Human-readable origin, for the status line and the log.</summary>
    string Describe { get; }

    /// <summary>The bytes of one file of <c>dist/data/v1/</c>, by its manifest path. <paramref name="build"/> is null for the manifest itself.</summary>
    Task<byte[]> ReadAsync(string path, string? build, CancellationToken ct);
}

/// <summary>A local <c>sites/dist/data/v1/</c> folder (developers: <c>npm run build:data</c> in <c>sites/</c>).</summary>
public sealed class FolderDataSource(string folder) : IDataSource
{
    public string Describe => folder;

    public Task<byte[]> ReadAsync(string path, string? build, CancellationToken ct) =>
        File.ReadAllBytesAsync(Path.Combine(folder, path.Replace('/', Path.DirectorySeparatorChar)), ct);
}

/// <summary>
/// The published data over HTTPS. As the sites do (sites/docs/data-layer.md "How each Worker gets the files"),
/// the manifest is fetched first and every other file with <c>?b=&lt;build&gt;</c>, so one run never mixes two builds.
/// </summary>
public sealed class HttpDataSource(HttpClient http, Uri baseUri) : IDataSource
{
    public string Describe => baseUri.ToString();

    public async Task<byte[]> ReadAsync(string path, string? build, CancellationToken ct)
    {
        var rel = build is null ? path : $"{path}?b={Uri.EscapeDataString(build)}";
        using var res = await http.GetAsync(new Uri(baseUri, rel), ct).ConfigureAwait(false);
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadAsByteArrayAsync(ct).ConfigureAwait(false);
    }
}

/// <summary>
/// Reads the files the downloader needs, checking each against the manifest's sha256, and keeps them in a local
/// cache keyed by that hash, so a restart with an unchanged build reads nothing but the 30 KB manifest.
/// </summary>
public sealed class CatalogLoader(IDataSource source, string? cacheFolder)
{
    /// <summary>The data files the app reads. Everything else in the manifest is for the sites.</summary>
    public static readonly string[] Needed =
    [
        "recordings/index.json", "recordings/audio.json", "speakers.json", "subjects.json", "series.json",
    ];

    public const int KnownSchema = 1;

    public async Task<ArchiveCatalog> LoadAsync(IProgress<string>? progress, CancellationToken ct)
    {
        progress?.Report("Reading the archive's list of files…");
        var manifestBytes = await source.ReadAsync("manifest.json", null, ct).ConfigureAwait(false);
        var manifest = JsonSerializer.Deserialize(manifestBytes, CatalogJson.Default.DataManifest)
            ?? throw new InvalidDataException("manifest.json is empty.");
        if (manifest.Schema != KnownSchema)
            throw new InvalidDataException($"The archive's data is in a newer format (schema {manifest.Schema}). Please download the newest version of this program.");

        var files = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        foreach (var path in Needed)
        {
            ct.ThrowIfCancellationRequested();
            var entry = manifest.Files.FirstOrDefault(f => f.Path == path)
                ?? throw new InvalidDataException($"The archive's manifest has no {path}.");
            files[path] = await ReadCheckedAsync(entry, manifest.Build, progress, ct).ConfigureAwait(false);
        }
        PruneCache(manifest);

        progress?.Report("Preparing the catalog…");
        T Parse<T>(string p, System.Text.Json.Serialization.Metadata.JsonTypeInfo<T> info) =>
            JsonSerializer.Deserialize(files[p], info) ?? throw new InvalidDataException($"{p} is empty.");
        return new ArchiveCatalog(
            manifest.Build,
            Parse(Needed[0], CatalogJson.Default.RecordingIndex),
            Parse(Needed[1], CatalogJson.Default.AudioIndex),
            Parse(Needed[2], CatalogJson.Default.ListSpeakerRow),
            Parse(Needed[3], CatalogJson.Default.ListSubjectRow),
            Parse(Needed[4], CatalogJson.Default.ListSeriesRow));
    }

    private async Task<byte[]> ReadCheckedAsync(ManifestFile entry, string build, IProgress<string>? progress, CancellationToken ct)
    {
        var cached = cacheFolder is null ? null : Path.Combine(cacheFolder, entry.Sha256 + ".json");
        if (cached is not null && File.Exists(cached))
        {
            var bytes = await File.ReadAllBytesAsync(cached, ct).ConfigureAwait(false);
            if (Sha256Hex(bytes) == entry.Sha256) return bytes;
        }
        progress?.Report($"Downloading {entry.Path} ({entry.Bytes / 1_000_000.0:0.0} MB)…");
        var fresh = await source.ReadAsync(entry.Path, build, ct).ConfigureAwait(false);
        if (Sha256Hex(fresh) != entry.Sha256)
            throw new InvalidDataException($"{entry.Path} does not match the archive's manifest (it may have changed during the download). Try again in a few minutes.");
        if (cached is not null)
        {
            Directory.CreateDirectory(cacheFolder!);
            await File.WriteAllBytesAsync(cached, fresh, ct).ConfigureAwait(false);
        }
        return fresh;
    }

    private void PruneCache(DataManifest manifest)
    {
        if (cacheFolder is null || !Directory.Exists(cacheFolder)) return;
        var keep = manifest.Files.Where(f => Needed.Contains(f.Path)).Select(f => f.Sha256 + ".json").ToHashSet(StringComparer.Ordinal);
        foreach (var file in Directory.EnumerateFiles(cacheFolder, "*.json"))
        {
            if (!keep.Contains(Path.GetFileName(file)))
            {
                try { File.Delete(file); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            }
        }
    }

    internal static string Sha256Hex(byte[] bytes) => Convert.ToHexStringLower(SHA256.HashData(bytes));
}
