(() => {
    const iletisimFormu = document.getElementById('iletisimFormu');
    const iletisimDurum = document.getElementById('iletisimDurum');
    const aramaKutusu = document.getElementById('aramaKutusu');
    const filtreKonteyner = document.querySelector('.filtre-butonlari');
    const kartKonteyner = document.getElementById('antrenmanKartlari');
    const sonucYokMesaji = document.getElementById('sonucYok');
    const secilenSayisiEl = document.getElementById('secilenSayisi');
    const sifirlaBtn = document.getElementById('sifirlaBtn');
    const modal = document.getElementById('detayModal');
    const modalBaslik = document.getElementById('modalBaslik');
    const modalIcerik = document.getElementById('modalIcerik');
    const modalEgzersizListesi = document.getElementById('modalEgzersizListesi');
    const modalKapat = document.getElementById('modalKapat');
    const nutritionCardsEl = document.getElementById('nutritionCards');

    let aktifKategori = 'hepsi';
    let programDataMap = new Map();
    const seciliProgramAnahtarlari = new Set();
    let sonOdaklananEleman = null;
    let iletisimKapali = false;

    function kartAnahtari(kart) {
        return kart.getAttribute('data-program-id') || kart.querySelector('h3')?.textContent.trim() || '';
    }

    function sayaciGuncelle() {
        const kartlar = kartKonteyner.querySelectorAll('.card');
        let secili = 0;
        kartlar.forEach((kart) => {
            const btn = kart.querySelector('.ekle-btn');
            const anahtar = kartAnahtari(kart);
            const aktif = seciliProgramAnahtarlari.has(anahtar);
            if (btn) {
                btn.classList.toggle('secildi', aktif);
                btn.textContent = aktif ? 'Programda ✓' : '+ Programıma Ekle';
            }
            if (aktif) secili++;
        });
        secilenSayisiEl.textContent = String(secili);
    }

    function kartlariFiltrele() {
        const arananMetin = aramaKutusu.value.toLocaleLowerCase('tr-TR').trim();
        const kartlar = kartKonteyner.querySelectorAll('.card');
        let gorunenKartSayisi = 0;

        kartlar.forEach((kart) => {
            const kartKategori = kart.getAttribute('data-kategori') || '';
            const baslik = kart.querySelector('h3')?.textContent || '';
            const aciklama = kart.querySelector('p')?.textContent || '';
            const detay = kart.getAttribute('data-detay') || '';
            const prgId = kart.getAttribute('data-program-id');
            const prg = prgId ? programDataMap.get(prgId) : null;
            const egzersizAdlari = prg && Array.isArray(prg.exercises)
                ? prg.exercises.map((ex) => ex.name).join(' ')
                : '';
            const aramaMetni = `${baslik} ${aciklama} ${detay} ${egzersizAdlari}`.toLocaleLowerCase('tr-TR');

            const kategoriUyuyor = aktifKategori === 'hepsi' || kartKategori === aktifKategori;
            const aramaUyuyor = !arananMetin || aramaMetni.includes(arananMetin);

            if (kategoriUyuyor && aramaUyuyor) {
                kart.classList.remove('gizli');
                gorunenKartSayisi++;
            } else {
                kart.classList.add('gizli');
            }
        });

        sonucYokMesaji.textContent = kartlar.length === 0
            ? 'Henüz yayınlanmış antrenman programı bulunmamaktadır.'
            : 'Aradığınız kritere uygun antrenman bulunamadı.';
        sonucYokMesaji.classList.toggle('gizli', gorunenKartSayisi > 0);
    }

    function renderKategoriler(categories) {
        if (!Array.isArray(categories) || categories.length === 0) return;

        filtreKonteyner.textContent = '';
        const allBtn = document.createElement('button');
        allBtn.className = 'filtre-btn aktif';
        allBtn.type = 'button';
        allBtn.setAttribute('data-kategori', 'hepsi');
        allBtn.textContent = 'Tümü';
        filtreKonteyner.appendChild(allBtn);

        categories.forEach((cat) => {
            const btn = document.createElement('button');
            btn.className = 'filtre-btn';
            btn.type = 'button';
            btn.setAttribute('data-kategori', cat.slug);
            btn.textContent = cat.name;
            filtreKonteyner.appendChild(btn);
        });

        aktifKategori = 'hepsi';
    }

    function renderProgramlar(programs) {
        if (!Array.isArray(programs)) return;
        programDataMap = new Map();
        kartKonteyner.textContent = '';

        programs.forEach((prg) => {
            programDataMap.set(String(prg.id), prg);

            const card = document.createElement('div');
            card.className = 'card';
            card.setAttribute('data-program-id', String(prg.id));
            card.setAttribute('data-kategori', prg.category_slug);
            card.setAttribute('data-detay', prg.detail_text);

            const title = document.createElement('h3');
            title.textContent = prg.title;

            const desc = document.createElement('p');
            desc.textContent = prg.description;

            const meta = document.createElement('div');
            meta.className = 'card-meta';
            meta.textContent = `${prg.category_name} • ${prg.difficulty} • ${prg.duration_minutes} dk`;

            const actions = document.createElement('div');
            actions.className = 'kart-aksiyonlar';

            const addBtn = document.createElement('button');
            addBtn.className = 'ekle-btn';
            addBtn.type = 'button';
            addBtn.textContent = '+ Programıma Ekle';

            const detailBtn = document.createElement('button');
            detailBtn.className = 'detay-btn';
            detailBtn.type = 'button';
            detailBtn.textContent = 'Detaylar';

            actions.append(addBtn, detailBtn);
            card.append(title, desc, meta, actions);
            kartKonteyner.appendChild(card);
        });

        sayaciGuncelle();
        kartlariFiltrele();
    }

    function renderBeslenme(items) {
        if (!nutritionCardsEl || !Array.isArray(items)) return;
        nutritionCardsEl.textContent = '';

        if (items.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'empty-note';
            empty.textContent = 'Henüz yayınlanmış beslenme içeriği bulunmamaktadır.';
            nutritionCardsEl.appendChild(empty);
            return;
        }

        items.forEach((item) => {
            const card = document.createElement('div');
            card.className = 'card';

            const title = document.createElement('h3');
            title.textContent = item.title;

            const summary = document.createElement('p');
            summary.textContent = item.summary;

            const meta = document.createElement('div');
            meta.className = 'nutrition-meta';

            [item.category_tag, item.calories_info, item.protein_info].forEach((tagText) => {
                if (!tagText) return;
                const tag = document.createElement('span');
                tag.className = 'nutrition-tag';
                tag.textContent = tagText;
                meta.appendChild(tag);
            });

            const tip = document.createElement('p');
            tip.className = 'nutrition-tip';
            tip.textContent = item.tips;

            card.append(title, summary, meta, tip);
            nutritionCardsEl.appendChild(card);
        });
    }

    function applySiteContents(contents, settings) {
        if (settings?.site_title) {
            document.title = settings.site_title;
        }

        const bannerEl = document.getElementById('siteBanner');
        if (bannerEl) {
            const notice = (settings?.maintenance_notice || '').trim();
            bannerEl.textContent = notice;
            bannerEl.classList.toggle('gizli', !notice);
        }

        const contactClosed = settings?.allow_public_contact === 'false';
        iletisimKapali = contactClosed;
        if (iletisimFormu) {
            iletisimFormu.querySelectorAll('input, textarea, button').forEach((ctrl) => {
                ctrl.disabled = contactClosed;
            });
        }
        if (iletisimDurum) {
            if (contactClosed) {
                iletisimDurum.textContent = 'İletişim formu geçici olarak kapatılmıştır.';
                iletisimDurum.className = 'form-durum hata';
            } else if (iletisimDurum.textContent === 'İletişim formu geçici olarak kapatılmıştır.') {
                iletisimDurum.textContent = '';
                iletisimDurum.className = 'form-durum gizli';
            }
        }

        if (!contents) return;

        const setTextById = (id, text) => {
            const node = document.getElementById(id);
            if (node && text !== undefined && text !== null) {
                node.textContent = text;
            }
        };

        if (contents.hero) {
            setTextById('heroTitle', contents.hero.title);
            setTextById('heroSubtitle', contents.hero.body);
            if (contents.hero.ctaText) {
                setTextById('heroCta', contents.hero.ctaText);
            }
        }
        if (contents.workouts_intro) {
            const workoutsHeading = document.getElementById('workoutsHeading');
            const workoutsIntro = document.getElementById('workoutsIntro');
            if (workoutsHeading) workoutsHeading.textContent = contents.workouts_intro.title;
            if (workoutsIntro) {
                const bodyText = (contents.workouts_intro.body || '').trim();
                workoutsIntro.textContent = bodyText;
                workoutsIntro.classList.toggle('gizli', !bodyText);
            }
        }
        if (contents.nutrition_intro) {
            setTextById('nutritionHeading', contents.nutrition_intro.title);
            setTextById('nutritionIntro', contents.nutrition_intro.body);
        }
        if (contents.contact_intro) {
            const contactHeading = document.getElementById('contactHeading');
            const contactIntro = document.getElementById('contactIntro');
            const contactSubmitBtn = document.getElementById('contactSubmitBtn');
            if (contactHeading) contactHeading.textContent = contents.contact_intro.title;
            if (contactIntro) {
                const bodyText = (contents.contact_intro.body || '').trim();
                contactIntro.textContent = bodyText;
                contactIntro.classList.toggle('gizli', !bodyText);
            }
            if (contactSubmitBtn && contents.contact_intro.ctaText) {
                contactSubmitBtn.textContent = contents.contact_intro.ctaText;
            }
        }
        if (contents.footer) {
            setTextById('footerText', contents.footer.body);
        }
    }

    function applyPublicData(data) {
        applySiteContents(data.contents, data.settings);
        renderKategoriler(data.categories);
        renderProgramlar(data.programs);
        renderBeslenme(data.nutrition);
    }

    // API (Express + SQLite) erişilemezse (ör. statik Netlify yayını) yedek veri dosyası kullanılır.
    async function loadFallbackSiteData() {
        try {
            const res = await fetch('fallback-home.json');
            if (!res.ok) return;
            applyPublicData(await res.json());
        } catch {
            // Statik HTML içeriği korunur
        }
    }

    async function loadPublicSiteData() {
        let data = null;
        try {
            const res = await fetch('/api/public/home');
            if (res.ok) data = await res.json();
        } catch {
            data = null;
        }
        if (data && Array.isArray(data.programs)) {
            applyPublicData(data);
        } else {
            await loadFallbackSiteData();
        }
    }

    aramaKutusu.addEventListener('input', kartlariFiltrele);

    filtreKonteyner.addEventListener('click', (e) => {
        const buton = e.target.closest('.filtre-btn');
        if (!buton) return;
        filtreKonteyner.querySelectorAll('.filtre-btn').forEach((btn) => btn.classList.remove('aktif'));
        buton.classList.add('aktif');
        aktifKategori = buton.getAttribute('data-kategori') || 'hepsi';
        kartlariFiltrele();
    });

    kartKonteyner.addEventListener('click', (e) => {
        const ekleBtn = e.target.closest('.ekle-btn');
        if (ekleBtn) {
            const kart = ekleBtn.closest('.card');
            const anahtar = kartAnahtari(kart);
            if (seciliProgramAnahtarlari.has(anahtar)) {
                seciliProgramAnahtarlari.delete(anahtar);
            } else {
                seciliProgramAnahtarlari.add(anahtar);
            }
            sayaciGuncelle();
            return;
        }

        const detayBtn = e.target.closest('.detay-btn');
        if (detayBtn) {
            const kart = detayBtn.closest('.card');
            const prgId = kart.getAttribute('data-program-id');
            const prg = prgId ? programDataMap.get(prgId) : null;

            modalBaslik.textContent = kart.querySelector('h3')?.textContent || '';
            modalIcerik.textContent = kart.getAttribute('data-detay') || '';
            modalEgzersizListesi.textContent = '';

            if (prg && Array.isArray(prg.exercises) && prg.exercises.length > 0) {
                prg.exercises.forEach((ex) => {
                    const li = document.createElement('li');
                    const strong = document.createElement('strong');
                    strong.textContent = `${ex.name}: `;
                    li.append(strong, document.createTextNode(`${ex.setsReps} (${ex.equipment})`));
                    modalEgzersizListesi.appendChild(li);
                });
                modalEgzersizListesi.classList.remove('gizli');
            } else {
                modalEgzersizListesi.classList.add('gizli');
            }

            modalEgzersizListesi.scrollTop = 0;
            sonOdaklananEleman = detayBtn;
            modal.classList.remove('gizli');
            document.body.classList.add('modal-acik');
            modalKapat.focus();
        }
    });

    sifirlaBtn.addEventListener('click', () => {
        seciliProgramAnahtarlari.clear();
        sayaciGuncelle();
    });

    function kapatModal() {
        modal.classList.add('gizli');
        document.body.classList.remove('modal-acik');
        if (sonOdaklananEleman && typeof sonOdaklananEleman.focus === 'function') {
            sonOdaklananEleman.focus();
            sonOdaklananEleman = null;
        }
    }

    modalKapat.addEventListener('click', kapatModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) kapatModal();
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('gizli')) {
            kapatModal();
        }
    });

    iletisimFormu.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (iletisimKapali) return;
        iletisimDurum.className = 'form-durum gizli';

        const submitBtn = document.getElementById('contactSubmitBtn');
        const originalText = submitBtn ? submitBtn.textContent : 'Gönder';
        const isim = document.getElementById('isim').value.trim();
        const email = document.getElementById('email').value.trim();
        const mesaj = document.getElementById('mesaj').value.trim();

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Gönderiliyor...';
        }

        try {
            const response = await fetch('/api/public/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ isim, email, mesaj })
            });
            const contentType = response.headers.get('content-type') || '';
            const data = contentType.includes('application/json') ? await response.json() : {};
            if (!response.ok) {
                throw new Error(data.error || 'Mesaj gönderilemedi.');
            }
            iletisimDurum.textContent = data.message || 'Mesajınız başarıyla kaydedildi.';
            iletisimDurum.className = 'form-durum basarili';
            iletisimFormu.reset();
        } catch (err) {
            iletisimDurum.textContent = err.message || 'Mesaj gönderilirken bir hata oluştu.';
            iletisimDurum.className = 'form-durum hata';
        } finally {
            if (submitBtn) {
                submitBtn.textContent = originalText;
                submitBtn.disabled = iletisimKapali;
            }
        }
    });

    loadPublicSiteData();
})();

