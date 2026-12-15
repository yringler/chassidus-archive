using Downloads.Engine;

namespace Chassidus.Downloader.App;

/// <summary>Plain-words messages. The engine reports kinds; the wording is the app's (same wording as the Emunas downloader).</summary>
internal static class Texts
{
    public static string ErrorMessage(ErrorKind kind) => kind switch
    {
        ErrorKind.NoInternet => "The program could not reach the internet. Please check that this computer is online, then try again.",
        ErrorKind.Network => "The internet connection was interrupted. Press Download again to continue.",
        ErrorKind.Timeout => "The connection is very slow or stopped responding. Press Download again to continue.",
        ErrorKind.ServerBusy => "The server is busy right now. Please wait a few minutes and try again.",
        ErrorKind.NotFound => "Some files are not on their server any more. The rest were downloaded.",
        ErrorKind.Changed => "Some files changed on their server while downloading. Press Download again to fetch them again.",
        ErrorKind.Corrupt => "Some files arrived damaged. Press Download again to fetch them again.",
        ErrorKind.DiskFull => "The disk is full. Free some space (or choose another folder, for example on a USB drive), then try again.",
        ErrorKind.NotWritable => "The program is not allowed to save files in that folder. Please choose another folder, for example in Documents.",
        _ => "Something went wrong. Press Download again to continue.",
    };

    public static string Result(RunResult? r, int planned, string? logPath)
    {
        if (r is null) return "The download stopped unexpectedly." + Log(logPath);
        if (r.Fatal is { } fatal) return ErrorMessage(fatal.Kind) + Log(logPath);
        var done = $"{r.Downloaded + r.AlreadyComplete:N0} of {planned:N0} files are in the folder";
        if (r.Cancelled) return $"Stopped. {done}. Press Download to continue where it stopped.";
        if (r.Failed.Count == 0) return $"Done. {done}" + (r.AlreadyComplete > 0 ? $" ({r.AlreadyComplete:N0} were already there)." : ".");
        var reasons = r.Failed.GroupBy(f => f.Kind).OrderByDescending(g => g.Count()).Select(g => ErrorMessage(g.Key)).Distinct();
        return $"{done}; {r.Failed.Count:N0} failed. " + string.Join(" ", reasons) + Log(logPath);
    }

    private static string Log(string? path) => path is null ? "" : $" Details are in {path}.";
}
