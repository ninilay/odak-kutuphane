# Odak Kütüphanesi: Geliştirme Günlüğü

Bu dosya uygulamanın nasıl yapıldığını anlatır: hangi isteğe karşılık ne yapıldı, hangi teknikler kullanıldı, neler bozuldu ve nasıl düzeltildi, her adım nasıl kontrol edildi.

---

## 1. Başlangıç noktası

İstek, bir Claude Doc'taki ön hazırlık planıydı ("3D odak uygulaması: ön hazırlık"). Plandaki ana maddeler:

- Kullanıcı 3D bir kütüphaneye girer, süre seçer, bir karakterle birlikte çalışır.
- Üstte zamanlayıcı, sonda özet.
- İki zamanlayıcı türü:
  - Serbest: yukarı sayar.
  - Periyot: 25/5, 50/10 veya özel sürelerle aşağı sayar.
- Tek oda, sabit kamera, tek karakter, ortam sesi, bugünün toplamı.
- Teknoloji: Vite, React, TypeScript, React Three Fiber (R3F), Zustand, Dexie/IndexedDB. Sunucu yok.
- Dikkat edilecek hata durumları:
  - Sayfa yenilenmesi.
  - Saatlerce unutulan sekme.
  - Bilgisayarın uykuya geçmesi.
  - WebGL'in çalışmaması (2D yedek gerekli).
  - İki sekme birden açık olması.

---

## 2. Mimari (son hâli)

```
odak-kutuphane/
├─ index.html                 Giriş sayfası (lang="tr")
├─ vite.config.ts             Normal geliştirme/derleme ayarı
├─ vite.single.config.ts      Her şeyi tek HTML dosyasına gömen derleme
├─ Odak Kutuphanesi.html      Çift tıklanarak açılan son ürün
└─ src/
   ├─ main.tsx                React'i başlatır
   ├─ App.tsx                 Ana iskelet: tik döngüsü, WebGL kontrolü, ses bağlantısı
   ├─ store.ts                Uygulama durumu (Zustand)
   ├─ styles.css              Koyu, sıcak tema
   ├─ lib/
   │  ├─ session.ts           Zamanlayıcının saf mantığı (zaman damgalı dilimler)
   │  ├─ db.ts                IndexedDB kaydı (Dexie)
   │  ├─ sound.ts             Bütün sesler (Web Audio ile sentez)
   │  └─ weather.ts           Hava ve günün saati seçimi
   ├─ components/             2D arayüz: kurulum kartı, üst bar, özet, diyaloglar…
   └─ scene/                  3D sahne
      ├─ LibraryScene.tsx     Oda, raflar, lamba, sandalye, ışıklar, kamera
      ├─ Character.tsx        Karakter ve duruş animasyonları
      ├─ Desk.tsx             Masa, kitaplar, kupa, buhar
      ├─ FlowerPot.tsx        Saksıda sardunya
      ├─ Bird.tsx             Pencereye konan kuşlar
      ├─ Weather.tsx          Gökyüzü, şehir, yağmur, kar, şimşek, camdaki damlalar
      ├─ env.ts               Hava + saate göre renk/ışık değerleri
      ├─ textures.ts          Kodla çizilen dokular (kilim, kitap sırtı, ahşap…)
      └─ cupState.ts          Kupa elde mi, masada mı (iki bileşen arasında paylaşılır)
```

Toplam yaklaşık 4.300 satır kod. **Hiçbir hazır görsel, model ya da ses dosyası indirilmedi.** Her şey kodla üretiliyor:

- 3D şekiller: kutu, silindir, küre, kapsül, torna (lathe) geometrileri.
- Dokular: tarayıcının `<canvas>` öğesine kodla çiziliyor.
- Sesler: Web Audio ile gürültü ve osilatörlerden sentezleniyor.

### Temel tasarım kararları

**Süre bir sayaçla değil, zaman damgalarıyla tutulur.**
- Her oturum "şu saatte başladı, şu saatte durdu" dilimlerinden oluşur.
- Geçen süre her seferinde bu damgalardan hesaplanır. Bu yüzden:
  - Tarayıcı sekmeyi yavaşlatsa da süre kaymaz.
  - Sayfa yenilense de süre kaybolmaz.
  - Bilgisayar uyusa da süre yanlış sayılmaz.
