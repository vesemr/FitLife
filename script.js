// İletişim Formu İşlevi
const iletisimFormu = document.getElementById("iletisimFormu");

iletisimFormu.addEventListener("submit", function(event) {
    event.preventDefault();
    let isim = document.getElementById("isim").value;
    alert("Teşekkürler " + isim + "! Mesajınız başarıyla alındı.");
    iletisimFormu.reset();
});

// Arama ve Filtreleme İşlevleri
const aramaKutusu = document.getElementById("aramaKutusu");
const filtreButonlari = document.querySelectorAll(".filtre-btn");
const kartlar = document.querySelectorAll("#antrenmanKartlari .card");
const sonucYokMesaji = document.getElementById("sonucYok");

let aktifKategori = "hepsi";

function kartlariFiltrele() {
    const arananMetin = aramaKutusu.value.toLowerCase().trim();
    let gorunenKartSayisi = 0;

    kartlar.forEach(kart => {
        const kartKategori = kart.getAttribute("data-kategori");
        const kartMetni = kart.textContent.toLowerCase();

        const kategoriUyuyor = aktifKategori === "hepsi" || kartKategori === aktifKategori;
        const aramaUyuyor = kartMetni.includes(arananMetin);

        if (kategoriUyuyor && aramaUyuyor) {
            kart.classList.remove("gizli");
            gorunenKartSayisi++;
        } else {
            kart.classList.add("gizli");
        }
    });

    sonucYokMesaji.classList.toggle("gizli", gorunenKartSayisi > 0);
}

aramaKutusu.addEventListener("input", kartlariFiltrele);

filtreButonlari.forEach(buton => {
    buton.addEventListener("click", () => {
        filtreButonlari.forEach(btn => btn.classList.remove("aktif"));
        buton.classList.add("aktif");
        aktifKategori = buton.getAttribute("data-kategori");
        kartlariFiltrele();
    });
});

// Kullanıcı Etkileşimi: Programıma Ekle Sayacı ve Detay Modalı
const ekleButonlari = document.querySelectorAll(".ekle-btn");
const detayButonlari = document.querySelectorAll(".detay-btn");
const secilenSayisiEl = document.getElementById("secilenSayisi");
const sifirlaBtn = document.getElementById("sifirlaBtn");

const modal = document.getElementById("detayModal");
const modalBaslik = document.getElementById("modalBaslik");
const modalIcerik = document.getElementById("modalIcerik");
const modalKapat = document.getElementById("modalKapat");

function sayaciGuncelle() {
    const seciliSayisi = document.querySelectorAll(".ekle-btn.secildi").length;
    secilenSayisiEl.textContent = seciliSayisi;
}

ekleButonlari.forEach(btn => {
    btn.addEventListener("click", () => {
        btn.classList.toggle("secildi");
        if (btn.classList.contains("secildi")) {
            btn.textContent = "Programda ✓";
        } else {
            btn.textContent = "+ Programıma Ekle";
        }
        sayaciGuncelle();
    });
});

sifirlaBtn.addEventListener("click", () => {
    ekleButonlari.forEach(btn => {
        btn.classList.remove("secildi");
        btn.textContent = "+ Programıma Ekle";
    });
    sayaciGuncelle();
});

detayButonlari.forEach(btn => {
    btn.addEventListener("click", () => {
        const kart = btn.closest(".card");
        modalBaslik.textContent = kart.querySelector("h3").textContent;
        modalIcerik.textContent = kart.getAttribute("data-detay");
        modal.classList.remove("gizli");
    });
});

modalKapat.addEventListener("click", () => modal.classList.add("gizli"));
modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("gizli");
});