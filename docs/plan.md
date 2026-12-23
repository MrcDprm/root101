# Root 101: plan

Root 101, bilgisayar mühendisliğinin dört temel dersini her konusuyla adım adım animasyonla anlatan bir site: Bilgisayar Ağları, Bilgi Güvenliği ve Kriptografi, Sızma Testleri, İşletim Sistemleri. Belli bir okula ya da döneme bağlı değil; içerik standart ders kitaplarının konu sırasıyla kurulur, haftalara değil ünitelere bölünür. Ana dil Türkçe, İngilizce de var; terim adları İngilizce kalır.

Kitle: bilgisayar mühendisliği ve yazılım öğrencileri, konuyu kendi başına derinlemesine öğrenmek isteyen herkes.

Ders sırası: Bilgisayar Ağları, Bilgi Güvenliği ve Kriptografi, Sızma Testleri, İşletim Sistemleri. Ağlar ilk, çünkü güvenlik dersleri onun üstüne kuruluyor. Sızma testleri içeriği kavramsal ve simülasyondur; gerçek hedeflere yönelik araç içermez.

## Bilgisayar Ağları: konu dökümü taslağı

Kaynak sırası: Kurose ve Ross, Computer Networking: A Top-Down Approach ve Tanenbaum, Computer Networks. Üniteler katman katman. Okul müfredatı ile kontrol edildi, uygulama katmanı ve kablosuz ağlar eklendi.

Her konu bir sayfa. Her sayfada bir Wireshark paneli var: sahnede gezen paketin gerçek alanları ve baytları, Wireshark'ta göründüğü gibi. Öğrenci animasyonda gördüğünü kendi bilgisayarında Wireshark'ı açınca birebir tanır.

### 1. Temeller: 9

| Konu | Animasyonda ne görünür |
|---|---|
| Haberleşme modeli | Mesaj kaynaktan çıkar, bitlere ve sinyale dönüşür, yolda gürültü eklenir, alıcıda geri çözülür |
| Analog ve sayısal | Aynı veri analog ve sayısal sinyal olarak yan yana |
| Bant genişliği, veri hızı ve gecikme | Boru benzetmesi: genişlik ve uzunluk kaydırıcıları, dosyanın varış süresi |
| Ağ türleri | PAN, LAN, MAN ve WAN ölçek haritası |
| Topolojiler | Bus, star, ring, mesh, tree; bir bağlantıyı koparınca ağın neresi etkilenir |
| İstemci sunucu ve eşler arası | Aynı dosyanın iki modelde dağıtılması, sunucu yükü sayacı |
| Paket ve devre anahtarlama | Aynı trafik iki yöntemle, hat kullanımı ve bekleme |
| Gecikme türleri | İşleme, kuyruk, iletim ve yayılma gecikmesi; kuyruk dolunca paket düşer |
| İnternet mimarisi | Ağların ağı: ev, yerel ISS, bölgesel ISS, omurga, IXP |

### 2. Katmanlı mimari: 3

| Konu | Animasyonda ne görünür |
|---|---|
| OSI modeli | Yedi katman, her katmanın görevi ve cihazı |
| TCP/IP modeli | OSI ile katman katman eşleme |
| Kapsülleme | Veri aşağı inerken her katman başlık ekler, karşı tarafta başlıklar sırayla soyulur |

### 3. Fiziksel katman: 7

| Konu | Animasyonda ne görünür |
|---|---|
| İletim ortamları | Bükümlü çift, koaksiyel, fiber, kablosuz; mesafe kaydırıcısı ile zayıflama; fiberde tam iç yansıma |
| Seri ve paralel iletim | Aynı bayt tek hattan sırayla ve sekiz hattan aynı anda gider |
| Senkron ve asenkron iletim | UART çerçevesi: başlangıç biti, veri, eşlik, bitiş biti |
| Hat kodlama | NRZ ve Manchester, aynı bit dizisi iki kodlamada |
| Modülasyon | Bit dizisi taşıyıcı dalgaya ASK, FSK, PSK ve QAM ile biner; bit dizisi değiştirilebilir |
| İletim modları | Simplex, half-duplex ve full-duplex aynı iki cihaz üzerinde |
| Kanal kapasitesi | Nyquist ve Shannon: bant genişliği ve gürültü kaydırıcısı ile kapasite |