- Periyot geçişleri tam sınır anında hesaplanır. Saatlerce sonra dönülse bile aradaki bütün periyotlar geriye dönük doğru sayılır.

**Boşluk tespiti.** 3 dakikadan uzun süre tik gelmezse (uyku, kapalı sekme) kullanıcıya sorulur: "Bu süreyi sayayım mı, atlayayım mı?"

**Serbest modda 3 saat kuralı.** Serbest modda 3 saat geçince "Hâlâ çalışıyor musun?" diye sorulur.

**İki sekme.** `BroadcastChannel` ile sekmeler birbirini haberdar eder, aynı anda iki oturum açılmaz.

**WebGL yoksa.** 3D sahne yerine basit bir 2D SVG çizim gösterilir, zamanlayıcı aynen çalışır.

**Arayüz ile sahne birbirini tanımaz.** İkisi de yalnızca store'daki durumu okur: `ready`, `running`, `paused`, `break`, `finished`.

---

## 3. Kronolojik çalışma günlüğü

### Adım 1: İlk sürüm

**İstek:** "bu uygulamayı yapmak istiyorum"

**Yapılanlar:**
- Vite + React + TypeScript projesi kuruldu. Bağımlılıklar: three, @react-three/fiber, zustand, dexie.
- `session.ts` yazıldı. Bütün zamanlayıcı mantığı burada ve React'ten bağımsız, böylece ayrı test edilebiliyor.
- `store.ts` yazıldı. İçinde başlat, duraklat, devam, bitir, tik, soru yanıtlama, tekrar yükleme ve sekmeler arası senkron var.
- 3D oda kuruldu:
  - Raflar ve kitaplar, rastgele ama tohumlu (her açılışta aynı) dizilim.
  - Masa, lamba, sandalye, pencere, ay ve yıldızlar.
  - Karakter.
- Karakterin duruşu duruma göre değişiyor:
  - Çalışırken yazıyor.
  - Duraklatınca arkasına yaslanıyor.
  - Molada dinleniyor.
  - Bitince geriniyor.
- Lamba ışığı ve ortam ışığı da duruma göre yumuşakça değişiyor (`THREE.MathUtils.damp`).
- Ortam sesi: kahverengi gürültüden yapay bir kütüphane uğultusu. Periyot sonunda kısa bir çan.

**Kontrol:**
- Zamanlayıcı mantığı bir Node betiğiyle test edildi:
  - Periyot sınırında geçiş: geçti.
  - 100 dakikalık boşluktan sonra 3 periyot ve 83 dakika çalışma: geçti.
  - Boşluğu atlayınca 10 dakika kalması: geçti.
  - Bitirme: geçti.
- Tarayıcıda denendi: başlatma, duraklatma duruşu, sayfa yenileyince devam etme, özet ekranı.

### Adım 2: "Bilgisayarımda açamadım"

**Sorun:** Proje bir geliştirme sunucusu gerektiriyordu. Dosyaya çift tıklayınca çalışmıyordu.

**Çözüm:**
- `vite-plugin-singlefile` ile bütün kod tek bir HTML dosyasına gömüldü: `npm run tek-dosya`.
- Ortaya çıkan `Odak Kutuphanesi.html` internetsiz de çalışıyor.

**Yol üstündeki hata ve düzeltmesi:**
- Dosya `data:`/`file:` adresinden açılınca tarayıcı `localStorage` erişimini engelleyip hata fırlatıyordu ve uygulama çöküyordu.
- Bütün `localStorage` ve IndexedDB çağrıları `try/catch` ile sarıldı. Depolama kapalıysa uygulama yine çalışıyor, sadece kaydetmiyor.

### Adım 3: Etnik halı, gerçekçi kitaplık, sesi sonradan kapatma

**Kilim:**
- `textures.ts` içinde canvas'a kodla çizildi.
- Kenar bordürleri, ortada madalyonlar, "koç boynuzu" kancaları, uçlarda püsküller var.
- Renkler: aşı boyası kırmızısı, lacivert, okra, krem, yeşil.

