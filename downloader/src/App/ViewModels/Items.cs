using System.Collections.ObjectModel;
using System.Globalization;
using Chassidus.Downloader.Catalog;
using CommunityToolkit.Mvvm.ComponentModel;

namespace Chassidus.Downloader.App.ViewModels;

/// <summary>A node of the browse tree: a facet group (no subject) or one subject.</summary>
public sealed class BrowseNodeViewModel(string title, int count, int? subjectIndex, IEnumerable<BrowseNodeViewModel> children)
{
    public string Title { get; } = title;
    public string CountText { get; } = count > 0 ? count.ToString("N0", CultureInfo.InvariantCulture) : "";
    public int? SubjectIndex { get; } = subjectIndex;
    public ObservableCollection<BrowseNodeViewModel> Children { get; } = new(children);

    public static BrowseNodeViewModel From(SubjectNode n) =>
        new(n.Label, n.Row.Canonical, n.Row.I, n.Children.Where(c => c.Row.Canonical > 0).Select(From));
}

public sealed class SpeakerItemViewModel(SpeakerRow row)
{
    public SpeakerRow Row { get; } = row;
    public string Name { get; } = row.NameEn ?? row.NameHe ?? $"#{row.Id}";
    public string? NameHe { get; } = row.NameEn is null ? null : row.NameHe;
    public string Detail { get; } = string.Create(CultureInfo.InvariantCulture, $"{row.Canonical:N0} shiurim · {row.Hours:N0} h");
    public string SearchText { get; } = TextNormalizer.Normalize($"{row.NameEn} {row.NameHe}");
}

public sealed record Choice<T>(T Value, string Label)
{
    public override string ToString() => Label;
}

/// <summary>One recording in the results or in the download list. The same object is used in both, so ticks agree.</summary>
public sealed partial class RecordingRowViewModel(Recording r, Action<RecordingRowViewModel> changed) : ObservableObject
{
    public Recording Recording { get; } = r;
    public int Ordinal => Recording.Ordinal;
    /// <summary>The title as the source gives it (part markers are already in it; the file name adds the part number for sorting).</summary>
    public string Title { get; } = r.Title;
    public string Speaker { get; } = r.Speaker?.NameEn ?? r.Speaker?.NameHe ?? FileLayout.NoSpeaker;
    public string Series { get; } = r.Series is { } s ? s.Name ?? s.Label : "";
    public string Duration { get; } = Format.Duration(r.Duration);
    public string Lang { get; } = Format.Lang(r.Lang);
    public bool CanDownload { get; } = r.Downloadable;
    public string? Why { get; } = r.Downloadable ? null : r.AudioUrl is null ? "No audio file" : "Not downloadable";

    [ObservableProperty]
    public partial bool IsChosen { get; set; }

    partial void OnIsChosenChanged(bool value) => changed(this);
}

/// <summary>A file being downloaded, for the progress list.</summary>
public sealed record ActiveFileViewModel(string Name, double Percent, string Detail);

internal static class Format
{
    public static string Duration(TimeSpan? d) =>
        d is not { } t ? "" : t.TotalHours >= 1 ? $"{(int)t.TotalHours}:{t.Minutes:00}:{t.Seconds:00}" : $"{t.Minutes}:{t.Seconds:00}";

    public static string Hours(double seconds) =>
        seconds >= 3600 ? string.Create(CultureInfo.InvariantCulture, $"{seconds / 3600:N1} hours") : string.Create(CultureInfo.InvariantCulture, $"{seconds / 60:N0} minutes");

    public static string Lang(string? code) => code switch
    {
        "yi" => "Yiddish",
        "en" => "English",
        "he" => "Hebrew",
        _ => "",
    };

    public static string Bytes(double b) => b switch
    {
        >= 1e9 => string.Create(CultureInfo.InvariantCulture, $"{b / 1e9:0.0} GB"),
        >= 1e6 => string.Create(CultureInfo.InvariantCulture, $"{b / 1e6:0} MB"),
        _ => string.Create(CultureInfo.InvariantCulture, $"{b / 1e3:0} KB"),
    };

    public static string N(int n) => n.ToString("N0", CultureInfo.InvariantCulture);
}
