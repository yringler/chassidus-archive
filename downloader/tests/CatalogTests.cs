using System.Text.Json;

namespace Chassidus.Downloader.Tests;

public class NormalizerTests
{
    /// <summary>
    /// normalize-cases.json holds inputs (edge cases plus real titles and speaker names) with the output of the sites'
    /// TypeScript normalize(), so the two implementations are compared directly.
    /// </summary>
    [Fact]
    public void Matches_the_sites_normalizer()
    {
        var cases = JsonSerializer.Deserialize<string[][]>(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "normalize-cases.json")))!;
        Assert.True(cases.Length > 300);
        foreach (var c in cases) Assert.Equal(c[1], TextNormalizer.Normalize(c[0]));
    }

    [Fact]
    public void Query_words_are_deduplicated()
    {
        Assert.Equal(["תניא", "פרק"], TextNormalizer.QueryWords("תניא  פרק תַּנְיָא"));
        Assert.Empty(TextNormalizer.QueryWords("  \"  "));
    }
}

public class FileLayoutTests
{
    [Theory]
    [InlineData("ד\"ה באתי לגני", "ד'ה באתי לגני")]
    [InlineData("הדרנים / הדרנים על הש\"ס", "הדרנים - הדרנים על הש'ס")]
    [InlineData("What? <Now>: a|b*", "What Now a b")]
    [InlineData("ends with dots...", "ends with dots")]
    [InlineData("CON", "_CON")]
    [InlineData("com1.txt", "_com1.txt")]
    [InlineData("   ", "_")]
    [InlineData("..", "_")]
    public void Clean_makes_a_safe_name(string input, string expected) => Assert.Equal(expected, FileLayout.Clean(input));

    [Fact]
    public void Clean_cuts_long_names() => Assert.Equal(100, FileLayout.Clean(new string('א', 300)).Length);

    [Theory]
    [InlineData("https://media.heichalapp.com/a/b.MP3", ".mp3")]
    [InlineData("https://audio.zichronos.app/x.m4a?x=1", ".m4a")]
    [InlineData("https://anchor.fm/s/1/podcast/play/2/https%3A%2F%2Fd3ctxlq1ktw2nl", ".mp3")]
    [InlineData("https://x.test/y.wav", ".wav")]
    public void Extension_comes_from_the_url_path(string url, string ext) => Assert.Equal(ext, FileLayout.Extension(url));

    [Fact]
    public void Path_is_speaker_series_and_title_with_the_id()
    {
        var r = new Recording(5, "5411", "תניא פרק א", new SpeakerRow(8, "ר' יואל כהן", "Reb Yoel Kahn", 1, 1), new SeriesRow("7", 8, "x / Tanya", "Tanya", [5]),
            3, null, "yi", "hm", false, "https://h.test/a.mp3", null, true);
        Assert.Equal("Reb Yoel Kahn/Tanya/03 - תניא פרק א [5411].mp3", FileLayout.RelativePath(r));
        Assert.Null(SafePath.Problem(FileLayout.RelativePath(r)));
        var bare = r with { Speaker = null, Series = null, Part = null };
        Assert.Equal($"{FileLayout.NoSpeaker}/{FileLayout.NoSeries}/תניא פרק א [5411].mp3", FileLayout.RelativePath(bare));
        Assert.Null(FileLayout.RelativePath(r with { AudioUrl = null }));
    }
}

public class CatalogTests
{
    private static ArchiveCatalog LoadFixture() =>
        new CatalogLoader(new FolderDataSource(Paths.Fixture), null).LoadAsync(null, TestContext.Current.CancellationToken).GetAwaiter().GetResult();

    [Fact]
    public void Loads_the_fixture_and_checks_hashes()
    {
        var c = LoadFixture();
        Assert.Equal(58, c.Count);
        Assert.NotEmpty(c.Roots["rebbe"]);
    }

    [Fact]
    public void Copies_are_hidden_unless_asked_for()
    {
        var c = LoadFixture();
        var all = c.Find(new RecordingQuery(IncludeCopies: true));
        var canonical = c.Find(new RecordingQuery());
        Assert.Equal(58, all.Length);
        Assert.True(canonical.Length < all.Length);
        Assert.All(canonical, o => Assert.False(c.IsCopy(o)));
    }

    [Fact]
    public void Speaker_filter_keeps_only_that_speaker()
    {
        var c = LoadFixture();
        var rows = c.Find(new RecordingQuery(SpeakerId: 8, IncludeCopies: true));
        Assert.NotEmpty(rows);
        Assert.All(rows, o => Assert.Equal(8, c.Get(o).Speaker?.Id));
    }

    [Fact]
    public void Subject_filter_includes_the_whole_subtree()
    {
        var c = LoadFixture();
        var rambam = c.Subjects.Single(s => s.Row.Sid == "work:rambam");
        var whole = c.Find(new RecordingQuery(SubjectIndex: rambam.Row.I, IncludeCopies: true));
        var child = c.Subjects.Where(s => s.Parent == rambam)
            .Select(s => c.Find(new RecordingQuery(SubjectIndex: s.Row.I, IncludeCopies: true)))
            .SelectMany(x => x).Distinct().ToArray();
        Assert.NotEmpty(child);
        Assert.Subset(whole.ToHashSet(), child.ToHashSet());
    }

