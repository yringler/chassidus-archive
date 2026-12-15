using Avalonia;
using Avalonia.Controls.ApplicationLifetimes;
using Avalonia.Markup.Xaml;
using Chassidus.Downloader.App.ViewModels;
using Chassidus.Downloader.App.Views;

namespace Chassidus.Downloader.App;

public partial class App : Application
{
    public override void Initialize() => AvaloniaXamlLoader.Load(this);

    public override void OnFrameworkInitializationCompleted()
    {
        if (ApplicationLifetime is IClassicDesktopStyleApplicationLifetime desktop)
        {
            var vm = new MainViewModel(AppSettings.Load());
            var window = new MainWindow { DataContext = vm };
            vm.Folders = new FolderPicker(window);
            desktop.MainWindow = window;
            desktop.ShutdownRequested += (_, _) => vm.Shutdown();
            _ = vm.LoadAsync();
        }
        base.OnFrameworkInitializationCompleted();
    }
}