// FitLife AI Koç
(() => {
    const planBtn = document.getElementById('aiPlanBtn');
    const form = document.getElementById('aiSoruFormu');
    if (!planBtn || !form) return;

    const hedefEl = document.getElementById('aiHedef');
    const seviyeEl = document.getElementById('aiSeviye');
    const gunEl = document.getElementById('aiGun');
    const soruEl = document.getElementById('aiSoru');
    const sorBtn = document.getElementById('aiSorBtn');
    const chipKonteyner = document.getElementById('aiChipler');
    const durumEl = document.getElementById('aiDurum');
    const sonucEl = document.getElementById('aiSonuc');

    const ENDPOINTS = ['/.netlify/functions/ai-coach', '/api/public/ai-coach'];
    const ORNEK_SORULAR = [
        'Antrenman sonrası ne yemeliyim?',
        'Evde ekipmansız nasıl çalışabilirim?',
        'Günde kaç gram protein almalıyım?',
        'Kas ağrısı varken antrenman yapmalı mıyım?'
    ];
    let yukleniyor = false;

    function durumGoster(mesaj, tur) {
        durumEl.textContent = mesaj;
        durumEl.classList.remove('gizli', 'basarili', 'hata');
        if (tur) durumEl.classList.add(tur);
    }

    function durumGizle() {
        durumEl.textContent = '';
        durumEl.classList.add('gizli');
        durumEl.classList.remove('basarili', 'hata');
    }

    function yuklemeAyarla(aktif) {
        yukleniyor = aktif;
        planBtn.disabled = aktif;
        sorBtn.disabled = aktif;
        chipKonteyner.querySelectorAll('button').forEach((b) => { b.disabled = aktif; });
        if (aktif) durumGoster('AI Koç yanıt hazırlıyor...', null);
    }

    function satirTemizle(satir) {
        return satir.replace(/\*\*|__|`/g, '').replace(/^#{1,6}\s*/, '');
    }

    // Güvenli render: yalnızca createElement + textContent (HTML string enjeksiyonu yok).
    function sonucYaz(metin) {
        sonucEl.replaceChildren();
        let liste = null;
        metin.split(/\r?\n/).forEach((ham) => {
            const satir = ham.trim();
            if (!satir) { liste = null; return; }
            const madde = satir.match(/^[*\-•]\s+(.*)$/);
            if (madde) {
                if (!liste) {
                    liste = document.createElement('ul');
                    sonucEl.appendChild(liste);
                }
                const li = document.createElement('li');
                li.textContent = satirTemizle(madde[1]);
                liste.appendChild(li);
            } else {
                liste = null;
                const p = document.createElement('p');
                p.textContent = satirTemizle(satir);
                sonucEl.appendChild(p);
            }
        });
        sonucEl.classList.remove('gizli');
    }

    function yerelOneri(profil, soru) {
        const { goal, level, days } = profil;
        const satirlar = [];
        if (goal && level && days) {
            const split = days === 3 ? 'Tüm vücut (Pzt / Çar / Cum)'
                : days === 4 ? 'Üst vücut / Alt vücut (2+2)'
                : 'İtiş / Çekiş / Bacak / Omuz-Kol / Kardiyo-Core';
            const set = level === 'Başlangıç' ? '2-3 set x 10-12 tekrar'
                : level === 'Orta' ? '3-4 set x 8-12 tekrar' : '4-5 set x 6-10 tekrar';
            satirlar.push(`Hedef: ${goal} | Seviye: ${level} | ${days} gün/hafta`);
            satirlar.push(`- Program yapısı: ${split}`);
            satirlar.push(`- Hacim: ${set}, setler arası 60-120 sn dinlenme`);
            if (goal === 'Kas Kazanımı') {
                satirlar.push('- Beslenme: hafif kalori fazlası, kg başına yaklaşık 1,6-2 g protein');
                satirlar.push('- Ağırlığı kademeli artır, bileşik hareketlere öncelik ver');
            } else if (goal === 'Yağ Yakımı') {
                satirlar.push('- Beslenme: ılımlı kalori açığı, yüksek protein, bol sebze ve su');
                satirlar.push('- Haftada 2-3 kez 20-30 dk tempolu yürüyüş/kardiyo ekle');
            } else {
                satirlar.push('- Beslenme: bakım kalorisi, dengeli protein-karbonhidrat-yağ dağılımı');
                satirlar.push('- Haftada 1-2 kez hafif kardiyo ve esneme ile hareketliliği koru');
            }
            satirlar.push('- Uyku: gecede 7-9 saat, haftada en az 1-2 gün tam dinlenme');
        }
        if (soru) {
            const s = soru.toLocaleLowerCase('tr-TR');
            satirlar.push(`Sorunuz: ${soru}`);
            if (/protein/.test(s)) {
                satirlar.push('- Aktif bireyler için günlük yaklaşık 1,2-2 g/kg protein genel bir aralıktır; yumurta, yoğurt, tavuk, baklagil iyi kaynaklardır.');
            } else if (/yemeli|beslen|öğün|diyet|kalori|yağ|kilo/.test(s)) {
                satirlar.push('- Antrenman sonrası 1-2 saat içinde protein + karbonhidrat içeren dengeli bir öğün tercih et (ör. yoğurt-meyve, tavuk-pilav).');
                satirlar.push('- Gün boyu yeterli su iç ve işlenmiş gıdaları sınırla.');
            } else if (/ağrı|sakat|acı|hasta/.test(s)) {
                satirlar.push('- Keskin ağrı veya şişlik varsa antrenmanı durdur ve bir sağlık uzmanına danış.');
                satirlar.push('- Hafif kas ağrısında yürüyüş, esneme ve yeterli uyku toparlanmaya yardımcı olur.');
            } else if (/ev|ekipman/.test(s)) {
                satirlar.push('- Şınav, squat, lunge, plank ve köprü hareketleriyle 3 set x 10-15 tekrarlık tüm vücut rutini yapabilirsin.');
            } else {
                satirlar.push('- Düzenli antrenman, dengeli beslenme, yeterli uyku ve kademeli ilerleme temel kuraldır.');
                satirlar.push('- Her antrenmandan önce 5-10 dk ısınmayı unutma.');
            }
        }
        satirlar.push('Not: Bu öneriler genel bilgilendirme amaçlıdır, tıbbi tavsiye değildir.');
        return satirlar.join('\n');
    }

    async function istekAt(govde) {
        for (const url of ENDPOINTS) {
            try {
                const res = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(govde)
                });
                let veri = null;
                try { veri = await res.json(); } catch { veri = null; }
                if (res.status === 400 && veri && veri.error) {
                    return { dogrulamaHatasi: veri.error };
                }
                if (res.ok && veri && veri.ok && typeof veri.answer === 'string') {
                    return { cevap: veri.answer };
                }
                if (veri && veri.fallback) return null;
                // 404/405 vb.: bir sonraki uç noktayı dene
            } catch {
                // Ağ hatası: bir sonraki uç noktayı dene
            }
        }
        return null;
    }

    async function gonder(govde) {
        if (yukleniyor) return;
        yuklemeAyarla(true);
        sonucEl.classList.add('gizli');
        try {
            const sonuc = await istekAt(govde);
            if (sonuc && sonuc.dogrulamaHatasi) {
                durumGoster(sonuc.dogrulamaHatasi, 'hata');
            } else if (sonuc && sonuc.cevap) {
                sonucYaz(sonuc.cevap);
                durumGoster('AI Koç yanıtı hazır.', 'basarili');
            } else {
                sonucYaz(yerelOneri(
                    { goal: govde.goal, level: govde.level, days: govde.days },
                    govde.question || ''
                ));
                durumGoster('AI servisine ulaşılamadı; çevrimdışı/yedek mod ile hazır bir öneri gösteriliyor.', 'hata');
            }
        } finally {
            yuklemeAyarla(false);
        }
    }

    planBtn.addEventListener('click', () => {
        gonder({
            goal: hedefEl.value,
            level: seviyeEl.value,
            days: Number(gunEl.value)
        });
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const soru = soruEl.value.trim();
        if (!soru) {
            durumGoster('Lütfen bir soru yazın.', 'hata');
            return;
        }
        if (soru.length > 500) {
            durumGoster('Soru en fazla 500 karakter olabilir.', 'hata');
            return;
        }
        gonder({ question: soru });
    });

    ORNEK_SORULAR.forEach((metin) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ai-chip';
        chip.textContent = metin;
        chip.addEventListener('click', () => {
            soruEl.value = metin;
            soruEl.focus();
            durumGizle();
        });
        chipKonteyner.appendChild(chip);
    });
})();
