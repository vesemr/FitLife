# FitLife – Kişisel Fitness Rehberi ve Yönetim Paneli

**FitLife**, spor yapmak isteyen kullanıcıların kas gruplarına göre antrenman programlarını ve egzersiz hareketlerini incelemesini, kendi antrenman listelerini oluşturmasını ve sağlıklı beslenme rehberine ulaşmasını sağlayan; arka planda **Node.js + Express + SQLite** veritabanı ve tam kapsamlı **Yönetim Paneli** ile entegre çalışan modern, mobil uyumlu bir web uygulamasıdır.

## 🌐 Canlı Demo

**Ana canlı yayın (Render):** [https://fitlife-5tdg.onrender.com/](https://fitlife-5tdg.onrender.com/)

Tüm özellikler tek canlı link üzerinden tam işlevsel çalışır (Node.js + Express + SQLite tam yığın):
* Ana sayfa, Antrenmanlar ve Sağlıklı Beslenme içerikleri (veritabanından)
* İletişim formu (mesajlar SQLite'a kaydedilir)
* **FitLife AI Koç** (Google Gemini, `gemini-3.5-flash-lite`)
* `/admin` Yönetim Paneli (`https://fitlife-5tdg.onrender.com/admin`)

> **Render Ücretsiz (Free) Plan Notu**
> * Sunucu 15 dakika hareketsiz kaldığında uyku moduna geçer; ilk istekte uyanması yaklaşık 30–60 saniye sürebilir.
> * Ücretsiz planda kalıcı disk bulunmaz. Sunucu uyuyup uyandığında veya yeniden deploy edildiğinde SQLite veritabanı başlangıç (`seed`) verilerine döner; admin panelinden yapılan değişiklikler ve gelen iletişim mesajları kalıcı değildir.
> * Yönetici hesabı, ortam değişkenlerinden (`FITLIFE_ADMIN_*`) otomatik ve güvenli şekilde yeniden oluşturulur; parola kaynak kodda tutulmaz.
> * Kalıcı veri için ücretli plan ve Persistent Disk gerekir (`render.yaml` bu yapılandırmayı içerir).

---

## 1. Projenin Amacı ve Özellikleri

### Kullanıcı Arayüzü (`index.html`)
* **Canlı Veritabanı Entegrasyonu:** Kategoriler, antrenman programları, bağlı egzersizler, beslenme kartları, sayfa metinleri ve duyuru bandı SQLite veritabanından dinamik olarak yüklenir.
* **Türkçe Duyarlı Antrenman Arama:** Program başlığı, açıklaması, detayları ve bağlı egzersiz adları arasında anlık arama yapabilme.
* **Dinamik Kategori Filtreleme:** Yönetim panelinde tanımlanan aktif kategorilere göre (`Tümü`, `Üst Vücut`, `Kol`, `Alt Vücut` ve sonradan eklenenler) tek tıkla filtreleme.
* **Canlı Program Oluşturucu:** `+ Programıma Ekle` butonuyla kişisel program seçimi, canlı sayaç ve tek tuşla sıfırlama.
* **Detay Modalı:** Her programın set/tekrar/dinlenme bilgisini ve programa bağlı egzersizleri açılır pencerede görüntüleme (`ESC` ile kapatma destekli).
* **İletişim Formu:** Ziyaretçi mesajlarını backend API (`POST /api/public/contact`) üzerinden kalıcı olarak SQLite veritabanına kaydetme.

### Yönetim Paneli (`admin.html`)
* **Güvenli Giriş ve Tek Seferlik İlk Kurulum:** Kaynak kodda sabit parola olmadan ilk yönetici hesabını oluşturma ve oturum yönetimi.
* **Dashboard:** Gerçek veritabanı sayımları, kategori/zorluk dağılımı SVG grafikleri, son eklenen içerikler ve sistem işlem kayıtları (`audit_logs`).
* **Tam CRUD Modülleri:** Arama, filtreleme, sayfalama, doğrulamalı oluşturma, düzenleme ve onay pencereli silme işlemleri.
* **Veritabanı Yedekleme ve Geri Yükleme:** Çevrimiçi SQLite yedek alma, mevcut yedekleri indirme, sunucudaki veya bilgisayardan yüklenen `.db` yedeklerini doğrulayıp otomatik ön-yedek alarak geri yükleme.

---

## 2. Kullanılan Teknolojiler

* **Frontend:** HTML5, CSS3 (Flexbox, Grid, `@media` responsive tasarım), Vanilla JavaScript (ES6+)
* **Backend:** Node.js (`v26+`), Express 5 (`express@5.3.0`)
* **Veritabanı:** SQLite (Node.js yerleşik `node:sqlite`, `WAL` modu, ilişkisel yabancı anahtarlar)
* **Güvenlik:** Node.js yerleşik `node:crypto` (`scrypt` parola hashleme, `SHA-256` oturum tokenları, `timingSafeEqual`), `HttpOnly` çerez, CSRF koruması, hız sınırlama (rate limiting), parametreli SQL sorguları ve CSP başlıkları

---

## 3. Klasör ve Dosya Yapısı

```text
FitLife/
├── index.html                    # Ana kullanıcı arayüzü
├── style.css                     # Ana site stilleri
├── script.js                     # Ana site API entegrasyonu ve etkileşim mantığı
├── admin.html                    # Admin Paneli arayüzü
├── admin.css                     # Admin Paneli stilleri
├── admin.js                      # Admin Paneli CRUD, grafik, ayar ve yedekleme mantığı
├── favicon.png                   # Site ve Admin Paneli ikonu
├── package.json                  # Bağımlılıklar ve npm scriptleri
├── package-lock.json             # Kilitli bağımlılık sürümleri
├── render.yaml                   # Render Blueprint yapılandırması (kalıcı disk için ücretli plan)
├── README.md                     # Proje dokümantasyonu
├── # AI_LOG.md                   # Geliştirme ve karar günlüğü
├── data/                         # (Çalışma anında oluşur, .gitignore ile hariç tutulur)
│   ├── fitlife.db                # SQLite veritabanı
│   └── backups/                  # (Varsayılan yerel .db yedek dizini)
└── server/
    ├── app.js                    # Express sunucu yapılandırması, /health ve güvenli statik sunum
    ├── db.js                     # SQLite şema, seed, yedekleme ve doğrulamalı geri yükleme
    ├── security.js               # Hash, HMAC/token, çerez, CSP, CSRF ve rate limiting
    ├── middleware.js             # Oturum bağlama, admin yetkilendirme ve audit log
    ├── validators.js             # Girdi doğrulama, slug ve sayfalama yardımcıları
    ├── routes/
    │   ├── auth.js               # Kurulum, giriş, çıkış ve şifre güncelleme rotaları
    │   ├── public.js             # Ana site veri ve iletişim formu rotaları
    │   └── admin.js              # Dashboard, CRUD, ayar ve yedekleme rotaları
    ├── scripts/
    │   └── create-admin.js       # Komut satırından yönetici oluşturma aracı
    └── tests/
        └── api.test.js           # Otomatik güvenlik, CRUD, entegrasyon ve yedekleme testleri
```

---

## 4. Gereksinimler ve Kurulum

### Gereksinimler
* **Node.js:** `v22.5+` veya `v26+ LTS` (yerleşik `node:sqlite` modülü için gereklidir; proje `v26.15.0` üzerinde geliştirilip test edilmiştir)
* **npm:** Node.js ile birlikte gelir

### Kurulum Adımları

1. Depoyu klonlayın ve proje klasörüne girin:
   ```bash
   git clone https://github.com/vesemr/FitLife.git
   cd FitLife
   ```

2. Bağımlılıkları kurun:
   ```bash
   npm install
   ```

3. Sunucuyu başlatın (veritabanı `data/fitlife.db` ilk çalıştırmada otomatik olarak oluşturulur ve başlangıç kategorileri, programları, egzersizleri, beslenme kartları ve içerikleriyle doldurulur):
   ```bash
   npm start
   ```
   *(Geliştirme sırasında otomatik yeniden başlatma için `npm run dev` kullanılabilir.)*

---

### Alternatif Statik Yayın (Netlify)

> İkincil seçenek: [https://fitlife-vesemr.netlify.app/#anasayfa](https://fitlife-vesemr.netlify.app/#anasayfa) adresindeki Netlify yayını statik arayüzü (`/api/public/home` yanıt vermediğinde `fallback-home.json` yedek verisiyle Antrenmanlar ve Sağlıklı Beslenme kartları dahil) ve Gemini AI Koç fonksiyonunu çalıştırır. Express + SQLite tabanlı `/admin` yönetim paneli (ve iletişim formu) Render canlı yayınında ([https://fitlife-5tdg.onrender.com/admin](https://fitlife-5tdg.onrender.com/admin)) veya yerel ortamda (`npm start`) erişilebilir.

1. Projeyi GitHub'a yükleyin ve Netlify'da **Add new site > Import from Git** ile bağlayın (`netlify.toml` ayarları otomatik okunur: `publish = "."`, `functions = "netlify/functions"`).
2. **Site configuration > Environment variables** bölümüne `GEMINI_API_KEY` ekleyin. İsteğe bağlı: `GEMINI_MODEL` (varsayılan `gemini-3.5-flash-lite`).
3. Siteyi yeniden yayınlayın. AI Koç `/.netlify/functions/ai-coach` üzerinden çalışır.

### Yerelde AI Koç Testi
`GEMINI_API_KEY` değerini ortam değişkeni olarak verip `npm start` çalıştırın (`POST /api/public/ai-coach`). Örnek (PowerShell): `$env:GEMINI_API_KEY="..."; npm.cmd start`. Anahtar tanımlı değilse veya API erişilemezse arayüz çökmez; kural tabanlı yedek öneri gösterilir. Anahtar asla istemci koduna yazılmaz.

---

## 5. Erişim Adresleri ve İlk Yönetici Kurulumu

* **Ana Site:** `http://localhost:3000`
* **Yönetim Paneli:** `http://localhost:3000/admin.html` (veya `http://localhost:3000/admin`)

### İlk Admin Hesabının Oluşturulması
Güvenlik gereği kaynak kodda sabitlenmiş hiçbir yönetici kullanıcı adı veya parolası yoktur. İlk yönetici hesabını iki şekilde oluşturabilirsiniz:

1. **Web Arayüzü Üzerinden (Tek Seferlik):**
   * `http://localhost:3000/admin.html` adresini açın.
   * Veritabanında henüz `admin` rolünde kullanıcı yoksa **İlk Yönetici Kurulumu** formu otomatik olarak açılır.
   * İlk yönetici oluşturulduktan sonra `/api/auth/setup` uç noktası kalıcı olarak kilitlenir ve sonraki ziyaretlerde normal giriş ekranı görünür.
2. **Komut Satırından:**
   ```bash
   npm run create-admin
   ```
   *(Parola en az 8 karakter olmalı, en az 1 harf ve 1 rakam içermelidir.)*

---

## 6. Yönetim Paneli Modülleri ve CRUD İşlemleri

| Modül | Özellikler ve Alanlar |
| :--- | :--- |
| **Genel Bakış (Dashboard)** | Gerçek SQL istatistik kartları, kategori ve zorluk SVG grafikleri, son eklenen içerikler, audit log ve ana siteye dönüş butonu |
| **Egzersiz Yönetimi** | Kod, ad, kategori, kas grubu, zorluk, ekipman, set/tekrar, talimat, aktiflik (Arama, kategori filtreleme, sayfalama, CRUD) |
| **Antrenman Programları** | Kod, başlık, kategori, zorluk, süre (dk), açıklama, detay metni, bağlı egzersiz seçimi, aktiflik (Ana site kartlarını yönetir) |
| **Beslenme Yönetimi** | Kod, başlık, etiket, kalori, makro/protein bilgisi, özet, öneri, aktiflik (Ana sitedeki Beslenme kartlarını yönetir) |
| **Kategori Yönetimi** | Ad, slug, açıklama, sıra numarası, aktiflik (Bağlı program/egzersiz varken silmeyi engelleyen bütünlük koruması) |
| **İçerik Yönetimi** | Anahtar, bölüm, başlık, içerik metni, buton metni, yayın durumu (`published`/`draft`) |
| **Gelen Mesajlar** | Ana sitedeki iletişim formundan gelen mesajları listeleme, arama, tam metin okuma, okundu/okunmadı işaretleme ve silme |
| **Kullanıcı Yönetimi** | Kullanıcı adı, ad soyad, e-posta, rol (`admin`/`editor`/`member`), şifre, durum (Son aktif admini silme/düşürme engeli) |
| **Admin Ayarları** | Site başlığı, iletişim e-postası, duyuru bandı, form durumu, şifre değiştirme ve SQLite yedekleme/geri yükleme |

---

## 7. API Endpointleri

### Kimlik Doğrulama (`/api/auth`)
* `GET /api/auth/status` — İlk kurulum gereksinimi (`needsSetup`) ve aktif oturum bilgisi.
* `POST /api/auth/setup` — Yalnızca veritabanında admin yokken ilk yöneticiyi oluşturur.
* `POST /api/auth/login` — Yönetici girişi yapar ve `HttpOnly` oturum çerezi atar.
* `POST /api/auth/logout` — Sunucu oturumunu veritabanından siler ve çerezi temizler.
* `GET /api/auth/me` — Oturum açmış kullanıcı bilgilerini döner.
* `PUT /api/auth/password` — Mevcut şifreyi doğrulayarak şifre günceller.

### Genel Kullanıcı API'si (`/api/public` ve `/health`)
* `GET /health` — Sunucu ve SQLite veritabanı bağlantı durumunu döner.
* `GET /api/public/home` — Ana site için aktif kategorileri, programları, egzersizleri, beslenme kartlarını, yayınlanmış içerikleri ve genel ayarları döner.
* `POST /api/public/ai-coach` — FitLife AI Koç (Gemini) yanıtı; doğrulama + rate limit uygular, hata/anahtar yoksa `fallback: true` döner.
* `POST /api/public/contact` — İletişim formu mesajını doğrulayıp `contact_messages` tablosuna kaydeder.

### Yönetim API'si (`/api/admin/*`)
* `GET /api/admin/dashboard` — İstatistikler, grafik verileri, son içerikler ve işlem kayıtları.
* `GET/POST/PUT/DELETE /api/admin/categories` (ve `/all`)
* `GET/POST/PUT/DELETE /api/admin/exercises` (ve `/all`)
* `GET/POST/PUT/DELETE /api/admin/programs`
* `GET/POST/PUT/DELETE /api/admin/nutrition`
* `GET/POST/PUT/DELETE /api/admin/contents`
* `GET /api/admin/messages`, `PATCH /api/admin/messages/:id/read`, `DELETE /api/admin/messages/:id`
* `GET/POST/PUT/DELETE /api/admin/users`
* `GET/PUT /api/admin/settings`
* `POST /api/admin/settings/backup` — Sunucuda çevrimiçi SQLite yedeği oluşturur.
* `GET /api/admin/settings/backup/:filename` — Seçilen yedek dosyasını indirir.
* `POST /api/admin/settings/restore/:filename` — Sunucudaki doğrulanmış yedekten geri yükler.
* `POST /api/admin/settings/restore-upload` — Yüklenen `.db` dosyasını doğrulayıp geri yükler.

---

## 8. Güvenlik Önlemleri

* **Parola Güvenliği:** Her kullanıcı için 16 bayt rastgele tuz (`salt`) ile `scrypt` hashleme ve `timingSafeEqual` doğrulama.
* **Oturum Yönetimi:** 32 bayt rastgele tokenın `HMAC-SHA256` (`SESSION_SECRET` tanımlıysa) veya `SHA-256` özeti `sessions` tablosunda tutulur; tarayıcıya `HttpOnly; SameSite=Lax` (HTTPS/üretim ortamında ek olarak `Secure`) çerez olarak gönderilir.
* **Yetkilendirme:** Tüm `/api/admin/*` uç noktaları `requireAdmin` middleware'i ile korunur; `member` veya `editor` rolleri yönetim paneline giremez.
* **CSRF ve Hız Sınırlama:** Durum değiştiren isteklerde `Origin`/`Host` eşleşmesi ve `/api/admin/*`, `/api/auth/logout` ile `/api/auth/password` için `X-Requested-With: FitLifeAdmin` başlığı zorunludur; giriş, kurulum, şifre güncelleme ve iletişim formu uç noktaları hız sınırlama (rate limiting) ile korunur.
* **SQL Injection, XSS ve Boyut Koruması:** Tüm SQL sorguları parametreli prepared statement kullanır; arayüzde kullanıcı verileri `textContent` ile basılır, sıkı `Content-Security-Policy` uygulanır ve istek boyut sınırları (`256 KB` JSON, `15 MB` yedek yükleme) aşıldığında `413` hatası dönülür.
* **Dosya Gizliliği:** Sunucu yalnızca herkese açık frontend dosyalarını servis eder; `server/`, `data/`, `.git/` ve `package.json` HTTP üzerinden erişilemez (`404`).

---

## 9. Veritabanı Yedekleme ve Geri Yükleme

1. **Yedek Alma:** *Admin Ayarları > SQLite Veritabanı Yedekleme ve Geri Yükleme* bölümünden **Şimdi Yedek Al** butonuna basın. `VACUUM INTO` komutu ile `FITLIFE_BACKUP_DIR` içinde (yerelde `data/backups/`, Render'da `/var/data/backups/`) `fitlife-backup-<tarih>.db` oluşturulur.
2. **Yedek İndirme:** Yedek tablosundaki **İndir** butonuyla `.db` dosyasını bilgisayarınıza indirebilirsiniz.
3. **Geri Yükleme:** Tablodaki **Geri Yükle** butonunu veya **Dosyadan Geri Yükle** (`.db` yükleme) aracını kullanın.
   * İşlem öncesi onay penceresi açılır.
   * Yüklenen dosya önce SQLite başlık imzası (`SQLite format 3`), `PRAGMA integrity_check` ve zorunlu 11 FitLife tablosunun varlığı açısından doğrulanır.
   * Geri yükleme başlamadan önce mevcut veritabanının otomatik yedeği (`fitlife-pre-restore-<tarih>.db`) alınır.

---

## 10. Testleri Çalıştırma ve Sık Karşılaşılan Hatalar

```bash
npm test
```
*(Testler geçici izole SQLite veritabanı üzerinde çalışır ve gerçek `data/fitlife.db` verilerini etkilemez.)*

### Sık Karşılaşılan Hatalar ve Çözümleri
* **`node` veya `npm` komutu tanınmıyor:** Node.js (`v22.5+` / `v26+`) kurulumundan sonra açık olan terminali ve VS Code'u kapatıp yeniden açın.
* **PowerShell `npm.ps1` ExecutionPolicy hatası:** `npm.cmd` kullanın veya geçici oturumda `Set-ExecutionPolicy -Scope Process Bypass` çalıştırın.
* **`403 CSRF güvenlik başlığı eksik` hatası:** `/api/admin/*` uç noktalarına doğrudan araçla istek atarken `X-Requested-With: FitLifeAdmin` başlığını ve geçerli oturum çerezini ekleyin.
* **Kategori silinemiyor (`409 Conflict`):** Kategoriye bağlı antrenman programı veya egzersiz varken silme engellenir; önce bağlı kayıtları taşıyın veya silin.
* **Port `3000` kullanımda (`EADDRINUSE`):** Çalışan eski Node sunucusunu durdurun veya `PORT=3001 npm start` şeklinde farklı bir port verin.


