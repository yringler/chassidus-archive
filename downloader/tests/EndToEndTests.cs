using System.Net;

namespace Chassidus.Downloader.Tests;

/// <summary>Catalog → planner → the vendored engine → files on disk, against an in-memory server (no network).</summary>
public class EndToEndTests
{
    [Fact]
    public async Task Chosen_recordings_land_in_speaker_and_series_folders_and_a_rerun_fetches_nothing()
    {
        var server = new Server();
        var index = new RecordingIndex(3, ["11", "12", "13"], ["פרק א", "פרק ב", "Other"], [8, 8, null], [60, 61, 62], ["yi", "yi", "en"],
            ["hm", "hm", "otzer"], [[], [], []], ["s1", "s1", null], [1, 2, null], [null, null, null], null, null);
        var audio = new AudioIndex(3, ["https://a.test/", "https://b.test/"], [0, 0, 1], ["x/1.mp3", "x/2.mp3", "y/3.m4a"],
            [], [null, null, null], [null, null, null], [1, 1, 1]);
        var catalog = new ArchiveCatalog("b1", index, audio, [new SpeakerRow(8, "ר' יואל כהן", "Reb Yoel Kahn", 2, 1)], [],
            [new SeriesRow("s1", 8, "a / Tanya", "Tanya", [0, 1])]);
        server.Files["https://a.test/x/1.mp3"] = Enumerable.Repeat((byte)1, 5000).ToArray();
        server.Files["https://a.test/x/2.mp3"] = Enumerable.Repeat((byte)2, 7000).ToArray();
        server.Files["https://b.test/y/3.m4a"] = Enumerable.Repeat((byte)3, 3000).ToArray();

        var root = Directory.CreateTempSubdirectory();
        try
        {
            var items = DownloadPlanner.Items(catalog, [0, 1, 2]);
            Assert.Equal(["https://a.test/x/1.mp3", "https://b.test/y/3.m4a", "https://a.test/x/2.mp3"], items.Select(i => i.Url));
            var plan = LocalFiles.Plan(root.FullName, items);
            using var http = new HttpClient(server);
            var verified = VerifiedStore.Load(root.FullName);
            var runner = new DownloadRunner(new FileDownloader(http, verified, NullLog.Instance, new DownloadSettings { MaxPerHost = 2 }), NullLog.Instance);
            var result = await runner.RunAsync(plan, 4, new RunCounters(), TestContext.Current.CancellationToken);
            verified.Save();

            Assert.True(result.AllDone);
            Assert.Equal(3, result.Downloaded);
            Assert.Equal(7000, new FileInfo(Path.Combine(root.FullName, "Reb Yoel Kahn", "Tanya", "02 - פרק ב [12].mp3")).Length);
            Assert.True(File.Exists(Path.Combine(root.FullName, FileLayout.NoSpeaker, FileLayout.NoSeries, "Other [13].m4a")));

            // The sizes were learned from the server and remembered, so a second run asks the server for nothing.
            var requests = server.Requests;
            var check = LocalFiles.Check(LocalFiles.Plan(root.FullName, items), VerifiedStore.Load(root.FullName));
            Assert.Equal(3, check.Complete.Files);
            var again = new DownloadRunner(new FileDownloader(http, VerifiedStore.Load(root.FullName), NullLog.Instance), NullLog.Instance);
            var second = await again.RunAsync(plan, 4, new RunCounters(), TestContext.Current.CancellationToken);
            Assert.Equal(3, second.AlreadyComplete);
            Assert.Equal(requests, server.Requests);
        }
        finally
        {
            root.Delete(true);
        }
    }

    private sealed class Server : HttpMessageHandler
    {
        private int _requests;
        public Dictionary<string, byte[]> Files { get; } = new(StringComparer.Ordinal);
        public int Requests => Volatile.Read(ref _requests);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref _requests);
            if (!Files.TryGetValue(request.RequestUri!.AbsoluteUri, out var body))
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));
            var from = request.Headers.Range?.Ranges.FirstOrDefault()?.From ?? 0;
            var res = new HttpResponseMessage(from > 0 ? HttpStatusCode.PartialContent : HttpStatusCode.OK)
            {
                Content = new ByteArrayContent(body[(int)from..]),
            };
            if (from > 0) res.Content.Headers.ContentRange = new System.Net.Http.Headers.ContentRangeHeaderValue(from, body.Length - 1, body.Length);
            return Task.FromResult(res);
        }
    }
}
