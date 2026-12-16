using System.Collections.ObjectModel;
using Avalonia.Threading;
using Chassidus.Downloader.Catalog;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;
using Downloads.Engine;
using EngineFolders = Downloads.Engine.Folders;

namespace Chassidus.Downloader.App.ViewModels;

public sealed partial class MainViewModel : ObservableObject, IDisposable
{
    /// <summary>"Select all shown" is offered only on a narrowed list of at most this many rows: there is no download-everything button.</summary>
    public const int MaxSelectAll = 5000;

    /// <summary>At most this many files at once from one host: the archive's audio is on other people's servers.</summary>
    public const int MaxPerHost = 2;

    private readonly AppSettings _settings;
    private readonly Dictionary<int, RecordingRowViewModel> _chosen = [];
    private ArchiveCatalog? _catalog;
    private List<SpeakerItemViewModel> _allSpeakers = [];
    private CancellationTokenSource? _searchDelay;
    private CancellationTokenSource? _download;
    private RunCounters? _counters;
    private DispatcherTimer? _timer;
    private int _planned;
    private int _queryVersion;
    private bool _suppressQuery;
    private bool _refilteringSpeakers;

    public MainViewModel(AppSettings settings)
    {
        _settings = settings;
        Folder = settings.Folder ?? Path.Combine(EngineFolders.Documents(), "Chassidus Shiurim");
        Parallel = Math.Clamp(settings.Parallel, 1, 8);
        Languages =
        [
            new(null, "Any language"), new("yi", "Yiddish"), new("en", "English"), new("he", "Hebrew"),
        ];
        SelectedLanguage = Languages[0];
    }

    public IFolderPicker? Folders { get; set; }

    // ---- Loading -------------------------------------------------------------------------------------------

    [ObservableProperty] public partial bool IsLoading { get; set; } = true;
    [ObservableProperty] public partial string LoadStatus { get; set; } = "Starting…";
    [ObservableProperty] public partial string? LoadError { get; set; }
    [ObservableProperty] public partial bool IsReady { get; set; }

