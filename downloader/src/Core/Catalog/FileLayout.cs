using System.Globalization;
using System.Text;

namespace Chassidus.Downloader.Catalog;

/// <summary>
/// Where a recording is saved inside the chosen folder: <c>&lt;speaker&gt;/&lt;series&gt;/&lt;part&gt; - &lt;title&gt; [&lt;id&gt;].&lt;ext&gt;</c>.
/// Every piece comes from a field (speaker name, series name, part number, recording id); nothing is parsed out of a
/// title. The id makes each name unique and stable, so a second run finds the files of the first.
/// </summary>
public static class FileLayout
{
    public const string NoSpeaker = "Speaker not listed";
    public const string NoSeries = "Other shiurim";
    private const int MaxSegment = 100;

    /// <summary>The path relative to the download folder, '/'-separated, or null when the recording has no audio file.</summary>
    public static string? RelativePath(Recording r)
    {
        if (r.AudioUrl is null) return null;
        var speaker = Clean(r.Speaker?.NameEn ?? r.Speaker?.NameHe ?? NoSpeaker);
        var series = Clean(r.Series is { } s ? s.Name ?? s.Label : NoSeries);
        var part = r.Part is double p ? p.ToString("00.##", CultureInfo.InvariantCulture) + " - " : "";
        var file = Clean(part + r.Title, MaxSegment - r.Id.Length - 12) + $" [{Clean(r.Id)}]" + Extension(r.AudioUrl);
        return $"{speaker}/{series}/{file}";
    }

    /// <summary>The file extension from the URL's path (.mp3, .m4a, .wav), lower-cased; .mp3 when there is none.</summary>
    public static string Extension(string url)
    {
        var path = Uri.TryCreate(url, UriKind.Absolute, out var u) ? u.AbsolutePath : url;
        var ext = Path.GetExtension(path).ToLowerInvariant();
        return ext is ".mp3" or ".m4a" or ".wav" or ".mp4" or ".ogg" or ".aac" ? ext : ".mp3";
    }

    /// <summary>
    /// One safe folder or file name on Windows, macOS and Linux: no characters Windows forbids, no control characters,
    /// no trailing dots or spaces, not a reserved device name, at most <paramref name="max"/> characters.
    /// </summary>
    public static string Clean(string name, int max = MaxSegment)
    {
        var sb = new StringBuilder(name.Length);
        foreach (var ch in name.Normalize(NormalizationForm.FormC))
        {
            if (char.IsControl(ch)) continue;
            sb.Append(ch switch
            {
                '/' or '\\' => '-',
                '<' or '>' or ':' or '|' or '?' or '*' => ' ',
                '"' => '\'',
                _ => ch,
            });
        }
        var s = string.Join(' ', sb.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
        if (max < 10) max = 10;
        if (s.Length > max)
        {
            s = s[..max];
            if (char.IsHighSurrogate(s[^1])) s = s[..^1];
        }
        s = s.TrimEnd('.', ' ').TrimStart(' ');
        if (s.Length == 0 || s is "." or "..") return "_";
        var stem = s.Split('.')[0].ToUpperInvariant();
        if (stem is "CON" or "PRN" or "AUX" or "NUL" || (stem.Length == 4 && (stem.StartsWith("COM", StringComparison.Ordinal) || stem.StartsWith("LPT", StringComparison.Ordinal)) && char.IsDigit(stem[3])))
            s = "_" + s;
        return s;
    }
}
