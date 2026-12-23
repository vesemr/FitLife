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

    async function loadPublicSiteData() {
        try {
            const res = await fetch('/api/public/home');
            if (!res.ok) return;
            const data = await res.json();
            applySiteContents(data.contents, data.settings);
            renderKategoriler(data.categories);
            renderProgramlar(data.programs);
            renderBeslenme(data.nutrition);
        } catch {
            // Statik HTML fallback korunur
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