### 4. Veri bağı katmanı: 13

| Konu | Animasyonda ne görünür |
|---|---|
| Çerçeveleme | Bit doldurma: bayrak deseni veride geçince araya bit eklenir |
| Eşlik ve checksum | Tek bit bozulunca yakalanır, iki bit bozulunca kaçar |
| CRC | Polinom bölmesi adım adım; alıcı kalanı kontrol eder |
| Hamming kodu | Bozulan bitin yeri bulunur ve düzeltilir |
| Akış ve hata kontrolü | Stop-and-wait, Go-Back-N ve Selective Repeat; kayıp çerçeveyi kullanıcı seçer |
| MAC adresi ve Ethernet çerçevesi | Çerçevenin alanları tek tek |
| CSMA/CD | İki cihaz aynı anda gönderir, çarpışma, rastgele bekleme |
| Hub ve switch | Hub her porta yollar, switch sadece hedefe |
| Switch MAC tablosu | Switch trafiği izleyerek tablosunu öğrenir |
| ARP | IP'den MAC bulma: yayın, yanıt, önbellek |
| VLAN ve trunk | Aynı switch üzerinde ayrı ağlar, 802.1Q etiketi |
| Spanning Tree | Döngülü ağda yayın fırtınası, STP bazı portları kapatıp döngüyü kırar |
| Kablosuz LAN ve CSMA/CA | Gizli terminal problemi, RTS ve CTS ile çözüm |

### 5. Ağ katmanı: 14

| Konu | Animasyonda ne görünür |
|---|---|
| IPv4 adresi ve alt ağ maskesi | Adres bitlerinin ağ ve cihaz kısmına ayrılması |
| Alt ağlara bölme | Bir ağın eşit ve farklı boyutlu alt ağlara bölünmesi |
| CIDR hesaplayıcı | Adres ve önek girilir, ağ adresi, yayın adresi ve cihaz aralığı bit bit hesaplanır |
| IP paket başlığı ve parçalama | Büyük paket MTU'ya göre parçalanır, hedefte birleşir |
| DHCP | Discover, Offer, Request, Ack |
| NAT | Evdeki cihazlar tek dış IP'yi paylaşır, dönüşüm tablosu |
| Yönlendirme tablosu | En uzun önek eşleşmesi ile çıkış seçimi |
| Distance vector ve RIP | Bellman-Ford tur tur; hat kopunca sonsuza sayma sorunu |
| Link state ve OSPF | Dijkstra adım adım, en kısa yol ağacı |
| BGP | Otonom sistemler arası yol vektörü ve politika |
| ICMP ve traceroute | TTL her durakta azalır, süresi dolan paketin dönen mesajı yolu ortaya çıkarır |
| IPv6 adresi | Kısaltma kuralları, adres türleri |
| IPv6 başlığı | IPv4 başlığı ile yan yana |
| IPv6'ya geçiş | Dual stack ve tünelleme |

### 6. Taşıma katmanı: 6

| Konu | Animasyonda ne görünür |
|---|---|
| Port ve çoğullama | Aynı makinede gelen segment doğru uygulamaya |
| UDP | Başlık ve gönderim, kayıp olursa kaybolur |
| TCP bağlantısı | Üçlü el sıkışma ve dörtlü kapanış |
| Güvenilir iletim | Sıra numarası, ACK, zaman aşımı ve yeniden gönderim |
| Akış kontrolü | Alıcı penceresi dolunca gönderici yavaşlar |
| Tıkanıklık kontrolü | Slow start ve AIMD grafiği, kayıpta pencere düşer |

### 7. Uygulama katmanı: 4

