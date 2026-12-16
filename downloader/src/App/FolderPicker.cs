using Avalonia.Controls;
using Avalonia.Platform.Storage;

namespace Chassidus.Downloader.App;

/// <summary>The view model's way to ask for a folder and open one, without knowing about windows.</summary>
public interface IFolderPicker
{
    Task<string?> PickAsync(string? start);
    Task OpenAsync(string folder);
}

internal sealed class FolderPicker(TopLevel top) : IFolderPicker
{
    public async Task<string?> PickAsync(string? start)
    {
        var options = new FolderPickerOpenOptions { Title = "Where should the shiurim be saved?", AllowMultiple = false };
        if (start is not null && Directory.Exists(start))
            options.SuggestedStartLocation = await top.StorageProvider.TryGetFolderFromPathAsync(start);
        var picked = await top.StorageProvider.OpenFolderPickerAsync(options);
        return picked.Count > 0 ? picked[0].TryGetLocalPath() : null;
    }

    public async Task OpenAsync(string folder)
    {
        if (await top.StorageProvider.TryGetFolderFromPathAsync(folder) is { } f)
            await top.Launcher.LaunchFileAsync(f);
    }
}
