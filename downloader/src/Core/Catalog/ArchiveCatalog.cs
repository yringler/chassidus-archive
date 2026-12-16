namespace Chassidus.Downloader.Catalog;

/// <summary>One recording as the app shows it: index columns joined with its speaker, series and audio file.</summary>
public sealed record Recording(
    int Ordinal,
    string Id,
    string Title,
    SpeakerRow? Speaker,
    SeriesRow? Series,
    double? Part,
    TimeSpan? Duration,
    string? Lang,
    string Src,
    bool IsCopy,
    string? AudioUrl,
    string? SourceLink,
    bool Downloadable);

/// <summary>A node of the subject tree (sites/docs/concept-interactive.md "Seforim": rebbe → work → section → piece).</summary>
public sealed class SubjectNode(SubjectRow row)
{
    public SubjectRow Row { get; } = row;
    public List<SubjectNode> Children { get; } = [];
    public SubjectNode? Parent { get; internal set; }

    /// <summary>English label when there is one, else Hebrew; never parsed, only shown.</summary>
    public string Label => Row.LabelEn ?? Row.LabelHe ?? Row.Sid;
}

/// <summary>The loaded catalog: everything the app needs to browse, search and plan downloads, in memory.</summary>
public sealed class ArchiveCatalog
{
    /// <summary>The top-level groups of the browse tree, by subject facet, in the order the app shows them.</summary>
    public static readonly (string Facet, string Title)[] FacetGroups =
    [
        ("rebbe", "Seforim (by Rebbe)"),
        ("work", "Other seforim"),
        ("chumash", "Parshiyos"),
        ("calendar", "Calendar"),
        ("year", "Years"),
        ("genre", "Kinds of shiur"),
        ("topic", "Topics"),
        ("person", "People"),
        ("tag", "Tags"),
    ];

    private readonly RecordingIndex _index;
    private readonly AudioIndex _audio;
    private readonly Dictionary<int, SpeakerRow> _speakers;
    private readonly Dictionary<string, SeriesRow> _series;
    private readonly string[] _haystack;

    public ArchiveCatalog(string build, RecordingIndex index, AudioIndex audio, List<SpeakerRow> speakers, List<SubjectRow> subjects, List<SeriesRow> series)
    {
        if (index.N != audio.N || index.Id.Length != index.N)
            throw new InvalidDataException("The archive's recording index and audio list disagree. Try again in a few minutes.");
        Build = build;
        _index = index;
        _audio = audio;
        _speakers = speakers.ToDictionary(s => s.Id);
        _series = series.ToDictionary(s => s.Id, StringComparer.Ordinal);
        Speakers = speakers.Where(s => s.Canonical > 0).OrderByDescending(s => s.Hours).ToList();
        SeriesList = series;

        Subjects = subjects.Select(s => new SubjectNode(s)).ToArray();
        var byI = Subjects.ToDictionary(n => n.Row.I);
        var roots = new List<SubjectNode>();
        foreach (var node in Subjects)
        {
            if (node.Row.Parent is int p && byI.TryGetValue(p, out var parent))
            {
                node.Parent = parent;
                parent.Children.Add(node);
            }
            else
            {
                roots.Add(node);
            }
        }
        foreach (var node in Subjects) node.Children.Sort(CompareSubjects);
        SubjectById = byI;
        Roots = FacetGroups.ToDictionary(
            g => g.Facet,
            g => (IReadOnlyList<SubjectNode>)roots.Where(r => r.Row.Facet == g.Facet && r.Row.Canonical > 0).OrderBy(r => r, Comparer<SubjectNode>.Create(CompareSubjects)).ToList(),
            StringComparer.Ordinal);

        // What a search word is matched against: the title, the speaker's names and the series name, normalized once.
        _haystack = new string[index.N];
        for (var o = 0; o < index.N; o++)
        {
            var sp = index.Speaker[o] is int s && _speakers.TryGetValue(s, out var row) ? $" {row.NameEn} {row.NameHe}" : "";
            var se = index.Series[o] is string id && _series.TryGetValue(id, out var ser) ? $" {ser.Name ?? ser.Label}" : "";
            _haystack[o] = TextNormalizer.Normalize(index.Title[o] + sp + se);
        }
    }

    public string Build { get; }
    public int Count => _index.N;
    public IReadOnlyList<SpeakerRow> Speakers { get; }
    public IReadOnlyList<SeriesRow> SeriesList { get; }
    public SubjectNode[] Subjects { get; }
    public IReadOnlyDictionary<int, SubjectNode> SubjectById { get; }
    public IReadOnlyDictionary<string, IReadOnlyList<SubjectNode>> Roots { get; }