| Konu | Animasyonda ne görünür |
|---|---|
| DNS | Sorgu resolver, kök, TLD ve yetkili sunucudan geçer; önbellek |
| HTTP | İstek ve yanıt satır satır, kalıcı ve kalıcı olmayan bağlantı farkı |
| E-posta | SMTP ile gönderim, IMAP ile okuma, sunucular arası yolculuk |
| Soket programlama | İstemci ve sunucu soketi: bind, listen, accept, connect, send, receive |

### Karşılaştırmalar: 6

OSI ve TCP/IP, hub ve switch, CSMA/CD ve CSMA/CA, distance vector ve link state, IPv4 ve IPv6, TCP ve UDP.

Toplam: 56 konu ve 6 karşılaştırma.

## Konu sayfasının anatomisi

CIDR önizlemesi ile onaylandı.

1. Başlık: İngilizce terim, Türkçe karşılığı, ünite, zorluk, süre, adım sayısı
2. Önce bunları bil: ön koşul konular
3. Tek cümlelik tanım
4. Adım adım animasyon: 6-12 adım, oynat, duraklat, adım çubuğu
5. Gerçek görünüm paneli: konuya göre Wireshark, terminal, ara değerler ya da süreç tablosu
6. Hesap kutusu: formülü olan konularda, sahnedeki değerlerle canlı
7. Kendin dene: adımlardan sonra serbest oyun alanı, hatalı girdiye açık uyarı
8. Çözümlü sınav sorusu: çözüm adım adım açılır
9. Kendini sına: 3-5 soru, her cevabın açıklaması
10. Kitapta nerede: bölüm numaraları baskısıyla doğrulanarak yazılır
11. İlgili konular, önceki ve sonraki konu

## Diyagram dili

### Bilgisayar Ağları için yedi sahne türü

Bazı konular iki tür kullandığı için toplam 56'yı geçer.

| Sahne türü | Ne çizer | Konu |
|---|---|---|
| Ağ sahnesi | Cihazlar, hatlar, gezen paketler, cihaz üstü tablolar: MAC, ARP, NAT, yönlendirme | 22 |
| Sıra şeması | İki ya da daha fazla zaman çizgisi, aralarında eğik mesaj okları | 10 |
| Bit ızgarası | Bit ve bayt hücreleri, renkli bölgeler, satırlar arası işlem | 11 |
| Başlık yapısı | Protokol başlığının alanları 32 bitlik satırlarda | 6 |
| Sinyal | Kare dalga, sinüs, gürültü, modüle edilmiş dalga | 6 |
| Grafik | Zamana bağlı çizgi grafiği | 4 |
| Katman yığını | Üst üste katmanlar, aşağı inen ve yukarı çıkan veri | 3 |

Başlık yapısı ile Wireshark paneli aynı veriden beslenir: bir protokolün alan tanımı bir kez yazılır, hem çizim hem panel ondan üretilir.

### Sonraki derslerin ekleyeceği türler

- Kriptografi: bayt matrisi, AES durum matrisi gibi; sıra şeması ve ağ sahnesi tekrar kullanılır
- Sızma testleri: saldırı akış şeması; ağ sahnesi ve terminal tekrar kullanılır
- İşletim sistemleri: Gantt çizelgesi, bellek haritası, durum makinesi, çok iş parçacıklı kod izleyici

### Ortak arayüz parçaları

Adım motoru, kaydırıcı ve girdi kontrolleri, sayaç, hesap kutusu, terminal paneli, Wireshark paneli, adım adım çözüm, soru bileşeni, iki sahneyi eş zamanlı oynatan karşılaştırma görünümü.

### Adımlar nasıl tarif edilir