**Kitaplık:**
- Seriler (aynı cilt ve boyda yan yana kitaplar).
- Yatık ve yaslanmış kitaplar, yatay kitap yığınları, küçük vazolar.
- 12 renk × 4 sırt stili: şeritler, yaldızlı bantlar, etiketler.

**Ses düğmesi:**
- Üst bara hoparlör simgesi eklendi. Ses oturum sırasında da açılıp kapatılabiliyor.
- Tercih kaydediliyor.

**Hata ve düzeltme:** Kilim kancaları ilk sürümde motiften kopuk havada duruyordu. Konum ve renkleri düzeltildi.

### Adım 4: Daha gerçekçi karakter, masa ve çiçek

**Karakter:**
- Yuvarlatılmış gövde (torna geometrisi) ve kapsül kollar.
- Kafa: göz, kaş, burun, dudak, kulak ve yuvarlak gözlük.
- Saç: topuz, yan perçem.
- Örgü kazak dokusu.

**Masa:**
- Tornalanmış ayaklar ve çekmeceler, pirinç kulplar.
- Deri altlık.
- Sayfaları kıvrık açık kitap, kalemlik, defter.

**Çiçek:**
- Pişmiş toprak saksı ve tabağı.
- 15 sardunya yaprağı, çiçek salkımları.
- Hafif sallanma animasyonu.

**Hatalar ve düzeltmeler:**
- Saç yüzü kapatıyordu, kâkül boynuz gibi görünüyordu. Saç çizgisi yükseltildi, kâkül yerine tek yan perçem kondu.
- Karakter lambaya karşı kapkara bir siluet kalıyordu. Kamera tarafından yumuşak bir dolgu ışığı eklendi.
- Masadaki kitaplar yatık olacakken dik duruyordu. Dönüş açısı düzeltildi.
- Kamera çok yakındı, sandalye karakteri kapatıyordu. Kamera geri çekildi, sandalye sırtı alçaltıldı.

### Adım 5: "Kolu masaya giriyor" ve günü sıfırlama

**Kol sorunu:**
- Açılar gözle ayarlandığı için ön kol masa yüzeyinin içinden geçiyordu.
- Çözüm **ileri kinematik** hesabıyla bulundu:
  - Omuz → dirsek → el zinciri, Python'da küçük bir betikle hesaplandı.
  - Ön kolun masa yüzeyinin altına inmediği açılar seçildi: masa üstü y = 0,79 m, kolun en alçak noktası y ≥ 0,834 m.

**Günü sıfırla:**
- "Bugün: X" yazısının yanına bir bağlantı ve onay adımı eklendi.
- Kayıtlar silinmiyor. Sadece "bugün" sayımı sıfırlandığı andan itibaren başlıyor (`dayResetAt`).
- Diğer sekmeler de `storage` olayıyla haberdar oluyor.

**Kontrol:** 12 dakikalık toplam 0'a indi, sayfa yenilense de 0 kaldı.

### Adım 6: Kahve yudumu, buhar, pencereye gelen kuşlar

**Kupa ve buhar:**
- Kupa torna geometrisiyle yapıldı, içinde kahve yüzeyi var.
- Buhar: 7 yarı saydam "sprite" sırayla yükselip sönüyor.

**Yudum:**
- Karakter kupayı masadan alıyor, kaldırıyor, içiyor ve geri koyuyor.
- Kupa elde iken masadaki kopyası gizleniyor (`cupState`).

**Kuşlar:**
- Dört tür: karga, saksağan, güvercin, serçe. Her birinin kendi renkleri, kuyruk uzunluğu ve gaga boyu var.
- Kuşun kanat çırpan, kuyruğu yelpaze şeklinde bir modeli var.
- Ziyaret dört evreden oluşuyor:
  1. Uçarak gelir.
  2. Pervaza konar.
  3. Yaklaşık 4 saniye bize bakar. Bu sırada başını kesik hareketlerle çevirir, yana eğer, bir kez gagalar, küçük bir sekme yapar.
  4. Uçup gider.

**Hata ve düzeltme:** Saksağanın kuyruğu çubuk gibiydi. Yelpaze biçimli bir koniye çevrildi.

### Adım 7: "Kupadan içemiyor" ve zamanlama