    public SpeakerRow? SpeakerOf(int id) => _speakers.GetValueOrDefault(id);
    public SeriesRow? SeriesOf(string id) => _series.GetValueOrDefault(id);

    public Recording Get(int o)
    {
        var url = _audio.PlayBase[o] is int pb ? _audio.PlayBases[pb] + _audio.PlayPath[o] : null;
        var link = _audio.LinkBase[o] is int lb ? _audio.LinkBases[lb] + _audio.LinkPath[o] : null;
        return new Recording(
            o,
            _index.Id[o],
            _index.Title[o],
            _index.Speaker[o] is int s ? _speakers.GetValueOrDefault(s) : null,
            _index.Series[o] is string se ? _series.GetValueOrDefault(se) : null,
            _index.Part[o],
            _index.Duration[o] is double d ? TimeSpan.FromSeconds(d) : null,
            _index.Lang[o],
            _index.Src[o],
            IsCopy(o),
            url,
            link,
            url is not null && (_audio.Download?[o] ?? 0) == 1);
    }

    /// <summary>
    /// A copy is a recording the sites leave out of every headline list: a non-canonical tier-A cluster member (<c>c</c>),
    /// a teacher-file or zichronos duplicate (<c>dup</c>), or a zichronos piece of a full recording (<c>pc</c>).
    /// </summary>
    public bool IsCopy(int o) =>
        _index.Canonical[o] is not null || (_index.Dup?[o] ?? 0) == 1 || _index.PieceOf?[o] is not null;

    public double Seconds(int o) => _index.Duration[o] ?? 0;

    /// <summary>The ordinals that match <paramref name="q"/>, in the order the app lists them.</summary>
    public int[] Find(RecordingQuery q)
    {
        var words = TextNormalizer.QueryWords(q.Text ?? "");
        bool[]? inSubject = q.SubjectIndex is int si && SubjectById.TryGetValue(si, out var node) ? Subtree(node) : null;
        var result = new List<int>();
        IEnumerable<int> candidates = q.SeriesId is string sid && _series.TryGetValue(sid, out var series)
            ? series.Members
            : Enumerable.Range(0, _index.N);
        foreach (var o in candidates)
        {
            if ((uint)o >= (uint)_index.N) continue;
            if (!q.IncludeCopies && IsCopy(o)) continue;
            if (q.SpeakerId is int sp && _index.Speaker[o] != sp) continue;
            if (q.SeriesId is not null && _index.Series[o] != q.SeriesId) continue;
            if (q.Lang is not null && _index.Lang[o] != q.Lang) continue;
            if (inSubject is not null && !_index.Facets[o].Any(f => (uint)f < (uint)inSubject.Length && inSubject[f])) continue;
            if (words.Length > 0 && !words.All(w => _haystack[o].Contains(w, StringComparison.Ordinal))) continue;
            result.Add(o);
        }
        return result.ToArray();
    }

    /// <summary>The series that the rows of <paramref name="ordinals"/> belong to, with their row counts, largest first.</summary>
    public IReadOnlyList<(SeriesRow Series, int Count)> SeriesIn(IEnumerable<int> ordinals) =>
        ordinals.Select(o => _index.Series[o]).OfType<string>()
            .GroupBy(id => id, StringComparer.Ordinal)
            .Select(g => (Series: _series.GetValueOrDefault(g.Key), Count: g.Count()))
            .Where(x => x.Series is not null)
            .Select(x => (x.Series!, x.Count))
            .OrderByDescending(x => x.Count)
            .ToList();

    private bool[] Subtree(SubjectNode root)
    {
        var mark = new bool[Subjects.Length];
        var stack = new Stack<SubjectNode>();
        stack.Push(root);
        while (stack.Count > 0)
        {
            var n = stack.Pop();
            if ((uint)n.Row.I < (uint)mark.Length) mark[n.Row.I] = true;
            foreach (var c in n.Children) stack.Push(c);
        }
        return mark;
    }

    private static int CompareSubjects(SubjectNode a, SubjectNode b)
    {
        var c = a.Row.Ord.CompareTo(b.Row.Ord);
        return c != 0 ? c : string.CompareOrdinal(a.Label, b.Label);
    }
}

/// <summary>The filters of the browse screen. All are ANDed; null means "any".</summary>
public sealed record RecordingQuery(
    string? Text = null,
    int? SpeakerId = null,
    int? SubjectIndex = null,
    string? SeriesId = null,
    string? Lang = null,
    bool IncludeCopies = false)
{
    /// <summary>True when something narrows the list. The app offers "select all" only then: there is no download-everything button.</summary>
    public bool IsNarrowed =>
        !string.IsNullOrWhiteSpace(Text) || SpeakerId is not null || SubjectIndex is not null || SeriesId is not null;
}
