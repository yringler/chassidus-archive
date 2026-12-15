using System.Text.Json;
using System.Text.Json.Serialization;

namespace Chassidus.Downloader.App;

/// <summary>What the app remembers between runs, in the user's app-data folder.</summary>
public sealed class AppSettings
{
    public string? Folder { get; set; }
    public int Parallel { get; set; } = 4;

    public static string AppDataFolder =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolderOption.Create), "ChassidusDownloader");

    public static string CacheFolder => Path.Combine(AppDataFolder, "catalog");

    private static string FilePath => Path.Combine(AppDataFolder, "settings.json");

    public static AppSettings Load()
    {
        try
        {
            return File.Exists(FilePath)
                ? JsonSerializer.Deserialize(File.ReadAllText(FilePath), SettingsJson.Default.AppSettings) ?? new AppSettings()
                : new AppSettings();
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            return new AppSettings();
        }
    }

    public void Save()
    {
        try
        {
            Directory.CreateDirectory(AppDataFolder);
            File.WriteAllText(FilePath, JsonSerializer.Serialize(this, SettingsJson.Default.AppSettings));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            // Not remembering the folder is not worth bothering anyone about.
        }
    }
}

[JsonSerializable(typeof(AppSettings))]
internal sealed partial class SettingsJson : JsonSerializerContext;
