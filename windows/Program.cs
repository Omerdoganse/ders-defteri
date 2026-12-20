namespace OzelDersTakip;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        var culture = System.Globalization.CultureInfo.GetCultureInfo("tr-TR");
        System.Globalization.CultureInfo.CurrentCulture = culture;
        System.Globalization.CultureInfo.CurrentUICulture = culture;
        ApplicationConfiguration.Initialize();
        if (!args.Contains("--klasik"))
        {
            try { WebLauncher.OpenAsync().GetAwaiter().GetResult(); }
            catch (Exception error)
            {
                MessageBox.Show(error.Message, "Ders Defteri", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            return;
        }
        using var instance = new Mutex(true, @"Local\OzelDersTakip", out bool firstInstance);
        if (!firstInstance)
        {
            MessageBox.Show("Özel Ders Takip zaten açık.", "Özel Ders Takip");
            return;
        }

        string folder = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "OzelDersTakip");
        try
        {
            Application.Run(new MainForm(new LocalStore(folder)));
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException
            or System.Text.Json.JsonException)
        {
            MessageBox.Show($"Kayıtlar açılamadı.\n\n{error.Message}", "Özel Ders Takip",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
