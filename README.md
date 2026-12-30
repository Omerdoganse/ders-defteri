# Ders Defteri

Windows’ta Node.js 24 ile çalışan yerel özel ders takip uygulaması. Kurulu projede başlatmak için proje klasöründe `npm run dev` çalıştırın ve http://localhost:3000 adresini açın. Yeni bir bilgisayarda önce `npm ci` çalıştırın. Çalışma sırasında internet bağlantısı gerekmez.

Kayıtlar kullanıcı klasörünüzdeki `DersDefteri\dersler.db` dosyasındadır (`%USERPROFILE%\DersDefteri`). Proje klasörünü taşımak veya silmek kayıtları etkilemez. Başka bir dosya kullanmak için `DERS_DB` ortam değişkenini ayarlayın. Dosya yoksa ilk açılışta tablolar ve örnek öğrenciler oluşturulur. `npm run seed` aynı örnekleri tekrar eklemez. `npm test` geçici bellek veritabanında API akışlarını sınar. `npm run build` arayüzü derler.

Tamamlanan tekil dersler kayıttaki ücretle borç oluşturur. Paket tahsilatında girilen ders sayısı kredi ekler. Paket dersleri tamamlandığında bir kredi kullanılır. Paket dersinin hakedişi, paket ücretinin paket ders sayısına bölünmesiyle hesaplanır. Öğrencinin ücretini veya modelini değiştirince tamamlanmamış dersler yeni tarifeye geçer, tamamlanan dersler değişmez. Tek bir dersin ücretini o dersi düzenleyerek değiştirebilirsiniz. Pasife alınan öğrencinin bugünden itibaren planlı dersleri iptal edilir ve saatleri boşalır.

Raporlar ve Yedekleme ekranında öğrenci ve dönem seçimi, arama metni ve sütun filtreleri birlikte uygulanır. CSV ve yazdırılabilir döküm tüm sayfalardaki eşleşmeleri içerir. Arama sonucunda kayıt kalmadığında dışa aktarma kapatılır. Bir veliye göndermeden önce öğrenci adını ve kayıt sayısını kontrol edin. Rapor ve makbuzları PDF olarak saklamak için yazdırma penceresinde PDF seçeneğini kullanın.

Yedek indir düğmesi, raporda uygulanan filtrelerden bağımsız olarak öğretmenin defterini ve eklerini tek bir JSON dosyasına kaydeder. Dosyayı güvenli bir yerde tutun. Geri yükleme mevcut kayıtları seçilen yedekle değiştirir. Büyük dosyalar geçici SQLite alanında parça parça işlenir. Diskte boş alan bırakın ve işlem tamamlanana kadar uygulamayı açık tutun. Geçersiz bir kayıt varsa işlem geri alınır. Büyük dosya testini çalıştırmak için PowerShell'de `$env:DERS_LARGE_BACKUP_TEST='1'` ayarından sonra `node --max-old-space-size=128 --test test/backup.test.js` komutunu kullanabilirsiniz.

Windows başlatıcısıyla hızlı açılış için kurulum ve kaynak güncellemelerinden sonra `npm run build` çalıştırın. Başlatıcı, güncel derleme varsa doğrudan bu dosyaları kullanır. Kaynaklar daha yeniyse veya derleme yoksa Vite devreye girer. Geliştirme için `npm run dev` her zaman Vite kullanır.


## Belgeler

- Proje raporu: [PDF](docs/NTP-Proje-Raporu.pdf), [Word](docs/NTP-Proje-Raporu.docx)
- Proje sunumu: [PDF](docs/NTP-Proje-Sunumu.pdf)
- Kullanım kılavuzu: [PDF](docs/Ders-Defteri-1.9-Resimli-Kullanim-Kilavuzu.pdf)


## Kurulum dosyası (setup.exe)

`npm run kurulum` komutu proje klasörünün yanındaki `Kurulum` klasörüne `setup.exe` dosyasını koyar. Kuran kişinin Node.js, .NET, internet ya da yönetici izni gerekmez. Uygulama kullanıcının kendi klasörüne kurulur, masaüstüne ve Başlat menüsüne kısayol konur. Windows ayarlarından kaldırılabilir. Kurmak, yenilemek ve kaldırmak `%USERPROFILE%\DersDefteri` içindeki kayıtlara dokunmaz.

