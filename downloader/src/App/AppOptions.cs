namespace Chassidus.Downloader.App;

/// <summary>Command-line options and the app's fixed addresses.</summary>
internal static class AppOptions
{
    /// <summary>The archive site's open data (sites/docs/data-layer.md: the archive Worker serves all of <c>dist/data/v1/</c>).</summary>
    public const string DefaultData = "https://archive.shiurim.torahlearningtools.com/data/v1/";

    public const string ArchiveSite = "https://archive.shiurim.torahlearningtools.com";

    public const string UserAgent = "ChassidusShiurimDownloader/0.1";

    /// <summary>A URL or a local folder holding <c>manifest.json</c>.</summary>
    public static string Data { get; private set; } = Environment.GetEnvironmentVariable("CHASSIDUS_DATA") is { Length: > 0 } env ? env : DefaultData;

    public static void Parse(string[] args)
    {
        for (var i = 0; i < args.Length - 1; i++)
        {
            if (args[i] == "--data") Data = args[i + 1];
        }
    }
}