**Sorun:**
- Kupa ağza değil, ağzın 12–20 cm sağına gidiyordu.
- Sebep: omuz sadece iki eksende dönüyordu. Bu kolla kupayı ağzın önüne getirmek geometrik olarak imkânsızdı.

**Çözüm:**
- Omza üçüncü bir dönüş ekseni eklendi.
- Python’da 400.000 rastgele açı denendi. Her deneme için kontrol edilenler:
  - Kupa ağzın önüne ne kadar yakın?
  - Kol gövdenin ya da kafanın içinden geçiyor mu?
  - Dirsek göğsün önünde ve omuz hizasının altında mı?
- Sonuç: kupa ağzın ~2 cm yakınına geldi.

**Kupanın eğimi:**
- Kupa kolun açısından bağımsız olarak hep dik duruyor, içerken ağza doğru eğiliyor.
- Bu, kolun dünya dönüşünü ters çevirip kupaya kendi eğimini vererek yapıldı (quaternion).

**Zamanlama (istek üzerine):**
- Yudum: oturum başlar başlamaz, sonra her 30 dakikada bir.
- Kuşlar: oturumun 10. dakikasında, sonra 30 dakikada bir. Sadece oturum açıkken.

**Kontrol:**
- Önden kamera ile oturum başlatıldı. Kupanın dudağa geldiği görüldü.
- 10. dakikayı beklememek için test oturumunun başlangıç saati IndexedDB'de 9 dk 55 sn geriye alındı. Karga tam zamanında geldi.

### Adım 8: Hava durumu, günün saati, yağmur damlaları ve sesler

**İstek:** Yağmur sesi, camda yağmur damlaları, havanın hep karanlık olmaması.

**Seçim:**
- Hava: Otomatik, Açık, Bulutlu, Yağmurlu, Fırtınalı, Karlı.
  - "Otomatik" havayı 15 dakikalık dilimlere göre seçiyor.
  - Seçim deterministik (aynı dakikada her sekme aynı havayı görür).
  - Kışın kar ihtimali var.
- Günün saati: Gerçek saat, Sabah, Öğle, Akşam, Gece.

**Görüntü (`Weather.tsx`, `env.ts`):**
- **Gökyüzü:** iki renkli geçiş, küçük bir shader ile çiziliyor.
- **Güneş ve ay:** parıltılı güneş; gece ay ve yıldızlar.
- **Bulutlar:** canvas'ta yumuşak dairelerden çizilip rüzgârla kayıyor.
- **Uzaktaki şehir:** çatılar, bacalar, bir kubbe ve bir minare. Akşam ve gece pencereleri yanıyor.
- **Yağmur:** 700 eğik çizgi. Fırtınada daha uzun ve daha eğik.
- **Kar:** 420 tane, salınarak düşüyor. Pervazda kar birikiyor, cam kenarları buzlanıyor.
- **Şimşek:**
  - Gökyüzü ve oda çift çakmayla aydınlanıyor.
  - Gök gürültüsü 0,4–3 saniye gecikmeyle geliyor. Gecikme şimşeğin uzaklığına göre değişiyor.
- **Camdaki damlalar:** küçük bir 2D simülasyon.
  - Damlalar rastgele düşüyor, üst üste gelenler birleşiyor.
  - Büyüyenler aşağı akıyor, arkalarında küçük damlacık izi bırakıyor ve yoldaki damlaları yutuyor.
  - Yağmur durunca yavaşça kuruyorlar.
  - Her damla önceden çizilmiş bir "damla" resmi: koyu kenar, altta kırılan ışık, üstte parlama.
- **Geçişler:** bütün değerler hedefe doğru yaklaşık 4 saniyede kayıyor, hava değişimi ani olmuyor.
- **Odanın ışığı:** pencereden gelen ışık havaya göre değişiyor. Gündüz parlak, akşam turuncu, gece soğuk mavi, kapalı havada loş.