- Durum tabanlı: her adım sahnenin o andaki halini tarif eder, animasyonu değil. Geçişleri motor kendisi üretir. Geri düğmesi ve adıma atlama bu sayede kendiliğinden çalışır, katkı verenin hareket kodu yazması gerekmez.
- Üç seviye:
  1. Elle yazılan adımlar: konuların çoğu. Sadece veri.
  2. Hesaplanan adımlar: Dijkstra, Bellman-Ford, CRC, Hamming, Go-Back-N, CIDR gibi algoritmik konularda adımları algoritmanın kendisi üretir. Kullanıcı girdiyi değiştirince adımlar yeniden üretilir, kendin dene bölümü bu sayede bedavaya gelir. Bu algoritmalar kitaptaki örneklerin bilinen cevaplarıyla birim test edilir, sitede yanlış sayı gösterilmez.
  3. Serbest araçlar: hesaplayıcı gibi tamamen kodla yazılan etkileşimli parçalar.

## Görsel kimlik

Dış çizgili izometrik SVG çizim.

- **Çizim:** izometrik açı, her nesnede koyu dış çizgi #26303a, yüzler üç tonla boyanır: üst açık, sol ön orta, sağ koyu. Işık sol üstten gelir. 3D motoru ve canvas yok, sahneler düz SVG; telefonda da akıcı.
- **Sahne:** ızgara yok. Zemin bir çalışma masasının üstüdür. Masada defter, kalem, kupa gibi birkaç küçük eşya olabilir, ama sahneyi kalabalıklaştırmayacak kadar.
- **Cihaz kütüphanesi:** switch, router, dizüstü bilgisayar, sunucu, kablo ve paket bir kez çizilir, bütün konular bunları dizer. Cihazlar gerçek ayrıntılarıyla tanınır: portlar, altın pinler, LED'ler, antenler, klavye, delikli ön panel. Simge küp kullanılmaz.
- **Renk:** cihazlar gerçek renklerinde. Anlam taşıyan renkler sabit: istek amber, cevap yeşil, atılan paket kırmızı. Kablolar dört renk: mavi, sarı, yeşil, gri.
- **Yazı:** metinde Figtree, IP, MAC ve komut gibi teknik değerlerde IBM Plex Mono. İkisi de OFL lisanslı olmalı; Türkçe harfler ve lisans kurulumda doğrulanır, yazı tipleri siteyle birlikte sunulur.
- **Hareket:** sahnede yalnızca anlatılan şey hareket eder: paket, yanıp sönen LED, dolan tablo. Hareketi azaltma ayarında adımlar hareketsiz gösterilir.
- **designed-to-scale'den alınmayanlar:** altıgen küpler, krem ızgaralı kağıt, her yerde mono yazı, piyon insanlar, Pratik, Tasarım Lab ve Kopya kağıtları bölüm adları.

### Üst üste binme kuralları

1. Etiket ve terminal balonları hiçbir cihazın, kablonun ya da başka bir etiketin üstüne binmez. Her sahnede etiketler için ayrılmış boş alanlar vardır.
2. Balonun bağlantı çizgisi hiçbir cihazın üstünden geçmez.
3. Kablolar cihazların içinden geçmez. İki kablo kesişecekse biri açıkça diğerinin üstünden geçer.
4. Aynı anda birden fazla paket yan yana geliyorsa etiketleri kayar ya da tek etiket gösterilir.
5. Çizim sırası derinliğe göredir: arkadaki önce çizilir.
6. Telefon genişliğinde balonlar sahnenin altına iner.
7. **Otomatik test:** her konunun her adımının son halinde etiket, balon ve cihaz kutuları hesaplanır. Kesişme varsa test kırılır. Test hem masaüstü hem telefon genişliğinde çalışır. Konu bu test geçmeden yayına girmez.

## Teknoloji ve mimari

Site sunucusuz ve statiktir. Hesap, veritabanı ya da gizli anahtar yoktur. Her konu derlemede üretilen kendi HTML sayfasına ve kendi adresine sahiptir: `/arp/`, `/en/arp/`. designed-to-scale'deki `#/konu` adresleri arama motorunda ayrı sayfa olarak görünmüyor, biz bunu yapmıyoruz.

