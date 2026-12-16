using Downloads.Engine;

namespace Chassidus.Downloader.Catalog;

/// <summary>Turns the chosen recordings into the engine's download list.</summary>
public static class DownloadPlanner
{
    /// <summary>Recordings the archive's audio policy lets people download, with their file paths.</summary>
    public static IReadOnlyList<DownloadItem> Items(ArchiveCatalog catalog, IEnumerable<int> ordinals)
    {
        var items = new List<DownloadItem>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var o in ordinals)
        {
            var r = catalog.Get(o);
            if (!r.Downloadable || r.AudioUrl is null) continue;
            var path = FileLayout.RelativePath(r);
            if (path is null || SafePath.Problem(path) is not null || !seen.Add(path)) continue;
            items.Add(new DownloadItem(r.AudioUrl, null, null, path));
        }
        return Interleave(items);
    }

    /// <summary>
    /// Alternates hosts so that, with <see cref="DownloadSettings.MaxPerHost"/>, files from one host waiting for a slot
    /// do not hold every run slot while another host sits idle. Order within a host is kept.
    /// </summary>
    public static IReadOnlyList<DownloadItem> Interleave(IReadOnlyList<DownloadItem> items)
    {
        var queues = items
            .GroupBy(i => Uri.TryCreate(i.Url, UriKind.Absolute, out var u) ? u.Host : "", StringComparer.OrdinalIgnoreCase)
            .Select(g => new Queue<DownloadItem>(g))
            .ToList();
        var result = new List<DownloadItem>(items.Count);
        while (queues.Count > 0)
        {
            for (var i = 0; i < queues.Count; i++)
            {
                result.Add(queues[i].Dequeue());
                if (queues[i].Count == 0) queues.RemoveAt(i--);
            }
        }
        return result;
    }
}
