using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Ders Defteri Kurulumu")]
[assembly: AssemblyProduct("Ders Defteri")]
[assembly: AssemblyVersion("2.1.1.0")]

// Aynı kaynak iki kez derlenir: içinde paket.zip varsa setup.exe, yoksa kaldir.exe olur.
// .NET Framework 4 her Windows 10/11'de hazır geldiği için kurulum ek program istemez.
static class Kurulum
{
    public const string Ad = "Ders Defteri";
    const string Liste = "kurulu-dosyalar.txt";
    const string Baslatici = "DersDefteri.Masaustu.exe";
    const string Anahtar = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\DersDefteri";

    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool sessiz = args.Contains("/sessiz"), kaldir = !PaketVar();
        try
        {
            if (kaldir) return Kaldir(args, sessiz);
            if (!sessiz) { Application.Run(new Sihirbaz()); return 0; }
            Kur(Deger(args, "/klasor=") ?? VarsayilanKlasor(), !args.Contains("/kisayolsuz"), null);
            return 0;
        }
        catch (Exception hata)
        {
            if (sessiz) Console.Error.WriteLine(hata.Message);
            else MessageBox.Show(hata.Message, Ad, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    static bool PaketVar()
    {
        return Assembly.GetExecutingAssembly().GetManifestResourceInfo("paket.zip") != null;
    }

    static string Deger(string[] args, string ad)
    {
        var bulunan = args.FirstOrDefault(a => a.StartsWith(ad));
        return bulunan == null ? null : bulunan.Substring(ad.Length);
    }

    public static string VarsayilanKlasor()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Ad);
    }

    static string Tam(string klasor) { return Path.GetFullPath(klasor).TrimEnd('\\'); }

    static string Icinde(string kok, string yol)
    {
        string tam = Path.GetFullPath(Path.Combine(kok, yol));
        if (!tam.StartsWith(kok + "\\", StringComparison.OrdinalIgnoreCase)) throw new IOException("Geçersiz dosya yolu: " + yol);
        return tam;
    }

    public static void Kur(string klasor, bool kisayol, Action<int> ilerleme)
    {
        if (!Environment.Is64BitOperatingSystem) throw new IOException("Ders Defteri 64 bit Windows gerektirir.");
        string hedef = Tam(klasor), liste = Path.Combine(hedef, Liste);
        if (Directory.Exists(hedef) && Directory.EnumerateFileSystemEntries(hedef).Any())
        {
            // İçinde başka dosyalar olan bir klasöre dokunma, yalnızca eski kurulumu yenile.
            if (!File.Exists(liste)) throw new IOException("Seçilen klasör boş değil. Başka bir klasör seçin:\n" + hedef);
            Durdur(hedef);
            Sil(hedef);
        }
        Directory.CreateDirectory(hedef);
        using (var kaynak = Assembly.GetExecutingAssembly().GetManifestResourceStream("paket.zip"))
        using (var zip = new ZipArchive(kaynak, ZipArchiveMode.Read))
        {
            var dosyalar = zip.Entries.Where(e => e.Name.Length > 0).ToList();
            // Liste önce yazılır: kurulum yarıda kalırsa aynı klasöre yeniden kurulabilir.
            File.WriteAllLines(liste, dosyalar.Select(e => e.FullName.Replace('/', '\\')).Concat(new[] { "proje-konumu.txt" }));
            long toplam = Math.Max(1, dosyalar.Sum(e => e.Length)), biten = 0;
            foreach (var dosya in dosyalar)
            {
                string yol = Icinde(hedef, dosya.FullName);
                Directory.CreateDirectory(Path.GetDirectoryName(yol));
                dosya.ExtractToFile(yol, true);
                biten += dosya.Length;
                if (ilerleme != null) ilerleme((int)(biten * 100 / toplam));
            }
        }
        File.WriteAllText(Path.Combine(hedef, "proje-konumu.txt"), Path.Combine(hedef, "uygulama"), new UTF8Encoding(false));
        if (!kisayol) return;
        foreach (string yol in Kisayollar()) KisayolYaz(yol, hedef);
        using (var k = Registry.CurrentUser.CreateSubKey(Anahtar))
        {
            k.SetValue("DisplayName", Ad);
            k.SetValue("DisplayVersion", "2.1.1");
            k.SetValue("InstallLocation", hedef);
            k.SetValue("DisplayIcon", Path.Combine(hedef, "kaldir.exe"));
            k.SetValue("UninstallString", "\"" + Path.Combine(hedef, "kaldir.exe") + "\"");
            k.SetValue("NoModify", 1);
            k.SetValue("NoRepair", 1);
        }
    }