| Parça | Seçim | Neden |
|---|---|---|
| Site çatısı | Astro | Statik sayfa üretir, sadece etkileşimli parçalara JavaScript yükler, içerik şeması ve dil bazlı adresler hazır |
| Etkileşimli parçalar | React + TypeScript | Sahne, hesap kutusu, sorular; sayfanın kalanı düz HTML |
| Sahne motoru | Kendi saf TypeScript kodumuz | İzometrik izdüşüm, cihazlar, kablo yönlendirme, adımlar arası geçiş, çakışma hesabı; tarayıcıdan bağımsız, kolay test edilir |
| İçerik doğrulama | Zod | Hatalı konu dosyası derlemeyi durdurur, hatanın yerini söyler |
| Arama | Pagefind | Derlemede dizin üretir, sunucu gerekmez |
| Test | Vitest + Playwright | Algoritmalar, çakışma testi, birkaç uçtan uca akış ve erişilebilirlik kontrolü |
| Yayın | Vercel statik, ücretsiz katman | CSP ve CORS başlıkları vercel.json'da, yazı tipleri sitenin kendi sunucusundan |

Animasyon kütüphanesi yok: adımlar durum tabanlı, motor iki durum arasındaki sayıları yumuşakça değiştirir.

### Konu dosyası biçimi

```
icerik/ag/04-veri-bagi/arp/
├── konu.ts     sahne, adımlar, sorular; dilden bağımsız
├── tr.mdx      Türkçe metinler
└── en.mdx      İngilizce metinler
```

- `konu.ts`: cihazlar, kablolar, adımlar. TypeScript olduğu için editör tamamlar ve hatayı yazarken gösterir. Hesaplanan konularda adımları bir fonksiyon üretir.
- `tr.mdx`, `en.mdx`: başlık, tanım, her adım kimliğinin metni, diğer bölümlerin metinleri. Çevirmen koda dokunmaz. Eksik çeviri derlemede raporlanır; sitede Türkçe metin ve henüz çevrilmedi notuyla gösterilir.

### Klasör yapısı

```
packages/cekirdek/ adım motoru ve çakışma hesabı, sitenin görünüşünden bağımsız; ileride npm paketi
packages/cizim/    izometrik izdüşüm, cihazlar, kablolar; güvenlik sitesine özel
src/               Astro sayfaları ve React bileşenleri
icerik/            dersler, üniteler, konular
tests/             çakışma testi, algoritma testleri, uçtan uca testler
```

### Diğer kararlar

- Çakışma testi tarayıcı açmadan çalışır. Yazı genişliği gerçek yazı tipi dosyasından ölçülür.
- Protokol alanları bir kez tanımlanır. Başlık yapısı çizimi ve Wireshark paneli aynı tanımdan üretilir.
- Bitirilen konular tarayıcının yerel deposunda tutulur. Gizli bilgi değildir, sunucuya bir şey gitmez.
- Arayüzün karanlık teması vardır. Masa sahnesi her iki temada aynı aydınlık masa olarak kalır.

## İki repo ve ortak çekirdek

Güvenlik ve yapay zeka iki ayrı site olur ve her birinin kendi tasarım dili vardır. Yukarıdaki görsel kimlik güvenlik sitesinindir. Yapay zeka sitesinin görsel kimliği kendi planlamasında baştan seçilir, güvenlik sitesine benzemek zorunda değildir.

| Ortak çekirdek | Her sitenin kendisi |
|---|---|
| Durum tabanlı adım motoru ve adımlar arası geçiş | Çizim dili, cihazlar ve sahne türleri |
| Oynatıcı mantığı: oynat, durdur, geri, adıma atla, klavye kısayolları | Renkler, yazı tipleri, arayüz görünüşü |
| Çakışma hesabı ve testi | İçerik ve konu listesi |
| Konu dosyası şeması, dil dosyası yapısı, eksik çeviri kontrolü | Alan adı ve SEO |
| Soru, çözümlü soru ve hesap kutusunun mantığı; görünüşü değil | |