**Sesler (`sound.ts`, hepsi sentez):**
- **Yağmur:** pembe gürültü süzgeçten geçirilerek hışırtı; kahverengi gürültüyle çatıdaki boğuk uğultu; rastgele zamanlarda cama vuran kısa "tık" sesleri.
- **Rüzgâr:** frekansı ve şiddeti yavaşça dolaşan bant geçiren süzgeç.
- **Gök gürültüsü:** önce çatırtı (yakınsa), sonra derinden yuvarlanan, birkaç kez kabarıp sönen alçak gürültü.
- **Kuş cıvıltısı:** hızlı frekans kaymalı kısa notalar.
- **Cırcır böceği:** ~4,5 kHz'de üçlü vuruşlar.

**Kontrol:** Pencereyi yakından gösteren bir önizleme kamerası eklendi (`?kamera=pencere`). Öğle, gün batımı, yağmurlu gece, fırtınalı akşam ve karlı gündüz tek tek görüntülendi.

**Düzeltmeler:**
- Kalın bulut arkasında ay keskin bir daire olarak görünüyordu, gizlendi.
- Kar taneleri çok soluktu, büyütüldü ve karlı gökyüzü biraz koyulaştırıldı.

### Adım 9: Kar içeri giriyor, ses düzeyi, dinlenme duruşu

**Kar odaya giriyordu:**
- Bazı kar taneleri duvarın 3 cm önünde (oda tarafında) oluşuyordu.
- Sahnede noktalar her zaman kameraya dönük çizildiği için bu taneler duvarın üstünde görünüyordu.
- Taneler yalnızca duvarın dışında oluşacak şekilde düzeltildi.

**Ses düzeyi:**
- Bütün seslerin geçtiği tek bir ana kanal eklendi.
- Başlangıç kartına ve üst bara kaydırıcı kondu.
- Kulak sesi logaritmik duyduğu için kaydırıcı değerinin karesi kullanılıyor. Böylece ortası gerçekten "yarı ses" gibi geliyor.
- Değer kaydediliyor. Ses kapalıyken kaydırıcıyı çekmek sesi açıyor.

**Mola duruşu:**
- Molada kollar dümdüz aşağı sarkıyordu, her 10 saniyede bir iki kol havaya kalkıyordu.
- Yeni duruş: dik oturuyor, ön kollar masada, eller önde birleşik.
- Kol açıları yine ileri kinematikle hesaplandı (`rest.py`). Sol omza da üçüncü eksen eklendi.

**Duraklat duruşu ("moladaki duruşu değişmemiş"):**
- Kullanıcının kastettiği Duraklat'a basınca gelen duruştu.
- Orada eller başın arkasına gidecekken kollar havaya açılmış "teslim oluyorum" gibi duruyordu.
- Python'da 800.000 deneme yapıldı (`behind.py`). Aranan koşullar:
  - Eller başın arkasında, topuz hizasında buluşsun.
  - Dirsekler yanlara açılsın.
  - Kollar kafanın içinden geçmesin.
- Sol kol sağın aynası olarak hesaplandı.

**Kontrol:** Önden ve arkadan görüntülendi.

### Adım 10: GitHub'a hazırlık ve veri incelemesi

- README, ekran görüntüleri ve kısa bir GIF eklendi. Görseller, ayrı bir tarayıcı profiliyle (kullanıcının verisine dokunmadan) uygulamanın kendisinden çekildi.
- `.gitignore`, `.gitattributes`, MIT lisansı ve GitHub Pages iş akışı eklendi. Derleme çıktıları ve tek dosya HTML depoya girmiyor; Pages her gönderimde yeniden üretiyor.
- **Veri katmanında bulunan ve düzeltilen sorunlar:**
  - Yarım kalmış ikinci bir "çalışıyor" oturum günün toplamını kalıcı olarak şişirebiliyordu. Açılışta son görüldüğü anda kapatılıyor.
  - localStorage'daki hava, saat ve ses değerleri doğrulanmadan kullanılıyordu; bozuk bir değer sahneyi çökertebiliyordu. Artık yalnızca bilinen değerler kabul ediliyor.
  - `crypto.randomUUID` yerel ağdan `http://` ile açılınca yok; yedek kimlik üretici eklendi.
  - 2 günden eski ama hâlâ açık oturum günün toplamına girmiyordu; bellekteki oturum her zaman hesaba katılıyor.
- **Kontrol:** Sahte bozuk verilerle (iki aktif oturum, geçersiz tercihler, gelecekteki sıfırlama zamanı) tarayıcıda denendi.