    [RelayCommand]
    public async Task LoadAsync()
    {
        IsLoading = true;
        LoadError = null;
        try
        {
            using var http = new HttpClient(new SocketsHttpHandler { AutomaticDecompression = System.Net.DecompressionMethods.All }) { Timeout = TimeSpan.FromMinutes(5) };
            http.DefaultRequestHeaders.UserAgent.ParseAdd(AppOptions.UserAgent);
            IDataSource source = Uri.TryCreate(AppOptions.Data, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https"
                ? new HttpDataSource(http, uri.AbsoluteUri.EndsWith('/') ? uri : new Uri(uri.AbsoluteUri + "/"))
                : new FolderDataSource(AppOptions.Data);
            var progress = new Progress<string>(s => LoadStatus = s);
            var catalog = await Task.Run(() => new CatalogLoader(source, source is FolderDataSource ? null : AppSettings.CacheFolder).LoadAsync(progress, CancellationToken.None));
            Use(catalog);
        }
        catch (Exception e) when (e is HttpRequestException or IOException or InvalidDataException or System.Text.Json.JsonException or TaskCanceledException or UnauthorizedAccessException)
        {
            LoadError = e is HttpRequestException or TaskCanceledException
                ? $"Could not reach the archive ({AppOptions.Data}). Check that this computer is online, then press Try again."
                : e.Message;
        }
        finally
        {
            IsLoading = false;
        }
    }

    private void Use(ArchiveCatalog catalog)
    {
        _catalog = catalog;
        _allSpeakers = catalog.Speakers.Select(s => new SpeakerItemViewModel(s)).ToList();
        FilterSpeakers();
        Browse.Clear();
        foreach (var (facet, title) in ArchiveCatalog.FacetGroups)
        {
            var roots = catalog.Roots[facet];
            if (roots.Count == 0) continue;
            Browse.Add(new BrowseNodeViewModel(title, 0, null, roots.Select(BrowseNodeViewModel.From)));
        }
        IsReady = true;
        LoadStatus = $"{Format.N(catalog.Count)} recordings in the archive.";
        RunQuery();
    }

    // ---- Browsing and filters ------------------------------------------------------------------------------

    public ObservableCollection<BrowseNodeViewModel> Browse { get; } = [];
    public ObservableCollection<SpeakerItemViewModel> Speakers { get; } = [];
    public IReadOnlyList<Choice<string?>> Languages { get; }
    public ObservableCollection<Choice<string?>> SeriesChoices { get; } = [];
    public ObservableCollection<RecordingRowViewModel> Results { get; } = [];

    [ObservableProperty] public partial string SearchText { get; set; } = "";
    [ObservableProperty] public partial string SpeakerFilter { get; set; } = "";
    [ObservableProperty] public partial BrowseNodeViewModel? SelectedNode { get; set; }
    /// <summary>The Speakers list's selection. It goes null whenever the list is refiltered, so the filter is <see cref="ChosenSpeaker"/>.</summary>
    [ObservableProperty] public partial SpeakerItemViewModel? SelectedSpeaker { get; set; }

    /// <summary>The speaker the results are filtered by; changed only by picking one or clearing it, never by typing in the speaker box.</summary>
    [ObservableProperty] public partial SpeakerItemViewModel? ChosenSpeaker { get; set; }
    [ObservableProperty] public partial Choice<string?>? SelectedSeries { get; set; }
    [ObservableProperty] public partial Choice<string?>? SelectedLanguage { get; set; }
    [ObservableProperty] public partial bool IncludeCopies { get; set; }
    [ObservableProperty] public partial string ResultSummary { get; set; } = "";
    [ObservableProperty] public partial string FilterSummary { get; set; } = "Pick a sefer, a topic or a speaker on the left, or search.";
    [ObservableProperty] public partial bool CanSelectAll { get; set; }
    [ObservableProperty] public partial string SelectAllHint { get; set; } = "";

    partial void OnSearchTextChanged(string value) => QueueQuery();
    partial void OnSpeakerFilterChanged(string value) => FilterSpeakers();
    partial void OnSelectedNodeChanged(BrowseNodeViewModel? value) => NewScope();
    partial void OnSelectedSpeakerChanged(SpeakerItemViewModel? value)
    {
        if (!_refilteringSpeakers && value is not null) ChosenSpeaker = value;
    }

    partial void OnChosenSpeakerChanged(SpeakerItemViewModel? value) => NewScope();
    partial void OnSelectedSeriesChanged(Choice<string?>? value) => RunQuery();
    partial void OnSelectedLanguageChanged(Choice<string?>? value) => RunQuery();
    partial void OnIncludeCopiesChanged(bool value) => RunQuery();

    [RelayCommand] private void ClearSubject() => SelectedNode = null;
    [RelayCommand]
    private void ClearSpeaker()
    {
        ChosenSpeaker = null;
        SelectedSpeaker = null;
    }

    [RelayCommand]
    private void ClearFilters()
    {
        _suppressQuery = true;
        SelectedNode = null;
        ChosenSpeaker = null;
        SelectedSpeaker = null;
        SearchText = "";
        SelectedLanguage = Languages[0];
        _suppressQuery = false;
        NewScope();
    }

    /// <summary>A new subject or speaker: the series list is rebuilt for it, so the old series choice goes.</summary>
    private void NewScope()
    {
        _suppressQuery = true;
        SelectedSeries = null;
        _suppressQuery = false;
        RunQuery();
    }

    private void FilterSpeakers()
    {
        var words = TextNormalizer.QueryWords(SpeakerFilter);
        _refilteringSpeakers = true;
        try
        {
            Speakers.Clear();
            foreach (var s in _allSpeakers.Where(s => words.All(w => s.SearchText.Contains(w, StringComparison.Ordinal))))
                Speakers.Add(s);
            SelectedSpeaker = ChosenSpeaker is { } c && Speakers.Contains(c) ? c : null;
        }
        finally
        {
            _refilteringSpeakers = false;
        }
    }

    private void QueueQuery()
    {
        _searchDelay?.Cancel();
        _searchDelay?.Dispose();
        _searchDelay = new CancellationTokenSource();
        var token = _searchDelay.Token;
        _ = Task.Delay(250, token).ContinueWith(
            t => { if (!t.IsCanceled) Dispatcher.UIThread.Post(RunQuery); },
            CancellationToken.None, TaskContinuationOptions.None, TaskScheduler.Default);
    }

    private RecordingQuery CurrentQuery(bool withSeries) => new(
        SearchText,
        ChosenSpeaker?.Row.Id,
        SelectedNode?.SubjectIndex,
        withSeries ? SelectedSeries?.Value : null,
        SelectedLanguage?.Value,
        IncludeCopies);

    private async void RunQuery()
    {
        if (_catalog is not { } catalog || _suppressQuery) return;
        var version = ++_queryVersion;
        var q = CurrentQuery(withSeries: true);
        var scope = CurrentQuery(withSeries: false);
        var refreshSeries = SelectedSeries is null;
        var (rows, series) = await Task.Run(() =>
        {
            var found = catalog.Find(q);
            var inScope = refreshSeries && scope.IsNarrowed ? catalog.SeriesIn(catalog.Find(scope)) : null;
            return (found, inScope);
        });
        if (version != _queryVersion) return;

        if (series is not null)
        {
            _suppressQuery = true;
            SeriesChoices.Clear();
            SeriesChoices.Add(new(null, "All series"));
            foreach (var (s, count) in series) SeriesChoices.Add(new(s.Id, $"{s.Name ?? s.Label} ({Format.N(count)})"));
            SelectedSeries = SeriesChoices[0];
            _suppressQuery = false;
        }
        else if (!scope.IsNarrowed && SelectedSeries is null)
        {
            SeriesChoices.Clear();
        }

        Results.Clear();
        double seconds = 0;
        var downloadable = 0;
        foreach (var o in rows)
        {
            var row = RowFor(o);
            Results.Add(row);
            seconds += catalog.Seconds(o);
            if (row.CanDownload) downloadable++;
        }
        ResultSummary = rows.Length == 0
            ? "Nothing matches. Try fewer words or another filter."
            : $"{Format.N(rows.Length)} recordings · {Format.Hours(seconds)}" + (downloadable < rows.Length ? $" · {Format.N(rows.Length - downloadable)} cannot be downloaded" : "");
        FilterSummary = Describe(q);
        CanSelectAll = q.IsNarrowed && downloadable > 0 && downloadable <= MaxSelectAll;
        SelectAllHint = !q.IsNarrowed
            ? "To tick a whole list, first pick a sefer, a topic, a speaker or a series, or search."
            : downloadable > MaxSelectAll ? $"Too many to tick at once (over {Format.N(MaxSelectAll)}). Narrow the list first." : "";
    }

    private string Describe(RecordingQuery q)
    {
        var parts = new List<string>();
        if (SelectedNode is { } n) parts.Add(n.Title);
        if (ChosenSpeaker is { } s) parts.Add(s.Name);
        if (q.SeriesId is not null && SelectedSeries is { } se) parts.Add(se.Label);
        if (SelectedLanguage?.Value is not null) parts.Add(SelectedLanguage.Label);
        if (!string.IsNullOrWhiteSpace(q.Text)) parts.Add($"“{q.Text.Trim()}”");
        return parts.Count == 0 ? "The whole archive. Pick a sefer, a topic or a speaker on the left, or search." : string.Join("  ›  ", parts);
    }

    private RecordingRowViewModel RowFor(int o) =>
        _chosen.TryGetValue(o, out var chosen) ? chosen : new RecordingRowViewModel(_catalog!.Get(o), OnRowChosenChanged);

    // ---- The download list ---------------------------------------------------------------------------------

    public ObservableCollection<RecordingRowViewModel> Chosen { get; } = [];

    [ObservableProperty] public partial string ChosenSummary { get; set; } = "Nothing chosen yet. Tick shiurim in the list.";
    [ObservableProperty] public partial bool HasChosen { get; set; }

    private void OnRowChosenChanged(RecordingRowViewModel row)
    {
        if (row.IsChosen && row.CanDownload)
        {
            if (_chosen.TryAdd(row.Ordinal, row)) Chosen.Add(row);
        }
        else
        {
            if (row.IsChosen) row.IsChosen = false;
            if (_chosen.Remove(row.Ordinal)) Chosen.Remove(row);
        }
        UpdateChosenSummary();
    }

    [RelayCommand]
    private void SelectAllShown()
    {
        if (!CanSelectAll) return;
        foreach (var r in Results.Where(r => r.CanDownload && !r.IsChosen)) r.IsChosen = true;
    }

    [RelayCommand]
    private void UnselectAllShown()
    {
        foreach (var r in Results.Where(r => r.IsChosen).ToList()) r.IsChosen = false;
    }

    [RelayCommand]
    private void ClearChosen()
    {
        foreach (var r in Chosen.ToList()) r.IsChosen = false;
    }

    [RelayCommand]
    private static void Remove(RecordingRowViewModel row) => row.IsChosen = false;

    private void UpdateChosenSummary()
    {
        HasChosen = _chosen.Count > 0;
        var seconds = _chosen.Keys.Sum(o => _catalog?.Seconds(o) ?? 0);
        ChosenSummary = _chosen.Count == 0
            ? "Nothing chosen yet. Tick shiurim in the list."
            : $"{Format.N(_chosen.Count)} shiurim · {Format.Hours(seconds)} · about {Format.Bytes(seconds * 8_000)}";
        StartCommand.NotifyCanExecuteChanged();
    }

    // ---- Downloading ---------------------------------------------------------------------------------------

    public ObservableCollection<ActiveFileViewModel> ActiveFiles { get; } = [];

    [ObservableProperty] public partial string Folder { get; set; }
    [ObservableProperty] public partial int Parallel { get; set; }
    [ObservableProperty] public partial bool IsDownloading { get; set; }
    [ObservableProperty] public partial double ProgressPercent { get; set; }
    [ObservableProperty] public partial string ProgressText { get; set; } = "";
    [ObservableProperty] public partial string? ResultText { get; set; }

    partial void OnIsDownloadingChanged(bool value)
    {
        StartCommand.NotifyCanExecuteChanged();
        StopCommand.NotifyCanExecuteChanged();
    }

    [RelayCommand]
    private async Task ChooseFolderAsync()
    {
        if (Folders is null) return;
        if (await Folders.PickAsync(Folder) is { } picked) Folder = picked;
    }

    [RelayCommand]
    private async Task OpenFolderAsync()
    {
        if (Folders is not null && Directory.Exists(Folder)) await Folders.OpenAsync(Folder);
    }

    private bool CanStart() => HasChosen && !IsDownloading;
    private bool CanStop() => IsDownloading;

    [RelayCommand(CanExecute = nameof(CanStart))]
    private async Task StartAsync()
    {
        if (_catalog is null || _chosen.Count == 0) return;
        ResultText = null;
        string root;
        try
        {
            root = EngineFolders.CleanFolder(Folder);
        }
        catch (ArgumentException)
        {
            ResultText = "That folder name is not valid. Please choose another folder.";
            return;
        }
        Folder = root;
        _settings.Folder = root;
        _settings.Parallel = Parallel;
        _settings.Save();

        using var log = new FileLog();
        if (EngineFolders.Prepare(root, log) is { } problem)
        {
            ResultText = Texts.ErrorMessage(problem);
            return;
        }
        log.Open(root);
        log.Write($"run: {_chosen.Count} chosen, data build {_catalog.Build}, {AppOptions.UserAgent}");

        var items = DownloadPlanner.Items(_catalog, Chosen.Select(c => c.Ordinal));
        var plan = LocalFiles.Plan(root, items);
        var verified = VerifiedStore.Load(root);
        _planned = plan.Count;
        _counters = new RunCounters();
        _download = new CancellationTokenSource();
        IsDownloading = true;
        ProgressPercent = 0;
        ProgressText = "Starting…";
        _timer = new DispatcherTimer(TimeSpan.FromMilliseconds(400), DispatcherPriority.Background, (_, _) => Poll());
        _timer.Start();

        RunResult? result = null;
        try
        {
            using var http = HttpClients.Create(Parallel, AppOptions.UserAgent);
            var downloader = new FileDownloader(http, verified, log, new DownloadSettings { MaxPerHost = MaxPerHost });
            var runner = new DownloadRunner(downloader, log);
            var parallel = Parallel;
            var counters = _counters;
            var token = _download.Token;
            result = await Task.Run(() => runner.RunAsync(plan, parallel, counters, token));
        }
        finally
        {
            verified.Save();
            _timer.Stop();
            Poll();
            ActiveFiles.Clear();
            IsDownloading = false;
            _download.Dispose();
            _download = null;
        }
        ResultText = Texts.Result(result, plan.Count, log.Path);
        if (result is { AllDone: true }) ProgressPercent = 100;
    }

    [RelayCommand(CanExecute = nameof(CanStop))]
    private void Stop()
    {
        _download?.Cancel();
        ProgressText = "Stopping… (unfinished files are kept and continue next time)";
    }

    private void Poll()
    {
        if (_counters is null || _planned == 0) return;
        var snap = _counters.Snapshot();
        var partial = snap.Active.Sum(a => a.Length is > 0 ? Math.Clamp((double)a.BytesOnDisk / a.Length.Value, 0, 1) : 0);
        ProgressPercent = 100 * (snap.FilesFinished + partial) / _planned;
        ProgressText = $"{Format.N(snap.FilesFinished)} of {Format.N(_planned)} files"
            + (snap.FilesFailed > 0 ? $" ({Format.N(snap.FilesFailed)} failed)" : "")
            + (snap.BytesPerSecond > 0 ? $" · {Format.Bytes(snap.BytesPerSecond)}/s" : "");
        ActiveFiles.Clear();
        foreach (var a in snap.Active.Take(8))
        {
            var pct = a.Length is > 0 ? 100.0 * a.BytesOnDisk / a.Length.Value : 0;
            var name = Path.GetFileNameWithoutExtension(a.File.FullPath);
            ActiveFiles.Add(new ActiveFileViewModel(name, pct, string.IsNullOrEmpty(a.Status) ? Format.Bytes(a.BytesOnDisk) : a.Status));
        }
    }

    public void Shutdown()
    {
        _download?.Cancel();
        _settings.Folder = Folder;
        _settings.Parallel = Parallel;
        _settings.Save();
    }

    public void Dispose()
    {
        _searchDelay?.Dispose();
        _download?.Dispose();
    }
}