Üretmek için Windows, Node.js 24, .NET 10 SDK ve `npm ci` ile kurulmuş paketler gerekir. Dosya imzasızdır, Windows ilk açılışta uyarı gösterebilir. DevExtreme deneme koşulları dağıtıma izin vermediği için `setup.exe` depoya konmaz.


## Öğretmenler ve öğrenci davetleri

Öğretmen kaydı için e-posta ve parola yeterlidir. Eski yönetici parolanız varsa ilk girişte kullanacağınız e-postayı bu parolayla birlikte girin. Yeni öğretmen kaydı ayrı, boş bir defter açar. E-posta yerel kullanıcı adıdır. Doğrulama e-postası gönderilmez.

İlk defter ve hesap dizini dersler.db içinde kalır. Ek öğretmenlerin verileri aynı dizinde öğretmen başına ayrı SQLite dosyalarında tutulur. JSON yedeği yalnızca oturum açmış öğretmenin kayıtlarını içerir. Yedekten dönüş davetleri ve öğrenci oturumlarını kaldırır.

1. Öğrencilerim → Öğrenci ekle ile profil oluşturun.
2. Öğrenci davet et bölümünde öğrenciyi seçip kod oluşturun. Kodu sadece ilgili öğrenciyle paylaşın. Kodu bilen kişi öğrencinin verilerini görebilir.
3. Öğrenci aynı bilgisayardaki Öğrenci sekmesinden kodla girer. Ayrı oturumlar için farklı tarayıcı profilleri kullanın. Ortak cihazda çıkış yapın.
4. Tarayıcı oturumu her açılışta 400 güne kadar yenilenir. Cihaz verilerini temizlemek veya çıkış yapmak hatırlamayı sonlandırır. Öğretmen kodu yenilerse, erişimi kaldırırsa ya da öğrenciyi pasife alırsa eski oturumlar iptal olur.

## Android 1.9.1

Bilgisayar ve telefon aynı güvenilir yerel ağda olmalıdır. Bilgisayardaki Yönetim Paneli → Android bağlantısı bölümünde Wi-Fi adresinizi seçin. Paylaşım tüm öğretmenler için aynı sunucuyu kullanır. Uygulama sunucusu yeniden başlatılırsa paylaşımı yeniden açın. 3443 numaralı bağlantı noktası kullanılır.

Öğrencilerim → Öğrenci davet et → Android davetini kopyala ile bağlantı bilgisini ve öğrenci kodunu birlikte paylaşın. Telefonda Kodla giriş yap alanına davetin tamamını yapıştırın. Uygulama cihazdaki öğrenci oturumunu tekrar açar. Ağ adresi değişirse yeni Android daveti gerekir.

Öğretmen telefonda Bilgisayara bağlan ile ağ bağlantı kodunu ve ardından e-posta ve parolasını kullanır. Bağlı modda bilgisayar açık olmalıdır. Açık ekranlar yaklaşık 5 saniyede bir yenilenir. Bağımsız çevrimdışı defter ayrıdır. Çoklu öğretmen ve davet sistemi bilgisayara bağlı modda çalışır.

APK oluşturmak için proje kökünde `npm run android:paket` çalıştırın. Komut arayüzü derler, paketi imzalar ve proje klasörünün yanına `DersDefteri-Android.apk` olarak koyar. Android SDK 35, JDK 21 ve `%USERPROFILE%\DersDefteri\android-imza` klasöründeki imza dosyaları gerekir. Telefondaki uygulama yalnızca aynı imzayla güncellenebilir, bu yüzden bu klasörü yedekleyin. `signing.xml` yalnızca onu oluşturan Windows hesabında açılır.

## DevExtreme

Takvim, tablolar, grafikler ve kayıt formları DevExpress'in DevExtreme React bileşenleriyle çizilir. Ortak ayarlar `src/devextreme.js`, renkler `src/devextreme.css`, tablolar `src/Grid.jsx`, grafikler `src/Plot.jsx`, öğrenci, ders, ödev ve tahsilat formları `src/RecordForm.jsx` içindedir.

DevExtreme ücretli bir üründür. Anahtar yokken 30 günlük değerlendirme koşulları geçerlidir ve ekranda deneme bildirimi görünür. Bu sürede uygulama ve APK başkalarına dağıtılamaz.

