namespace Chassidus.Downloader.Tests;

internal static class Paths
{
    /// <summary>The repository root (the folder holding <c>sites/</c> and <c>downloader/</c>).</summary>
    public static string Repo { get; } = FindRepo();

    /// <summary>The committed 58-row fixture of <c>dist/data/v1/</c> (sites/README.md "The fixture").</summary>
    public static string Fixture => Path.Combine(Repo, "sites", "packages", "data", "fixtures", "v1");

    /// <summary>A full local data build, when one exists (<c>npm run build:data</c> in <c>sites/</c>); tests that need it skip without it.</summary>
    public static string RealData => Path.Combine(Repo, "sites", "dist", "data", "v1");

    private static string FindRepo()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent)
        {
            if (Directory.Exists(Path.Combine(d.FullName, "sites")) && Directory.Exists(Path.Combine(d.FullName, "downloader")))
                return d.FullName;
        }
        throw new InvalidOperationException("Run the tests from inside the chassidus-archive repository.");
    }
}
