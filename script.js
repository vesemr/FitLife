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