- Çekirdek güvenlik reposunun `packages/cekirdek/` klasöründe doğar. Çizim kodu ondan ayrı, `packages/cizim/` klasöründe durur. Böylece çekirdek ilk günden sitenin görünüşüne bağımlı olmaz.
- **Çekirdeğin oturduğunu gösteren eşik:** her adım seviyesi en az bir konuyla kanıtlanmış olmalı. Elle yazılan adımlar ARP ile, hesaplanan adımlar CIDR ve Dijkstra ile kanıtlanır. Farklı bir sahne türü, TCP el sıkışması gibi bir sıra şeması ile kanıtlanır. Çakışma testi de bu konuların hepsinde çalışıyor olmalı.
- **Eşik geçilince:** çekirdek npm paketi olarak yayınlanır, yapay zeka reposu açılır ve paketi kullanır. Çekirdekte yapılan bir değişiklik yeni bir sürüm olarak yayınlanır, iki repo da sürümü kendi zamanında günceller.
- **Eş zamanlı çalışma:** çekirdeğe dokunan iş yalnızca bu repoda yapılır. Yapay zeka reposu çekirdeği değiştirmez, ihtiyacını bu repoya bildirir.

## Katkı modeli ve lisans

### Lisans

- **Kod MIT.** Kodu alan istediğini yapar, tek şart lisans dosyasını içinde tutmak.
- **İçerik CC BY-SA 4.0.** Metinler ve çizimler bu lisansla yayınlanır. Kullanan kişi kaynağı ve adı göstermek zorundadır. Değiştirip yayınlarsa yeni hâlini de aynı lisansla açık bırakır. Ticari kullanım serbesttir. NC seçeneği, ticari kelimesinin sınırı belirsiz olduğu ve içeriği açık kaynak sınıfının dışına ittiği için seçilmedi.
- **Yazı tipleri** OFL lisanslıdır, kendi lisans dosyalarıyla gelir.

### Katkı türleri

| Katkı | Dokunulan dosya | Zorluk |
|---|---|---|
| Yazım ya da bilgi hatası düzeltme | Sadece dil dosyası, GitHub web editörüyle bile olur | Çok kolay |
| Çeviri | Konuya bir dil dosyası ekler | Kolay |
| Yeni konu | `konu.ts` ve bir dil dosyası | Orta |
| Yeni cihaz ya da sahne türü | Çizim ya da çekirdek | Zor, önce issue açılıp konuşulur |

### Kurallar

- **Hata bildirme:** her konu sayfasında bu sayfada hata mı var bağlantısı bulunur. Bağlantı konu adı ve adım numarası önceden doldurulmuş bir GitHub issue'su açar.
- **Kaynak zorunlu:** her konunun Kitapta nerede bölümünde kitap ve bölüm numarası olur. Kaynağı olmayan bilgi kabul edilmez.
- **Yeni dil:** en az bir dersin tamamı çevrilince sitede açılır. Yarım dil gösterilmez.
- **Yeni konu iskeleti:** `npm run yeni-konu ag/arp` klasörü ve boş dosyaları kurar. ARP örnek konudur.
- **Otomatik kontrol:** her pull request GitHub Actions ile tip kontrolü, içerik şeması, algoritma testleri, çakışma testi, derleme ve uçtan uca testlerden geçer. Vercel her pull request için önizleme adresi üretir.
- **Belgeler:** Türkçe ve İngilizce `CONTRIBUTING.md`, ilk katkı rehberiyle birlikte, ve Contributor Covenant davranış kuralları. Eksik çeviriler yeni gelenler için iyi ilk iş etiketi alır.
- **Birleştirme:** kararı repo sahibi verir.

## Kalite

### Test

