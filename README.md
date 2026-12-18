# FitLife – Kişisel Fitness Rehberi ve Yönetim Paneli

**FitLife**, spor yapmak isteyen kullanıcıların kas gruplarına göre antrenman programlarını ve egzersiz hareketlerini incelemesini, kendi antrenman listelerini oluşturmasını ve sağlıklı beslenme rehberine ulaşmasını sağlayan; arka planda **Node.js + Express + SQLite** veritabanı ve tam kapsamlı **Yönetim Paneli** ile entegre çalışan modern, mobil uyumlu bir web uygulamasıdır.

---

## 1. Projenin Amacı ve Özellikleri

### Kullanıcı Arayüzü (`index.html`)
* **Canlı Veritabanı Entegrasyonu:** Kategoriler, antrenman programları, bağlı egzersizler, beslenme kartları, sayfa metinleri ve duyuru bandı SQLite veritabanından dinamik olarak yüklenir.
* **Türkçe Duyarlı Antrenman Arama:** Egzersiz veya program adı, açıklaması ve detayları arasında anlık arama yapabilme.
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
├── package.json                  # Bağımlılıklar ve npm scriptleri
├── package-lock.json             # Kilitli bağımlılık sürümleri
├── render.yaml                   # Render Blueprint (Starter + Persistent Disk) yapılandırması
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
| **Gelen Mesajlar** | Ana sitedeki iletişim formundan gelen mesajları listeleme, arama, okundu/okunmadı işaretleme ve silme |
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

### Genel Kullanıcı API'si (`/api/public`)
* `GET /api/public/home` — Ana site için aktif kategorileri, programları, egzersizleri, beslenme kartlarını, yayınlanmış içerikleri ve genel ayarları döner.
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
* **Oturum Yönetimi:** 32 bayt rastgele tokenın `SHA-256` özeti `sessions` tablosunda tutulur; tarayıcıya `HttpOnly; SameSite=Lax` çerez olarak gönderilir.
* **Yetkilendirme:** Tüm `/api/admin/*` uç noktaları `requireAdmin` middleware'i ile korunur; `member` veya `editor` rolleri yönetim paneline giremez.
* **CSRF Koruması:** Durum değiştiren isteklerde `Origin`/`Host` eşleşmesi ve `/api/admin/*` ile `/logout` için `X-Requested-With: FitLifeAdmin` başlığı zorunludur.
* **SQL Injection ve XSS Koruması:** Tüm SQL sorguları parametreli prepared statement kullanır; arayüzde kullanıcı verileri `textContent` ile basılır ve sıkı `Content-Security-Policy` uygulanır.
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

---

## 11. Render Üzerinde Canlıya Alma (Deployment) Rehberi

FitLife veritabanı olarak **SQLite** kullandığı için verilerin ve yedeklerin deploy/restart sonrası silinmemesi adına **Render Persistent Disk** gereklidir.

> [!IMPORTANT]
> **Render Ücretsiz Plan Uyarısı:** Render'ın ücretsiz (`Free`) Web Service planı kalıcı disk desteklemez ve geçici (ephemeral) dosya sistemi kullanır. Ücretsiz planda her yeniden başlatma, yeni deploy veya 15 dakika hareketsizlik sonrası uyku/uyanma döngüsünde SQLite veritabanı sıfırlanır. Kalıcı SQLite için **Starter Web Service (\$7/ay) + 1 GB Persistent Disk (\$0.25/GB/ay)** gereklidir.

### Render Blueprint veya Manuel Web Service Ayarları
Proje kökündeki [render.yaml](render.yaml) dosyası gerekli yapılandırmayı içerir:
* **Runtime:** `Node` (`package.json` `engines.node >= 22.5.0`)
* **Build Command:** `npm install`
* **Start Command:** `npm start`
* **Health Check Path:** `/health`
* **Persistent Disk:**
  * **Name:** `fitlife-data`
  * **Mount Path:** `/var/data`
  * **Size:** `1 GB`

### Render Ortam Değişkenleri (Environment Variables)
| Değişken | Değer / Açıklama |
| :--- | :--- |
| `NODE_ENV` | `production` (HTTPS `Secure` çerezleri etkinleştirir) |
| `FITLIFE_DB_PATH` | `/var/data/fitlife.db` |
| `FITLIFE_BACKUP_DIR` | `/var/data/backups` |
| `SESSION_SECRET` | Render üzerinden üretilen rastgele 32+ karakterlik gizli anahtar (`generateValue: true`) |
| `ALLOW_WEB_SETUP` | `false` (Canlıda yetkisiz web kurulumunu kapatır) |
| `FITLIFE_ADMIN_USER` | İlk yönetici kullanıcı adı (3–40 karakter) |
| `FITLIFE_ADMIN_NAME` | Yönetici ad soyadı |
| `FITLIFE_ADMIN_EMAIL` | Yönetici e-posta adresi |
| `FITLIFE_ADMIN_PASS` | Güçlü yönetici parolası (min 8 karakter, en az 1 harf + 1 rakam) |

### Dağıtım Sonrası Doğrulama
1. `https://<uygulama-adiniz>.onrender.com/health` adresinin `{"status":"ok","db":"connected"}` döndürdüğünü kontrol edin.
2. `https://<uygulama-adiniz>.onrender.com` üzerinden ana sitenin yüklendiğini doğrulayın.
3. `https://<uygulama-adiniz>.onrender.com/admin.html` adresine giderek `FITLIFE_ADMIN_USER` / `FITLIFE_ADMIN_PASS` ile giriş yapın.