    public static void Ac(string klasor)
    {
        Process.Start(new ProcessStartInfo(Path.Combine(Tam(klasor), Baslatici)) { UseShellExecute = false, WorkingDirectory = Tam(klasor) });
    }

    static string[] Kisayollar()
    {
        return new[] { Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.Programs }
            .Select(k => Path.Combine(Environment.GetFolderPath(k), Ad + ".lnk")).ToArray();
    }

    static dynamic Kisayol(string yol)
    {
        dynamic kabuk = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        return kabuk.CreateShortcut(yol);
    }

    static void KisayolYaz(string yol, string hedef)
    {
        dynamic k = Kisayol(yol);
        // Çalışan başka bir kopyayı açan kısayolun üzerine yazma.
        string eski = File.Exists(yol) ? (string)k.TargetPath : "";
        if (File.Exists(eski) && !eski.StartsWith(hedef + "\\", StringComparison.OrdinalIgnoreCase)) return;
        k.TargetPath = Path.Combine(hedef, Baslatici);
        k.WorkingDirectory = hedef;
        k.IconLocation = Path.Combine(hedef, "kaldir.exe") + ",0";
        k.Save();
    }

    static void Durdur(string hedef)
    {
        foreach (string ad in new[] { "node", "DersDefteri.Masaustu" })
            foreach (var surec in Process.GetProcessesByName(ad))
            {
                try
                {
                    // Yalnızca bu kurulumun süreçleri; bilgisayardaki diğer Node.js programlarına dokunma.
                    if (!surec.MainModule.FileName.StartsWith(hedef + "\\", StringComparison.OrdinalIgnoreCase)) continue;
                    surec.Kill();
                    surec.WaitForExit(5000);
                }
                catch (System.ComponentModel.Win32Exception) { }
                catch (InvalidOperationException) { }
            }
    }

    // Yalnızca kurulumun yazdığı dosyaları siler, klasöre sonradan konanlar kalır.
    static void Sil(string hedef)
    {
        string liste = Path.Combine(hedef, Liste);
        var yollar = File.ReadAllLines(liste).Where(s => s.Trim().Length > 0).Select(s => Icinde(hedef, s)).ToList();
        foreach (string yol in yollar) if (File.Exists(yol)) File.Delete(yol);
        var klasorler = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (string yol in yollar)
            for (string k = Path.GetDirectoryName(yol); k.Length > hedef.Length; k = Path.GetDirectoryName(k)) klasorler.Add(k);
        foreach (string k in klasorler.OrderByDescending(k => k.Length))
            if (Directory.Exists(k) && !Directory.EnumerateFileSystemEntries(k).Any()) Directory.Delete(k);
        File.Delete(liste);
        if (!Directory.EnumerateFileSystemEntries(hedef).Any()) Directory.Delete(hedef);
    }