### Adım 11: Arka planda mola bildirimi

**Sorun:** Periyot modunda sekme arka plandayken çalışma süresi bitince uygulama hiçbir uyarı vermeden molaya geçiyordu. Ses kapalıysa kullanıcının bundan haberi olmuyordu.

**Yapılanlar:**
- Sekme arka plandaysa aşama değişiminde masaüstü bildirimi: "☕ Mola zamanı" ve "📚 Mola bitti". Moladan dönüş bildirimi kapatılana kadar ekranda kalıyor. Tıklanınca uygulamaya dönülüyor.
- İzin, "Çalışmaya başla"ya basınca isteniyor (tarayıcılar izin penceresini yalnızca bir tıklamanın içinden açıyor). Başlangıç kartında periyot seçiliyken açılıp kapatılabilen bir seçenek var; tercih kaydediliyor. Tarayıcı engellemişse ne yapılacağı yazıyor.
- **Zamanında gelmesi için:** Chrome arka plandaki sekmenin zamanlayıcılarını dakikada bire kadar yavaşlatabiliyor; bu bildirimin bir dakika geç gelmesi demekti. Tik artık küçük bir Web Worker'dan geliyor; worker kurulamazsa eski `setInterval`'e düşülüyor.
- Sekme başlığı kalan süreyi ve aşamayı gösteriyor (`📚 12:34`, `☕ 04:10 Mola`); başka sekmedeyken de görülebiliyor.
- İki sekme açıksa aynı `tag` kullanıldığı için tek bildirim görünüyor.

**Kontrol:**
- Bildirim izni verilmiş bir test tarayıcısında, oturum gerçekten arka plandaki bir sekmede bırakıldı: çalışma bitince "Mola zamanı" bildirimi geldi, başlık `☕ Mola` oldu.
- Sekme öndeyken bildirim gösterilmediği doğrulandı.
- Tek dosya sürümü `file://` ile açılıp sayacın worker üzerinden çalıştığı doğrulandı.

### Adım 12: "Bildirim vermeden mola başlayıp bitiyor"

**Sorun:** Bildirim eklendikten sonra da kullanıcı, molanın haber vermeden başlayıp bittiğini gördü. Olası nedenler:
- Sekme öndeyken bildirim tasarım gereği gösterilmiyordu.
- İzin penceresi kapatılmış ya da reddedilmiş olabilir.
- Windows'un "Rahatsız etmeyin" modu bildirimleri susturuyor olabilir.

Bildirime güvenmek tek başına yetmiyordu: hangi nedenle olursa olsun, kullanıcı yokken mola başlayıp bitebiliyordu.

**Çözüm: geçiş kullanıcının onayına bağlandı.**
- Periyot modunda süre dolunca oturum sınırda duraklatılıyor ve `awaiting` alanı sıradaki aşamayı tutuyor. Bekleme süresi ne çalışmaya ne molaya sayılıyor.
- Ortada bir kart çıkıyor ("☕ Mola zamanı" / "📚 Mola bitti"). Üst çubukta sayaç, başlayacak aşamanın tam süresini gösteriyor ve öne çıkan bir "Molaya başla" / "Çalışmaya dön" düğmesi var.
- Sekme başlığı onay beklerken yanıp sönüyor. Bildirim "başlatmak için tıkla" diyor ve kapatılana kadar ekranda kalıyor.
- Başlangıç kartına "Mola ve dönüşü ben başlatayım" seçeneği eklendi; varsayılan olarak açık. Kapatılırsa eski kendiliğinden geçiş davranışı geri geliyor. Seçim oturuma yazılıyor, böylece iki sekme aynı davranıyor. Eski kayıtlar eskisi gibi kendiliğinden geçiyor.
- Bildirimlerin gerçekten göründüğünü kontrol etmek için bir "Dene" düğmesi eklendi.

**Kontrol:**
- 1/1 dakikalık periyot gerçek arayüzden başlatıldı ve sekme arka plana alındı.
- 1 dakika sonra bildirim geldi ve sayaç 01:00'da "Mola zamanı" olarak durdu.
- 20 saniye sonra hâlâ bekliyordu.
- "Molaya başla"ya basınca mola başladı.