- **Algoritma testleri:** Dijkstra, CIDR, CRC, Hamming gibi hesaplanan konular kitap örneklerinin bilinen cevaplarıyla karşılaştırılır.
- **İçerik testleri:** her adımda Türkçe metin, önce bunları bil konularının varlığı, kitapta nerede bölümünün doluluğu.
- **Çakışma testi:** her adımın son hâli, masaüstü ve 375 × 667 telefon genişliğinde.
- **Uçtan uca testler, Playwright:** oynat, durdur, geri, klavye, dil değiştirme, arama.
- **Erişilebilirlik taraması:** Playwright içinde axe.
- **Boyut bütçesi:** konu sayfasının JavaScript'i sınırı geçerse test kırılır. Sınır ilk ölçümden sonra konur.
- **Güvenlik:** `innerHTML` ve `dangerouslySetInnerHTML` lint kuralıyla yasak. Yayından sonra CSP ve CORS başlıkları kontrol edilir.
- Her testin hata yakaladığı, kural bilerek bozularak doğrulanır.

### Mobil

- **Kamera odağı:** telefonda sahne her adımda o adımla ilgili cihazların bölgesine yaklaşır. Odak adımın verisinden hesaplanır, elle yazılmaz.
- **Etiketler:** sahneyle küçülmeyen ayrı bir katmanda durur, her ekranda aynı boyda okunur.
- **Terminal balonları** telefonda sahnenin altına iner.
- **Kontroller** ekranın altında sabit, en az 44 piksel. Kaydırmayla adım değişir.

### Erişilebilirlik

- Her adımın açıklaması gerçek metindir. Ekran okuyucu adım değişince okur. Sahnedeki tablolar gerçek HTML tablosudur.
- Klavye: sol ve sağ ok tuşları adım değiştirir, boşluk oynatır ve durdurur. Odak halkası görünür.
- Renk tek başına anlam taşımaz: paket türü etiketle de yazar, atılan pakette çarpı işareti çıkar.
- Sayfa açılınca oynatma kendiliğinden başlamaz, birinci adım durur hâlde gelir. Hareketi azaltma ayarında geçişler animasyonsuzdur.
- Türkçe metindeki İngilizce terimler `lang="en"` ile işaretlenir.
- Hedef WCAG 2.2 AA, metin kontrastı en az 4.5:1.

### SEO

- Her adımın sahnesi derlemede statik SVG olarak da üretilir. JavaScript olmadan sayfa adım adım metin ve çizimle eksiksiz okunur, JavaScript gelince animasyonlu olur.
- Her konunun 1200 × 630 paylaşım görseli derlemede, konunun en anlamlı adımından otomatik üretilir.
- Sayfa başına başlık, meta açıklama, canonical, TR ve EN için hreflang, Open Graph.
- JSON-LD: dersler için `Course`, konular için `LearningResource`, sözlük terimleri için `DefinedTerm`.
- `sitemap.xml` ve `robots.txt`. Search Console kaydı yapılır. Anahtar kelime listesi yayın adımında `docs/seo.md` dosyasına yazılır.

## Yayın

Site dört dersin tamamı bitince tek parça olarak açılır, adresi root101.miracdeprem.com. Geliştirme ders ders ilerler; ara durum yalnızca Vercel önizleme adreslerinde görünür. Sıra: son tarama, yayın, SEO, README, v1.0.0.

## Kapsam değişikliği

2026-12-23: Sömürü sonrası, mobil ve bulut ünitesi yol haritasından çıkarıldı. Raporlama 24. ve son ünite oldu; site 24 ünite ve 154 konuyla tamamlandı. Arama özelliği de yapılmadı; konu ağacı ve ders eşleştirme sayfası konuyu bulmaya yetiyor. İngilizce sayfalar `/en/` altında açıldı, konu adı adreste iki dilde aynı kaldı.

## Yapılış sırası

1. Repo kurulumu
2. Çekirdek, çizim katmanı ve ilk konu: ARP
3. Çekirdek eşiği: CIDR, Dijkstra ve TCP el sıkışması
4. Bilgisayar Ağları dersinin kalan konuları ve karşılaştırmaları
5. Bilgi Güvenliği ve Kriptografi
6. Sızma Testleri
7. İşletim Sistemleri
8. Son tarama, yayın, SEO, README, v1.0.0
