# Ders Defteri

Windows’ta Node.js 24 ile çalışan yerel özel ders takip uygulaması. Kurulu projede başlatmak için proje klasöründe `npm run dev` çalıştırın ve http://localhost:3000 adresini açın. Yeni bir bilgisayarda önce `npm ci` çalıştırın. Çalışma sırasında internet bağlantısı gerekmez.

SQLite dosyası `data/dersler.db` konumundadır. İlk açılışta tablolar ve örnek öğrenciler oluşturulur. `npm run seed` aynı örnekleri tekrar eklemez. `npm test` geçici bellek veritabanında API akışlarını sınar. `npm run build` arayüzü derler.

Tamamlanan tekil dersler kayıttaki ücretle borç oluşturur. Paket tahsilatında girilen ders sayısı kredi ekler. Paket dersleri tamamlandığında bir kredi kullanılır. Paket dersinin hakedişi, planlama sırasındaki paket ücretinin paket ders sayısına bölünmesiyle hesaplanır. Öğrenci tarifesini değiştirmek geçmiş kayıtların ücretini değiştirmez.

Raporlar ve Yedekleme ekranından tüm kayıtları JSON olarak indirebilirsiniz. Geri yükleme mevcut kayıtları seçilen yedekle değiştirir. Rapor ve makbuzları PDF olarak saklamak için yazdırma penceresinde PDF seçeneğini kullanın.