### Adım 13: Telefon ve tablet

Telefon (390×844), tablet (820×1180) ve yatay telefon (844×390) boyutlarında, dokunmatik ekran taklidiyle bütün akış (kurulum, çalışma, onay kartı, özet) denendi.

**Bulunan sorunlar ve düzeltmeler:**
- **Dik telefonda üst çubuk ekrandan taşıyordu.** Sayaç soldan, "Bitir" sağdan kesiliyordu. 480 px altında boşluklar daraltıldı ve ses kaydırıcısı gizlendi; ses açma/kapama düğmesi duruyor, düzeyi telefonun kendi tuşları ayarlıyor. Hava paneli ekrana sabitlendi. Çentikli ekranlar için güvenli alan payı eklendi.
- **Yatay telefonda kurulum kartı sığmıyordu.** 390 px yüksekliğe 610 px'lik kart düşüyordu ve "Çalışmaya başla" düğmesine ulaşılamıyordu. Kartlar artık ekran yüksekliğini aşınca kendi içinde kayıyor; alçak yatay ekranda sağa yaslanıyor.
- **Mobil tarayıcılarda sayfa bildirimi yok.** iOS Safari'de hiç yok, Android Chrome'da yalnızca service worker ile mümkün. Bu yüzden dokunmatik cihazlarda bildirim seçeneği gizlendi. Onay kartı sayesinde mola orada da habersiz başlamıyor.

---

Kol açılarını bulan Python betikleri `kinematik/` klasöründe: `arm.py` (yazma, masaya girmeme), `reach.py` (kupaya uzanma), `drink.py` (kupayı ağza getirme), `rest.py` (mola), `behind.py` (duraklat).

---

## 4. Tekrar eden çalışma yöntemi

Her istekte aşağı yukarı aynı döngü izlendi:

1. **Mevcut kodu oku:** değişecek dosyalar ve bağlı oldukları yerler.
2. **Değiştir:** küçük ve hedefli düzenlemeler. Gerektiğinde yeni dosya (ör. `Weather.tsx`).
3. **Tür kontrolü:** `npx tsc -b --noEmit`. TypeScript hata verirse önce o düzeltilir.
4. **Tarayıcıda gör:**
   - Geliştirme sunucusu (`npm run dev`, port 5180) uygulama içindeki tarayıcı panelinde açılır.
   - Ekran görüntüleri alınır, konsol hataları okunur.
   - Hızlı kontrol için önizleme parametreleri kullanılır (aşağıda).
5. **Geometri sorunlarında hesapla:** kol, kupa gibi "bir yere değmeli ama içinden geçmemeli" sorunlarında gözle ayar yerine Python'da ileri kinematik ve rastgele arama.
6. **Tek dosyayı yenile:** `npm run tek-dosya`, ardından `Odak Kutuphanesi.html` dosyasının üzerine kopyala ve açılıp hata vermediğini kontrol et.

### Önizleme parametreleri (yalnızca geliştirme sunucusunda)

| Parametre | Ne yapar |
|---|---|
| `?kamera=on` | Karakteri karşıdan yakın gösterir |
| `?kamera=kus` | Pencere pervazına yakından bakar |
| `?kamera=pencere` | Pencerenin tamamını gösterir |
| `?kus=hemen` | Kuşlar birkaç saniye arayla gelir |
| `?yudum=hemen` | Karakter 20 saniyede bir kahve içer |
| `?poz=mola` / `duraklat` / `bitti` / `calis` | Duruşu doğrudan gösterir |

### Çalıştırma komutları

```powershell
npm run dev
```

```powershell
npm run tek-dosya
```

---

## 5. Bilinen sınırlar

- **Sesler:** geliştirme ortamında kulakla dinlenemedi. Sadece kodun hatasız çalıştığı ve ayarların kaydedildiği doğrulandı.
- **Uzun aralıklar:** 40. dakikadaki ikinci kuş ve 30. dakikadaki ikinci yudum canlı izlenmedi. İkisi de ilkleriyle aynı hesaba dayanıyor.
- **Ses izni:** tarayıcılar ilk tıklamadan önce ses çalmaya izin vermiyor. Ses ilk tıklamada başlıyor.
