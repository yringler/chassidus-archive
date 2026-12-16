using Avalonia;
using Avalonia.Headless;
using Avalonia.Headless.XUnit;
using Avalonia.Threading;
using Chassidus.Downloader.App;
using Chassidus.Downloader.App.ViewModels;
using Chassidus.Downloader.App.Views;

[assembly: AvaloniaTestApplication(typeof(Chassidus.Downloader.Tests.TestApp))]

namespace Chassidus.Downloader.Tests;

public static class TestApp
{
    public static AppBuilder BuildAvaloniaApp() =>
        AppBuilder.Configure<App.App>().UseSkia().UseHeadless(new AvaloniaHeadlessPlatformOptions { UseHeadlessDrawing = false }).WithInterFont();
}

/// <summary>
/// The real window and view model over the real data build (skipped without one). Set SCREENSHOT_DIR to save
/// what the window shows.
/// </summary>
public class UiTests
{
    [AvaloniaFact]
    public async Task Browse_pick_and_choose_in_the_real_window()
    {
        Assert.SkipUnless(File.Exists(Path.Combine(Paths.RealData, "manifest.json")), "No local data build (npm run build:data in sites/).");
        AppOptions.Parse(["--data", Paths.RealData]);
        using var vm = new MainViewModel(new AppSettings { Folder = Path.Combine(Path.GetTempPath(), "chassidus-ui-test") });
        var window = new MainWindow { DataContext = vm, Width = 1360, Height = 840 };
        window.Show();
        await vm.LoadAsync();
        Assert.Null(vm.LoadError);
        Assert.True(vm.IsReady);
        Assert.Contains(vm.Browse, n => n.Title.StartsWith("Seforim", StringComparison.Ordinal));
        Assert.False(vm.CanSelectAll); // the whole archive: no "tick all"

        // Seforim › The Alter Rebbe › Tanya, then Reb Yoel Kahn.
        var tanya = vm.Browse[0].Children.SelectMany(r => r.Children).First(n => n.Title == "Tanya");
        vm.SelectedNode = tanya;
        await Settle(vm);
        var all = vm.Results.Count;
        Assert.True(all > 100);
        vm.SelectedSpeaker = vm.Speakers.First(s => s.Row.Id == 8);
        await Settle(vm);
        Assert.InRange(vm.Results.Count, 1, all - 1);
        Assert.All(vm.Results, r => Assert.Equal("Reb Yoel Kahn", r.Speaker));
        Assert.True(vm.SeriesChoices.Count > 1);

        // Typing in the speaker box (which rebuilds the list and clears its selection) keeps the speaker filter.
        var withSpeaker = vm.Results.Count;
        vm.SpeakerFilter = "gur";
        await Settle(vm);
        Assert.Equal(8, vm.ChosenSpeaker?.Row.Id);
        Assert.Equal(withSpeaker, vm.Results.Count);
        vm.SpeakerFilter = "";
        await Settle(vm);
        Assert.Equal(8, vm.SelectedSpeaker?.Row.Id);

        vm.SelectedSeries = vm.SeriesChoices[1];
        await Settle(vm);
        Assert.True(vm.CanSelectAll);
        vm.SelectAllShownCommand.Execute(null);
        Assert.Equal(vm.Results.Count(r => r.CanDownload), vm.Chosen.Count);
        Assert.True(vm.StartCommand.CanExecute(null));

        // Choices survive a new search, and the same row object shows the tick.
        var first = vm.Chosen[0];
        vm.SearchText = "zzzz-nothing";
        await Task.Delay(400, TestContext.Current.CancellationToken);
        await Settle(vm);
        Assert.Empty(vm.Results);
        Assert.Contains(first, vm.Chosen);
        vm.SearchText = "";
        await Task.Delay(400, TestContext.Current.CancellationToken);
        await Settle(vm);

        Save(window, "downloader.png");
        vm.ClearFiltersCommand.Execute(null);
        await Settle(vm);
        Save(window, "downloader-start.png");
        vm.ClearChosenCommand.Execute(null);
        Assert.Empty(vm.Chosen);
    }

    private static async Task Settle(MainViewModel vm)
    {
        for (var i = 0; i < 20; i++)
        {
            await Task.Delay(50);
            Dispatcher.UIThread.RunJobs();
        }
        _ = vm;
    }

    private static void Save(MainWindow window, string name)
    {
        if (Environment.GetEnvironmentVariable("SCREENSHOT_DIR") is not { Length: > 0 } dir) return;
        Dispatcher.UIThread.RunJobs();
        AvaloniaHeadlessPlatform.ForceRenderTimerTick();
        using var file = File.Create(Path.Combine(dir, name));
        window.CaptureRenderedFrame()?.Save(file, new Avalonia.Media.Imaging.PngBitmapEncoderOptions());
    }
}
