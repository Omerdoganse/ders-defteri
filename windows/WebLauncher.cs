using System.Diagnostics;
using System.Net.Http;
using System.Text.Json;

namespace OzelDersTakip;

static class WebLauncher
{
    private const string Address = "http://127.0.0.1:3000";

    public static async Task OpenAsync()
    {
        using var client = new HttpClient(new HttpClientHandler { UseProxy = false })
            { Timeout = TimeSpan.FromSeconds(2) };
        if (!await IsReady(client))
        {
            string location = Path.Combine(AppContext.BaseDirectory, "proje-konumu.txt");
            string project = File.ReadAllText(location).Trim();
            string entry = Path.Combine(project, "server", "start.js");
            if (!File.Exists(entry))
                throw new IOException("Ders Defteri proje klasörü bulunamadı: " + project);
            // setup.exe, Node.js'i başlatıcının yanına koyar.
            string bundled = Path.Combine(AppContext.BaseDirectory, "node.exe");
            var start = new ProcessStartInfo(File.Exists(bundled) ? bundled : "node.exe")
            {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = project
            };
            start.ArgumentList.Add(entry);
            start.Environment["PORT"] = "3000";
            start.Environment["DERS_OTO_KAPAT"] = "90";
            using var server = StartServer(start);
            bool ready = false;
            for (int attempt = 0; attempt < 60; attempt++)
            {
                if (await IsReady(client)) { ready = true; break; }
                if (server?.HasExited == true) break;
                await Task.Delay(300);
            }
            if (!ready) throw new IOException("Ders Defteri 3000 numaralı portta başlatılamadı. Node.js kurulumunu ve portun kullanımda olup olmadığını kontrol edin.");
        }

        var edge = new[] { Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles }
            .Select(folder => Path.Combine(Environment.GetFolderPath(folder), "Microsoft", "Edge", "Application", "msedge.exe"))
            .FirstOrDefault(File.Exists);
        if (edge is null)
            Process.Start(new ProcessStartInfo(Address) { UseShellExecute = true });
        else
        {
            var window = new ProcessStartInfo(edge) { UseShellExecute = false };
            window.ArgumentList.Add("--app=" + Address);
            Process.Start(window);
        }
    }

    private static Process? StartServer(ProcessStartInfo start)
    {
        try { return Process.Start(start); }
        catch (System.ComponentModel.Win32Exception error)
        {
            throw new IOException("Node.js bulunamadı. nodejs.org adresinden Node.js 24 sürümünü kurup yeniden deneyin.", error);
        }
    }

    private static async Task<bool> IsReady(HttpClient client)
    {
        try
        {
            using var data = JsonDocument.Parse(await client.GetStringAsync(Address + "/api/admin/session"));
            var root = data.RootElement;
            return root.ValueKind == JsonValueKind.Object && root.TryGetProperty("authenticated", out _)
                && root.TryGetProperty("configured", out _) && root.TryGetProperty("role", out _);
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException or JsonException)
        {
            return false;
        }
    }
}
