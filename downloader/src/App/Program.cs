using Avalonia;

namespace Chassidus.Downloader.App;

internal static class Program
{
    /// <summary>
    /// Options (for developers and testing): <c>--data &lt;url or folder&gt;</c> reads the catalog from another place than
    /// the archive site, for example a local <c>sites/dist/data/v1</c> build. The environment variable
    /// <c>CHASSIDUS_DATA</c> does the same.
    /// </summary>
    [STAThread]
    public static int Main(string[] args)
    {
        AppOptions.Parse(args);
        return BuildAvaloniaApp().StartWithClassicDesktopLifetime(args);
    }

    public static AppBuilder BuildAvaloniaApp() =>
        AppBuilder.Configure<App>()
            .UsePlatformDetect()
            .WithInterFont()
            .LogToTrace();
}