    static int Kaldir(string[] args, bool sessiz)
    {
        string hedef = Deger(args, "/hedef="), ben = Application.ExecutablePath;
        if (hedef == null)
        {
            hedef = Path.GetDirectoryName(ben);
            if (!File.Exists(Path.Combine(hedef, Liste))) throw new IOException("Kurulum bilgisi bulunamadı: " + hedef);
            if (!sessiz && MessageBox.Show("Ders Defteri bu bilgisayardan kaldırılsın mı?\n\nAçıksa kapatılır. Ders, öğrenci ve ödeme kayıtlarınız silinmez.",
                Ad, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 0;
            // Çalışan program kendini silemez; geçici kopya işi tamamlar.
            string kopya = Path.Combine(Path.GetTempPath(), "DersDefteri-kaldir-" + Guid.NewGuid().ToString("N") + ".exe");
            File.Copy(ben, kopya);
            Process.Start(new ProcessStartInfo(kopya, "\"/hedef=" + hedef + "\" /bekle=" + Process.GetCurrentProcess().Id + (sessiz ? " /sessiz" : "")) { UseShellExecute = false });
            return 0;
        }
        hedef = Tam(hedef);
        int bekle;
        if (int.TryParse(Deger(args, "/bekle="), out bekle))
            try { Process.GetProcessById(bekle).WaitForExit(10000); } catch (ArgumentException) { }
        if (!File.Exists(Path.Combine(hedef, Liste))) throw new IOException("Kurulum bilgisi bulunamadı: " + hedef);
        Durdur(hedef);
        Sil(hedef);
        foreach (string yol in Kisayollar())
            if (File.Exists(yol) && ((string)Kisayol(yol).TargetPath).StartsWith(hedef + "\\", StringComparison.OrdinalIgnoreCase)) File.Delete(yol);
        bool bizim;
        using (var k = Registry.CurrentUser.OpenSubKey(Anahtar))
            bizim = k != null && string.Equals(k.GetValue("InstallLocation") as string, hedef, StringComparison.OrdinalIgnoreCase);
        if (bizim) Registry.CurrentUser.DeleteSubKey(Anahtar, false);
        if (!sessiz) MessageBox.Show("Ders Defteri kaldırıldı.\n\nKayıtlarınız kullanıcı klasörünüzdeki DersDefteri klasöründe duruyor.", Ad, MessageBoxButtons.OK, MessageBoxIcon.Information);
        return 0;
    }
}

class Sihirbaz : Form
{
    static readonly Color Krem = Color.FromArgb(251, 247, 238), Koyu = Color.FromArgb(71, 67, 41), Pembe = Color.FromArgb(252, 117, 180);
    readonly Panel icerik = new Panel { Location = new Point(190, 0), Size = new Size(450, 340) };
    readonly Button geri = Dugme("Geri", 330), ileri = Dugme("İleri", 430), vazgec = Dugme("Vazgeç", 530);
    readonly TextBox klasor = new TextBox { Location = new Point(28, 132), Width = 300 };
    readonly CheckBox kisayol = new CheckBox { Text = "Masaüstüne ve Başlat menüsüne kısayol koy", Checked = true, AutoSize = true, Location = new Point(28, 182) };
    readonly CheckBox ac = new CheckBox { Text = "Ders Defteri'ni şimdi aç", Checked = true, AutoSize = true, Location = new Point(28, 190) };
    readonly ProgressBar cubuk = new ProgressBar { Location = new Point(28, 140), Size = new Size(394, 22) };
    public int Adim;
    bool kuruluyor;

    public Sihirbaz()
    {
        SuspendLayout();
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        Font = new Font("Segoe UI", 9.75f);
        Text = "Ders Defteri Kurulumu";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ClientSize = new Size(640, 400);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Krem;
        ForeColor = Color.FromArgb(47, 44, 27);
        var yan = new Panel { Size = new Size(190, 340), BackColor = Koyu };
        yan.Controls.Add(new Label { Text = "Ders\nDefteri", Font = new Font("Segoe UI", 24, FontStyle.Bold), ForeColor = Krem, Location = new Point(18, 24), Size = new Size(168, 100) });
        yan.Controls.Add(new Panel { BackColor = Pembe, Location = new Point(24, 132), Size = new Size(56, 5) });
        yan.Controls.Add(new Label { Text = "Özel ders takip\nuygulaması", ForeColor = Krem, Location = new Point(20, 150), Size = new Size(160, 50) });
        var alt = new Panel { Location = new Point(0, 340), Size = new Size(640, 60), BackColor = Color.FromArgb(239, 231, 214) };
        alt.Controls.AddRange(new Control[] { geri, ileri, vazgec });
        Controls.AddRange(new Control[] { yan, icerik, alt });
        ileri.BackColor = Koyu;
        ileri.ForeColor = Krem;
        klasor.Text = Kurulum.VarsayilanKlasor();
        geri.Click += delegate { Goster(Adim - 1); };
        ileri.Click += Ilerle;
        vazgec.Click += delegate { Close(); };
        AcceptButton = ileri;
        Goster(0);
        ResumeLayout(true);
    }

    static Button Dugme(string yazi, int x)
    {
        return new Button { Text = yazi, Location = new Point(x, 14), Size = new Size(92, 32), FlatStyle = FlatStyle.Flat };
    }

    void Ekle(string baslik, string metin, params Control[] digerleri)
    {
        float k = icerik.Width / 450f;
        icerik.Controls.Clear();
        icerik.Controls.Add(new Label { Text = baslik, Font = new Font("Segoe UI", 16, FontStyle.Bold), Location = new Point((int)(24 * k), (int)(24 * k)), Size = new Size((int)(410 * k), (int)(38 * k)) });
        icerik.Controls.Add(new Label { Text = metin, Location = new Point((int)(26 * k), (int)(70 * k)), Size = new Size((int)(400 * k), (int)((digerleri.Length > 0 ? 58 : 240) * k)) });
        icerik.Controls.AddRange(digerleri);
    }

    void Goster(int adim)
    {
        Adim = adim;
        geri.Visible = adim == 1;
        vazgec.Visible = adim < 2;
        ileri.Enabled = adim != 2;
        ileri.Text = adim == 1 ? "Kur" : adim == 3 ? "Bitir" : "İleri";
        if (adim == 0)
            Ekle("Kuruluma hoş geldiniz", "Bu sihirbaz Ders Defteri'ni bilgisayarınıza kurar.\n\nGereken her şey bu dosyanın içindedir. Node.js, .NET ya da internet bağlantısı gerekmez. Yönetici izni istenmez.\n\nEski kayıtlarınız varsa korunur.\n\nBu bir prototiptir. DevExpress bileşenleri deneme sürümüdür.");
        else if (adim == 1)
        {
            float k = icerik.Width / 450f;
            var gozat = new Button { Text = "Gözat...", Location = new Point((int)(336 * k), klasor.Top - 2), Size = new Size((int)(86 * k), klasor.Height + 4), FlatStyle = FlatStyle.Flat };
            gozat.Click += delegate
            {
                using (var sec = new FolderBrowserDialog { Description = "Ders Defteri klasörünün konacağı yeri seçin" })
                    if (sec.ShowDialog(this) == DialogResult.OK) klasor.Text = Path.Combine(sec.SelectedPath, Kurulum.Ad);
            };
            Ekle("Nereye kurulsun?", "Yaklaşık 300 MB boş alan gerekir. Bu klasörde Ders Defteri zaten varsa kapatılıp yenilenir.", klasor, gozat, kisayol);
        }
        else if (adim == 2) Ekle("Kuruluyor", "Dosyalar kopyalanıyor. Bu işlem bir iki dakika sürebilir.", cubuk);
        else Ekle("Kurulum tamamlandı", "Ders Defteri hazır. İlk açılışta giriş ekranındaki \"Yeni öğretmen kaydı\" ile hesabınızı oluşturun.", ac);
    }

    async void Ilerle(object gonderen, EventArgs olay)
    {
        if (Adim == 0) { Goster(1); return; }
        if (Adim == 3)
        {
            try { if (ac.Checked) Kurulum.Ac(klasor.Text); }
            catch (Exception hata) { MessageBox.Show(this, hata.Message, Kurulum.Ad, MessageBoxButtons.OK, MessageBoxIcon.Error); }
            Close();
            return;
        }
        string hedef = klasor.Text;
        bool simge = kisayol.Checked;
        cubuk.Value = 0;
        Goster(2);
        kuruluyor = true;
        var bildir = new Progress<int>(y => cubuk.Value = Math.Min(100, y));
        try
        {
            await Task.Run(() => Kurulum.Kur(hedef, simge, y => ((IProgress<int>)bildir).Report(y)));
            kuruluyor = false;
            Goster(3);
        }
        catch (Exception hata)
        {
            kuruluyor = false;
            MessageBox.Show(this, "Kurulum tamamlanamadı.\n\n" + hata.Message, Kurulum.Ad, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Goster(1);
        }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        // Dosyalar kopyalanırken pencere kapanmasın.
        if (kuruluyor && e.CloseReason == CloseReason.UserClosing) e.Cancel = true;
        base.OnFormClosing(e);
    }
}
