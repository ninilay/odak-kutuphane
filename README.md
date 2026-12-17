<div align="center">

# 📚 Odak Kütüphanesi

**Sakin bir 3D kütüphanede, karşında seninle birlikte çalışan biri varken odaklan.**

Süreni seç, otur, çalış. Dışarıda yağmur yağar, karakter ara sıra kahvesinden bir yudum alır,
pencereye bir kuş konar. Sen bitirince günün özeti hazırdır.

[**▶ Tarayıcıda dene**](https://ninilay.github.io/odak-kutuphane/) ·
[**⬇ Tek dosya sürümünü indir**](https://ninilay.github.io/odak-kutuphane/odak-kutuphanesi.html) ·
[Nasıl yapıldı?](GELISTIRME-GUNLUGU.md)

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=three.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![Sunucu yok](https://img.shields.io/badge/sunucu-yok-2ea44f)
![Lisans](https://img.shields.io/badge/lisans-MIT-blue)

<img src="docs/gorseller/demo.gif" alt="Yağmurlu bir gecede masada çalışan karakter kahvesinden bir yudum alıyor" width="720">

</div>

---

## Neden?

Yalnız çalışırken odağı korumak zor. "Body doubling" denen yöntem, yanında sessizce çalışan
birinin varlığının başlamayı ve devam etmeyi kolaylaştırdığını söyler. Odak Kütüphanesi bunu
bir sekmeye sığdırır: ne hesap gerekir ne sunucu. Açarsın, çalışırsın.

## Neler var?

<table>
  <tr>
    <td width="50%"><img src="docs/gorseller/baslangic.jpg" alt="Başlangıç ekranı: süre, hava ve ses seçimi"></td>
    <td width="50%"><img src="docs/gorseller/calisma-gece-yagmur.jpg" alt="Yağmurlu gecede çalışma"></td>
  </tr>
  <tr>
    <td><b>Başlangıç.</b> Periyot (25/5, 50/10, özel) ya da yukarı sayan serbest mod. Pencerenin dışını ve sesi sen seçersin.</td>
    <td><b>Çalışma.</b> Üstte sade bir sayaç, masada lamba ışığında kitabına eğilmiş bir karakter.</td>
  </tr>
  <tr>
    <td><img src="docs/gorseller/mola-kar.jpg" alt="Karlı bir sabah, mola"></td>
    <td><img src="docs/gorseller/kus-ogle.jpg" alt="Öğle vakti pencereye konan karga"></td>
  </tr>
  <tr>
    <td><b>Mola.</b> Karakter kollarını masaya koyup dinlenir, arada esner. Periyot bitince çan çalar ve sayaç durur: mola da dönüş de sen başlatınca başlar. Başka sekmedeysen masaüstü bildirimi gelir.</td>
    <td><b>Ziyaretçiler.</b> 10. dakikada, sonra her yarım saatte pencereye bir kuş gelir, sana bakar ve uçup gider.</td>
  </tr>
  <tr>
    <td><img src="docs/gorseller/firtina-aksam.jpg" alt="Fırtınalı akşam, duraklatılmış oturum"></td>
    <td><img src="docs/gorseller/cam-damla.jpg" alt="Pencere camında süzülen yağmur damlaları"></td>
  </tr>
  <tr>
    <td><b>Hava ve saat.</b> Açık, bulutlu, yağmurlu, fırtınalı, karlı; sabah, öğle, akşam, gece. "Otomatik" seçilirse gerçek saate ve mevsime uyar.</td>
    <td><b>Ayrıntılar.</b> Camda süzülen damlalar, pervazda biriken kar, şimşekte aydınlanan oda ve gök gürültüsü.</td>
  </tr>
</table>

<p align="center">
  <img src="docs/gorseller/ozet.jpg" alt="Oturum özeti: toplam çalışma, mola, tamamlanan periyot, bugünün toplamı" width="720"><br>
  <b>Özet.</b> Oturum bitince toplam çalışma, mola süresi, tamamlanan periyotlar ve günün toplamı.
</p>

**Ses** dosyadan çalınmaz, tarayıcıda anlık üretilir: odanın uğultusu, yağmur, rüzgâr, damla tıkırtıları,
kuş cıvıltısı, gece cırcır böcekleri, gök gürültüsü. Ses düzeyi üst çubuktan oturum sırasında da değişir.

## Verilerin nerede?

**Hiçbir veri bilgisayarından çıkmaz.** Uygulamanın sunucusu, hesabı, çerezi, analitiği ya da
dış isteği yoktur. Her şey tarayıcının kendi deposunda durur:

| Ne | Nerede | Anahtar |
|---|---|---|
| Oturumlar (başlangıç/bitiş zaman damgaları) | IndexedDB | `odak-kutuphane` veritabanı, `sessions` tablosu |
| Ses açık/kapalı, ses düzeyi | localStorage | `odak-sound`, `odak-ses-duzeyi` |
| Bildirim ve geçiş tercihleri | localStorage | `odak-bildirim`, `odak-oto-gecis` |
| Hava ve saat seçimi | localStorage | `odak-hava`, `odak-saat` |
| "Günü sıfırla" anı | localStorage | `odak-day-reset` |

Bildirim izni yalnızca periyot modunda, "Çalışmaya başla"ya ya da "Dene"ye bastığında istenir; vermezsen uygulama aynen çalışır.

Hepsini silmek için tarayıcıda site verilerini temizlemen yeterli
(Chrome: adres çubuğundaki simge → *Site ayarları* → *Verileri sil*).

> [!NOTE]
> Depolama kapalıysa (gizli pencere, kısıtlı tarayıcı) uygulama yine çalışır, yalnızca kayıt tutmaz.
> Tek dosya sürümüyle web sürümü farklı adreslerden açıldığı için kayıtlarını paylaşmaz.

## Zor durumlar da düşünüldü

Süre bir sayaçla değil **zaman damgalarıyla** tutulur. Arka plan sekmesinin yavaşlaması, sayfanın yenilenmesi
ya da bilgisayarın uyuması süreyi kaydırmaz.

| Durum | Ne olur |
|---|---|
| Sayfa yenilendi ya da kapanıp açıldı | Oturum kaldığı yerden devam eder. |
| Bilgisayar uyudu ya da sekme 3 dakikadan uzun dondu | Dönünce "Tekrar hoş geldin" der ve aranın sayılıp sayılmayacağını sorar. Saymazsan ara, duraklatma olarak işlenir. |
| Periyot modunda uzun süre uzak kalındı | Kaçırılan çalışma/mola geçişleri tam sınır anlarında telafi edilir. |
| Serbest modda 3 saat kesintisiz | "Hâlâ çalışıyor musun?" diye sorar. Hayır dersen soru anından sonrası sayılmaz. |
| Periyot biterken başka sekmedesin | Sayaç durur ve onayını bekler; mola sen yokken başlayıp bitmez. Masaüstü bildirimi gelir ("☕ Mola zamanı"), sekme başlığı yanıp söner. Sayaç bir Web Worker'dan çalıştığı için tarayıcının arka plan yavaşlatması bildirimi geciktirmez. İstersen başlangıç ekranından eski "kendiliğinden geç" davranışına dönebilirsin. |
| İki sekme açık | Sekmeler `BroadcastChannel` ile aynı oturumu paylaşır; ikinci oturum başlamaz. |
| Yarım kalmış eski oturum | Açılışta son görüldüğü anda kapatılır, günün toplamını şişirmez. |
| Telefon ya da tablet | Kamera dik ekrana göre geri çekilir, üst çubuk ve kartlar ekrana sığar; yatay telefonda kartlar yana yaslanıp kendi içinde kayar. Mobil tarayıcılar sayfa bildirimini desteklemediği için bildirim seçeneği gizlenir; onay kartı ve sekme başlığı yine çalışır. |
| WebGL yok ya da sahne çöktü | 2D bir yedek görünüme geçer; zamanlayıcı çalışmaya devam eder. |
| Gece yarısını geçen oturum | Bugünün toplamına yalnızca bugüne düşen kısmı eklenir. |

## Kendi bilgisayarında çalıştır

[Node.js](https://nodejs.org) 20.19 ya da üstü gerekir.

```bash
git clone https://github.com/ninilay/odak-kutuphane.git
cd odak-kutuphane
npm install
npm run dev          # http://localhost:5180
```

| Komut | Ne yapar |
|---|---|
| `npm run dev` | Geliştirme sunucusu; kaydedince sayfa kendiliğinden yenilenir. |
| `npm run build` | Tip kontrolü ve `dist/` içine yayınlanabilir site. |
| `npm run tek-dosya` | Her şeyi tek bir HTML'e gömer (`tek-dosya/index.html`); çift tıklayınca açılır. |

<details>
<summary><b>Geliştirirken işe yarayan adres parametreleri</b></summary>

Yalnızca `npm run dev` ile çalışırken anlamlıdır.

| Parametre | Etkisi |
|---|---|
| `?yudum=hemen` | Karakter 20 saniyede bir kahve içer. |
| `?kus=hemen` | Kuş birkaç saniye içinde gelir. |
| `?poz=mola` / `duraklat` / `bitti` / `calis` | Karakteri o duruşta sabitler. |
| `?kamera=pencere` | Kamerayı cama yaklaştırır. |
| `?kamera=on` | Karakteri önden gösterir. |

</details>

## Nasıl yapıldı?

Sahnedeki her şey kodla üretildi: hazır 3D model, doku ya da ses dosyası yok.
Kitap sırtları, kilim deseni ve bulutlar `canvas` üzerinde çiziliyor; gökyüzü küçük bir shader;
karakterin kollarının fincanı ağza götürmesi için açılar Python'da ileri kinematikle hesaplandı
([`kinematik/`](kinematik/)).

```mermaid
flowchart LR
  UI["Arayüz<br/>React bileşenleri"] -- eylem --> Store["store.ts<br/>Zustand"]
  Store -- "saf hesap" --> Session["session.ts<br/>zaman damgaları"]
  Store <--> DB[("IndexedDB<br/>Dexie")]
  Store <-. BroadcastChannel .-> Tab2["Diğer sekme"]
  Store -- durum --> Scene["3D sahne<br/>React Three Fiber"]
  Store -- durum --> Audio["Web Audio<br/>sentez"]
  Weather["weather.ts<br/>hava + saat"] --> Scene
  Weather --> Audio
```

```
src/
├─ lib/        session.ts (zaman mantığı) · db.ts · sound.ts · weather.ts · notify.ts
├─ store.ts    uygulamanın tek durum kaynağı
├─ components/ kurulum, üst çubuk, özet, sorular, 2D yedek
└─ scene/      kütüphane, karakter, masa, çiçek, kuş, hava ve gökyüzü
```

- 📖 **[GELISTIRME-GUNLUGU.md](GELISTIRME-GUNLUGU.md):** her isteğe karşılık ne yapıldı, ne bozuldu, nasıl düzeltildi.

| Katman | Kullanılan |
|---|---|
| Arayüz | React 19, TypeScript, sade CSS |
| 3D | Three.js, React Three Fiber |
| Durum | Zustand |
| Kayıt | IndexedDB (Dexie), localStorage |
| Ses | Web Audio API |
| Bildirim | Notification API, Web Worker |
| Derleme | Vite, vite-plugin-singlefile |

## Lisans

[MIT](LICENSE)