    [Fact]
    public void Series_filter_lists_members_in_series_order()
    {
        var c = LoadFixture();
        var s = c.SeriesOf("701")!;
        Assert.Equal(s.Members, c.Find(new RecordingQuery(SeriesId: "701", IncludeCopies: true)));
    }

    [Fact]
    public void Search_matches_hebrew_without_quotes_and_nikud()
    {
        var c = LoadFixture();
        var rows = c.Find(new RecordingQuery(Text: "יביאו לְבוּשׁ", IncludeCopies: true));
        Assert.Contains(41, rows);
        Assert.Empty(c.Find(new RecordingQuery(Text: "יביאו zzzz", IncludeCopies: true)));
        // Speaker names are searched too.
        Assert.Contains(c.Find(new RecordingQuery(Text: "yoel kahn", IncludeCopies: true)), o => c.Get(o).Speaker?.Id == 8);
    }

    [Fact]
    public void Narrowed_means_some_filter_besides_language()
    {
        Assert.False(new RecordingQuery(Lang: "yi", IncludeCopies: true).IsNarrowed);
        Assert.True(new RecordingQuery(SpeakerId: 8).IsNarrowed);
        Assert.True(new RecordingQuery(Text: "x").IsNarrowed);
    }

    [Fact]
    public void Rows_without_the_dl_column_are_not_downloadable()
    {
        // The fixture predates `dl`: nothing is offered rather than guessing.
        var c = LoadFixture();
        Assert.All(Enumerable.Range(0, c.Count), o => Assert.False(c.Get(o).Downloadable));
    }

    [Fact]
    public async Task A_file_that_does_not_match_the_manifest_is_refused()
    {
        var dir = Directory.CreateTempSubdirectory();
        try
        {
            foreach (var f in Directory.EnumerateFiles(Paths.Fixture, "*", SearchOption.AllDirectories))
            {
                var to = Path.Combine(dir.FullName, Path.GetRelativePath(Paths.Fixture, f));
                Directory.CreateDirectory(Path.GetDirectoryName(to)!);
                File.Copy(f, to);
            }
            await File.AppendAllTextAsync(Path.Combine(dir.FullName, "speakers.json"), " ", TestContext.Current.CancellationToken);
            var e = await Assert.ThrowsAsync<InvalidDataException>(() => new CatalogLoader(new FolderDataSource(dir.FullName), null).LoadAsync(null, TestContext.Current.CancellationToken));
            Assert.Contains("speakers.json", e.Message, StringComparison.Ordinal);
        }
        finally
        {
            dir.Delete(true);
        }
    }

    [Fact]
    public async Task The_cache_answers_a_second_load_with_only_the_manifest()
    {
        var cache = Directory.CreateTempSubdirectory();
        try
        {
            var counting = new CountingSource(new FolderDataSource(Paths.Fixture));
            await new CatalogLoader(counting, cache.FullName).LoadAsync(null, TestContext.Current.CancellationToken);
            Assert.Equal(1 + CatalogLoader.Needed.Length, counting.Reads);
            counting.Reads = 0;
            await new CatalogLoader(counting, cache.FullName).LoadAsync(null, TestContext.Current.CancellationToken);
            Assert.Equal(1, counting.Reads);
        }
        finally
        {
            cache.Delete(true);
        }
    }

    private sealed class CountingSource(IDataSource inner) : IDataSource
    {
        public int Reads { get; set; }
        public string Describe => inner.Describe;

        public Task<byte[]> ReadAsync(string path, string? build, CancellationToken ct)
        {
            Reads++;
            return inner.ReadAsync(path, build, ct);
        }
    }
}

public class RealDataTests
{
    /// <summary>
    /// Over a full local build (skipped without one): every downloadable recording gets a safe path, and no two share one.
    /// </summary>
    [Fact]
    public async Task Every_downloadable_recording_has_a_unique_safe_path()
    {
        Assert.SkipUnless(File.Exists(Path.Combine(Paths.RealData, "manifest.json")), "No local data build (npm run build:data in sites/).");
        var c = await new CatalogLoader(new FolderDataSource(Paths.RealData), null).LoadAsync(null, TestContext.Current.CancellationToken);
        var all = Enumerable.Range(0, c.Count).ToArray();
        var downloadable = all.Count(o => c.Get(o).Downloadable);
        Assert.True(downloadable > c.Count / 2);
        var items = DownloadPlanner.Items(c, all);
        Assert.Equal(downloadable, items.Count);
        Assert.All(items, i => Assert.Null(SafePath.Problem(i.Path)));
        Assert.Equal(items.Count, items.Select(i => i.Path.ToUpperInvariant()).Distinct().Count());
    }
}

public class PlannerTests
{
    [Fact]
    public void Interleave_alternates_hosts_and_keeps_order_within_a_host()
    {
        DownloadItem I(string host, int n) => new($"https://{host}/{n}.mp3", null, null, $"{host}/{n}.mp3");
        var items = new[] { I("a", 1), I("a", 2), I("a", 3), I("b", 1), I("b", 2), I("c", 1) };
        var order = DownloadPlanner.Interleave(items).Select(i => i.Path).ToArray();
        Assert.Equal(["a/1.mp3", "b/1.mp3", "c/1.mp3", "a/2.mp3", "b/2.mp3", "a/3.mp3"], order);
    }
}