1. DevExpress hesabınızdan kişisel anahtarınızı indirin. Deneme sürümünün de kendi anahtarı vardır.
2. Anahtarı `%APPDATA%\DevExpress\DevExpress_License.txt` dosyasına kaydedin.
3. Proje kökünde `npm run lisans` çalıştırın. Komut `src/devextreme-license.js` dosyasını yeniler. Bu dosyayı depoya eklemeyin.

## Yapay zekâ ile günün planı (Gemini)

Genel Bakış ekranındaki **Bugün ne yapacağız?** kartı bugünün derslerini, bekleyen ödev teslimlerini ve süresi dolan ödevleri özetler. Gemini anahtarı eklenirse **Gemini ile planla** düğmesi çıkar ve bu kayıtlardan saat saat bir iş planı hazırlanır. Anahtar yoksa ya da internet kesikse uygulamanın geri kalanı aynı şekilde çalışır.

1. https://aistudio.google.com/apikey adresinde ücretsiz anahtar oluşturun.
2. Anahtarı `%USERPROFILE%\DersDefteri\gemini-anahtari.txt` dosyasına tek satır olarak kaydedin. Uygulamayı yeniden başlatmak gerekmez, sayfayı yenileyin.
3. Anahtarı kimseyle paylaşmayın ve depoya eklemeyin. Dosyayı silince özellik kapanır.

Kod `server/assistant.js` içindedir. İstek yalnızca düğmeye basınca ve sunucudan gönderilir. Öğrenci ve veli adları kodla değiştirilir. Telefon, not, mesaj, dosya ve ödeme bilgisi gönderilmez. Ders adı, son konu, puan, ödev başlığı ve tarihler gönderilir. Ücretsiz sürümde Google gönderilen metni ürünlerini geliştirmek için kullanabildiğinden ödev başlıklarına kişisel bilgi yazmayın.

Google'ın koşulları API'nin 18 yaşından küçüklerin kullanacağı ekranlarda çalıştırılmasına izin vermez. Bu yüzden Gemini yalnızca öğretmen ekranındadır. Öğrencinin **Bugün ne yapacağım?** kartı yapay zekâ kullanmadan doğrudan kayıtlardan hazırlanır. Varsayılan model `gemini-3.5-flash-lite` sürümüdür, `GEMINI_MODEL` ortam değişkeniyle değiştirilebilir.

## Şifresiz giriş (prototip)

Kayıt klasörüne (`%USERPROFILE%\DersDefteri`) `sifresiz-giris.txt` adlı boş bir dosya koyunca giriş ekranında Öğretmen, Öğrenci ve Sahip düğmeleri çıkar ve parola sorulmaz. Yalnızca bu bilgisayarda çalışır, telefon bağlantısında geçerli değildir. Bilgisayarı kullanan herkes kayıtları görebilir. Dosyayı silince parolalı giriş geri gelir.

## Sahip paneli

Öğretmen sekmesindeki e-posta ve parola sunucuda kontrol edilir. Sahip rolü normal öğretmen kaydından verilemez. İlk kurulumda yalnızca sunucuda node server/owner.js komutuna e-posta ve depo dışında özel bir dosya yolu verilir. Sahip hesabı bir kez oluşturulur. İlk girişten sonra geçici parolayı değiştirip dosyayı silin.

Sahip panelinde bu yerel sunucudaki öğretmenler ve toplam kullanım sayıları yer alır. Bir öğretmeni durdurmak öğretmenin ve öğrencilerinin oturumlarını kapatır. Yeniden etkinleştirmeden sonra öğrenciler mevcut davetleriyle tekrar giriş yapabilir.

## Program, mesaj ve vade

Öğrenci eklerken “Ders programına da ekle” seçeneği ile gün, saat, tekrar aralığı ve süre seçilir. Çakışma durumunda öğrenci ve dersler birlikte geri alınır. Karttaki özet ilk kaydedilen programı gösterir. Sonraki tarih değişiklikleri için Ders Programı ekranını kontrol edin.

Öğrencilerim ekranından kişiye özel mesaj gönderilir. Öğrenci bağlı uygulamayı açtığında mesajı alır. Aktif işareti yalnızca uygulama öndeyken yenilenir. Bağlantı kesildikten sonra yaklaşık 20 saniyede kaybolur. Web sürümünde ders bildirimleri için tarayıcı açık ve bildirim izni verilmiş olmalıdır. Bağlı Android uygulaması eşitlenen en yakın 40 ders için yerel hatırlatıcı planlar. Telefonun güç tasarrufu uyarıları geciktirebilir.

