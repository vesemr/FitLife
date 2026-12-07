# FitLife – Kişisel Fitness ve Spor Rehberi

**FitLife**, spor yapmak isteyen kişilerin egzersiz hareketlerini öğrenmesini, kas gruplarına göre antrenman programlarını incelemesini ve kendi antrenman listelerini oluşturmasını sağlayan modern, mobil uyumlu bir web uygulamasıdır.

## Projenin Amacı

Bu proje, fitness ile ilgilenen kullanıcıların ihtiyaç duydukları temel egzersiz bilgilerine tek bir platform üzerinden hızlı ve düzenli şekilde ulaşabilmesi amacıyla geliştirilmiştir. Kullanıcılar karmaşık menüler arasında kaybolmadan çalışmak istedikleri kas grubunu filtreleyebilir, hareket detaylarını inceleyebilir ve kendi antrenman programlarını planlayabilir.

## Özellikler

* **Antrenman Arama:** Egzersiz veya kas bölgesi adına göre (örn. *Bench, Squat, Curl*) kartlar arasında anlık arama yapabilme.
* **Kategoriye Göre Filtreleme:** Antrenman programlarını *Tümü*, *Üst Vücut*, *Kol* ve *Alt Vücut* kategorilerine göre tek tıkla filtreleme.
* **Canlı Program Oluşturucu:** Beğenilen antrenmanları `+ Programıma Ekle` butonuyla kişisel listeye ekleme, seçilen toplam antrenman sayısını canlı takip etme ve tek tuşla sıfırlama.
* **Egzersiz Detay Penceresi (Modal):** Her antrenman kartındaki `Detaylar` butonuna tıklandığında ilgili bölgenin set, tekrar ve dinlenme sürelerini açılır pencerede görüntüleme.
* **Beslenme Rehberi ve İletişim:** Temel beslenme önerileri ve JavaScript doğrulamalı etkileşimli iletişim formu.
* **Mobil Uyumlu (Responsive) Tasarım:** Masaüstü, tablet ve mobil ekran boyutlarına tam uyum sağlayan modern karanlık tema arayüzü.

## Kullanılan Teknolojiler

* **HTML5:** Sayfa iskeleti ve semantik yapı
* **CSS3:** Flexbox düzeni, modern kart tasarımları, açılır pencere (Modal) ve mobil uyumluluk (`@media`)
* **JavaScript (ES6+):** DOM manipülasyonu, canlı arama, kategori filtreleme, dinamik sayaç ve form yönetimi
* **Git & GitHub:** Issue takibi, branch yönetimi (`feature/arama-filtreleme`, `feature/kullanici-etkilesimi`) ve Pull Request iş akışı

## Kurulum ve Çalıştırma

1. Depoyu bilgisayarınıza indirin veya klonlayın:
   ```bash
   git clone [https://github.com/vesemr/FitLife.git](https://github.com/vesemr/FitLife.git)