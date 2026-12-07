# AI_LOG.md

## Tarih: 16.10.2026 – 07.12.2026

**Amaç:** HTML, CSS ve JavaScript kullanarak mobil uyumlu Kişisel Fitness ve Spor Rehberi web sitesi (**FitLife**) geliştirmek; projeyi VS Code üzerinden GitHub'a bağlayarak Issue ve Branch yönetimiyle arama, kategori filtreleme ve kullanıcı etkileşimi özellikleri eklemek.

**AI'a Sorduğum:** 
* **1. Aşama (16.10.2026):** Önlisans Bilgisayar Programcılığı öğrencisi olarak backend kullanmadan temel HTML, CSS ve JavaScript ile modern ve sunuma uygun bir Kişisel Fitness ve Spor Rehberi web sitesinin temel (MVP) yapısını nasıl kurgulayacağımı sordum.
* **2. Aşama (07.12.2026):** Mevcut FitLife projemi VS Code üzerinden GitHub hesabıma nasıl bağlayacağımı; en az 4 Issue (açıklama ve etiketleriyle) ve en az 2 farklı branch oluşturarak projeye arama, filtreleme ve yeni kullanıcı etkileşimi ekleyip GitHub'a nasıl push edeceğimi adım adım sordum.

**AI Önerisi:**
1. **Temel Proje Yapısı ve Arayüz (16.10.2026):** `index.html`, `style.css` ve `script.js` dosyalarıyla karanlık temalı, mobil uyumlu (responsive) bir arayüz önerildi. Sabit navigasyon menüsü, karşılama alanı (`hero`), temel antrenman kartları, beslenme bölümü, sayfa yenilenmesini önleyen (`preventDefault`) iletişim formu ve alt bilgi (`footer`) yapısı oluşturuldu.
2. **GitHub Entegrasyonu ve Issue Planlaması (07.12.2026):** Yerel `FitLife` klasörü VS Code üzerinden `vesemr/FitLife` GitHub deposuna bağlandı ve `main` dalı senkronize edildi. Ardından GitHub **Issues** sekmesinde açıklama ve uygun etiketlerle (`enhancement`, `good first issue`) 4 görev açıldı:
   * **#1:** Antrenman arama çubuğu eklenmesi
   * **#2:** Kategoriye göre antrenman filtreleme butonları
   * **#3:** Programıma ekle ve set/tekrar detay modalı etkileşimi
   * **#4:** Arama sonucu bulunamadığında uyarı mesajı gösterilmesi
3. **Arama ve Kategori Filtreleme (`feature/arama-filtreleme`):** `main` dalından `feature/arama-filtreleme` branch'i oluşturuldu. Antrenman kartları 6 bölgeye (Göğüs, Sırt, Omuz, Ön Kol, Arka Kol, Bacak) çıkarıldı; egzersiz veya bölge adına göre anlık arama kutusu, kategori butonları (`Tümü`, `Üst Vücut`, `Kol`, `Alt Vücut`) ve sonuç bulunamadığında gösterilen uyarı mesajı kodlandı.
4. **Yeni Kullanıcı Etkileşimleri (`feature/kullanici-etkilesimi`):** `feature/kullanici-etkilesimi` branch'i açılarak iki yeni etkileşim eklendi:
   * **Canlı Program Sayacı:** Her karta `+ Programıma Ekle` butonu, üst panele canlı `Seçilen Antrenman` sayacı ve `Seçimi Sıfırla` butonu eklendi.
   * **Antrenman Detay Modalı:** Kartlardaki `Detaylar` butonuna tıklandığında ilgili bölgenin set, tekrar ve dinlenme önerilerini gösteren açılır pencere (Modal) geliştirildi.
5. **Birleştirme (Pull Request & Merge):** Her iki branch GitHub'a gönderildi (`push`), açılan Pull Request'ler aracılığıyla `main` dalıyla birleştirildi (`merge`) ve commit mesajlarıyla ilgili Issue'lar kapatıldı.

**Benim Eylemim:** AI rehberliğinde önce sitenin temel HTML, CSS ve JavaScript dosyalarını oluşturdum. Ardından VS Code üzerinden GitHub hesabımı bağlayıp 4 Issue tanımladım; `feature/arama-filtreleme` ve `feature/kullanici-etkilesimi` branch'lerini oluşturarak arama, filtreleme, canlı program sayacı ve detay penceresi özelliklerini kodladım, değişiklikleri GitHub'a push edip Pull Request ile `main` dalında birleştirdim.

**Ne Öğrendim:** HTML iskeleti, CSS Flexbox/responsive tasarım ve JavaScript DOM manipülasyonu ile anlık arama, kategori filtreleme, dinamik sayaç ve modal pencere geliştirmeyi öğrendim. Ayrıca gerçek bir yazılım geliştirme sürecinde Git ve GitHub iş akışını (repo bağlama, çakışma çözümü, Issue takibi, branch açma, push ve Pull Request merge adımlarını) uygulamalı olarak pekiştirdim.