Ödemeler & Finans ekranında vade gelince Ödendi ile tahsilat ekleyin veya mevcut tahsilatı bağlayın. Ödenmedi tutarı değiştirmez. Tahsilatı silmek ilgili vadenin ödendi işaretini kaldırır.

Sahip panelinde aylık ders geliri, seçilen ayda tamamlanan derslerin kayıtlı ücretlerinden hesaplanır. Varsayılan pay %5’tir. Her dersin payı kuruşa yuvarlanır. Öğrenci tahsilatı ödeme tarihine göre ayrı gösterilir. E-postası tanımlanmamış eski defter aylık toplamlara katılmaz. Gerçek komisyon tahsilatı yapılmaz.

## Koçluk ve veli ekranları

- Öğretmen, Öğrencilerim → Öğrenci davet et bölümünden öğrenciyi seçip ayrı veli kodu oluşturabilir. Veli sekmesinde bu kodla giriş yapılır. Bağlı Android sürümünde tam Android veli daveti kullanılmalıdır. Veli yalnızca kendi çocuğunun gelişimini, deneme sonuçlarını, derslerini, ödevlerini ve ödeme özetini görür.
- Öğrenci koçluğu bölümünde öğrenci seçip Denemeler sekmesine sonuç girin. Sınav türüne göre 3 veya 4 yanlışın bir doğruyu götürmesini seçin. Gelişim raporu tamamlanan derslerden, puanlardan, denemelerden, ödevlerden ve okuma kayıtlarından oluşur. WhatsApp paylaşımı için veli telefonu gereklidir. Alıcı ve rapor onaylandıktan sonra WhatsApp açılır. Gönderme işlemi orada tamamlanır.
- Materyaller ve Mesajlar sekmelerinde en fazla 4 MB JPEG, PNG, WebP veya PDF paylaşabilirsiniz. Öğrenci Dosyalar sekmesinden ilgili ödevi seçerek teslim yapar. Öğretmen teslimi değerlendirebilir. Dosyalar ve mesajlar öğretmen yedeğine dahildir. Yedeği özel tutun.
- Bildirim merkezi profil fotoğrafını, branşı, toplu öğrenci duyurularını, gelen mesajları, destek ve şikâyetleri içerir.
- Öğrenci Bugün ekranında çalışma görevlerini işaretleyebilir. Pomodoro sayacı 25 dakika çalışma ve 5 dakika mola kullanır. Sayaç çalışırken oturumu ve sayfayı açık tutun. Çalışma serisi tamamlanmış görev, okunan sayfa veya bitirilen odak süresine göre hesaplanır. Profil ekranında sınav tarihini seçebilirsiniz.
- Sahip panelinde kayıt onayı isteğe bağlıdır. Açıldığında sonraki öğretmen kayıtları onay bekler. Öğretmen kartında seçilen aydan itibaren özel komisyon oranı ve bugünden itibaren ücretsiz deneme günleri belirlenebilir. Deneme günlerinde ders payı sıfırdır. Tarihsel oran değişiklikleri geçmiş özetleri de değiştirir. Altı aylık grafik ve önceki aya göre farklar yerel kayıtlara dayanır.

## Resimli kullanım kılavuzu ve Windows başlatıcısı

[78 sayfalık kullanım kılavuzu](docs/Ders-Defteri-1.9-Resimli-Kullanim-Kilavuzu.pdf) öğretmen, öğrenci, veli ve uygulama sahibi ekranlarını anlatır.

Windows başlatıcısını oluşturmak için Node.js bağımlılıklarını kurduktan sonra .NET 10 SDK ile proje kökünde PowerShell üzerinden şu komutları çalıştırın.

```powershell
dotnet build windows/OzelDersTakip.csproj -c Release
$hedef = "windows/bin/Release/net10.0-windows"
Set-Content "$hedef/proje-konumu.txt" -Value (Get-Location).Path -Encoding UTF8
Start-Process "$hedef/DersDefteri.Masaustu.exe"
```

Başlatıcı yerel sunucuyu 3000 numaralı bağlantı noktasında açar. Son pencere kapandıktan 90 saniye sonra sunucu da durur. Android bağlantısı açıksa çalışmaya devam eder. Projeyi başka bir klasöre taşırsanız konum dosyasını yeni proje kökünden tekrar oluşturun.
