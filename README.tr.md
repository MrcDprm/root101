[English](README.md) | Türkçe

# Root 101

Bilgisayar mühendisliğinin dört temel dersi için adım adım animasyonlu anlatım: bilgisayar ağları, bilgi güvenliği ve kriptografi, sızma testleri ve işletim sistemleri. Her konu bir sayfa; mekanizmanın nasıl çalıştığını adım adım izler, sonra kendin denersin. Her sayfa Türkçe ve İngilizce açılır.

**[root101.miracdeprem.com](https://root101.miracdeprem.com)**

Öğrenme yolunda 24 ünite ve 154 konu var; iki bilgisayarın nasıl mesajlaştığından bir sızma testinin nasıl raporlandığına kadar.

## Özellikler

- Her konu için bir sayfa; oynatılabilen, durdurulabilen, geri sarılabilen ve adıma atlanabilen bir adım animasyonu
- Değiştirilebilen sahneler: bir cihaza ya da parçaya tıklar, başka bir ayar seçersin, ders senin seçiminle yeniden oynar
- Gerçek cihazlarla izometrik sahneler: portlu ve LED'li switch'ler, router'lar, dizüstü bilgisayarlar, sunucular ve aralarındaki kablolar
- Sahnenin yanında gerçek görünüm paneli: paketin Wireshark'taki hali, bir terminal ya da ara değerler
- Dijkstra, CRC ve CIDR gibi algoritmik konular adımlarını kendisi hesaplar; girdiyi değiştirip yeniden izleyebilirsin
- Çözümlü bir sınav sorusu, açıklamalı kısa bir test ve konunun dayandığı kitaplar ve standartlar
- Yaygın ders adlarını ünitelerle eşleştiren bir sayfa; öğrenci kendi dersini buradan bulur
- Sızma testi konuları kavramsal simülasyondur, gerçek hedeflere yönelik araç içermez
- JavaScript olmadan da okunur: her adım sayfada metin olarak da bulunur
- Klavye kontrolleri, ekran okuyucu desteği ve hareketi azaltma desteği

## Ekran Görüntüleri

Öğrenme yolu:

![24 ünite ve konularıyla ana sayfa](docs/goruntuler/ana-sayfa.png)

Her cihazına tıklanıp değiştirilebilen bir masa sahnesi:

![İzometrik masa ve Wireshark paneliyle hub ve switch konusu](docs/goruntuler/hub-switch.png)

Bir sıra şeması:

![TCP bağlantısı konusu](docs/goruntuler/tcp-baglanti.png)

Adımlarını kendisi hesaplayan bir konu:

![AES konusu](docs/goruntuler/aes.png)

## Kullanılan Teknolojiler

- Statik sayfalar için Astro
- Etkileşimli parçalar için React ve TypeScript
- Bu proje için yazılmış bir adım motoru ve izometrik SVG çizim katmanı
- Ders metinleri için MDX, içerik doğrulama için Zod
- Testler için Vitest, Playwright ve axe
- Yayın için Vercel

## Kurulum ve Çalıştırma

Node.js 24 gerekir.

```sh
git clone https://github.com/MrcDprm/root101.git
cd root101
npm install
npm run dev
```

Site `http://localhost:4321` adresinde açılır. Diğer komutlar:

| Komut | Ne yapar |
|---|---|
| `npm run build` | Statik siteyi `dist/` klasörüne derler |
| `npm test` | Birim ve içerik testlerini çalıştırır |
| `npm run test:e2e` | Siteyi derler ve tarayıcıda sınar |
| `npm run typecheck` | Tipleri denetler |
| `npm run lint` | Kod kurallarını denetler |

Her konu `icerik/<ders>/<ünite>/<konu>/` klasöründedir: adımlar `konu.ts`, metinler `tr.mdx` ve `en.mdx` dosyalarındadır.

## Öğrendiklerim

- **Animasyon yerine durum.** Her adım sahnenin nasıl hareket ettiğini değil, nasıl göründüğünü tarif eder. Geri gitmek ya da bir adıma atlamak tek bir dizi erişimine indi, geçişleri motor üretiyor.
- **Kendini hesaplayan dersler.** CRC, Dijkstra, AES, sayfa değiştirme ya da bir SQL sorgusu gerçekten hesaplanıyor. Testler sonuçları elle bulunan değerlerle ya da Node'un kendi kripto kütüphanesiyle karşılaştırıyor; sahnedeki sayı ile metindeki sayı birbirinden kopamıyor.
- **Yerleşimi testle korumak.** Yazı genişliği tarayıcı açmadan ölçülüyor; telefon ekranında bir etiket kutusundan taşarsa ya da başka bir şeklin üstüne binerse test düşüyor.
- **Birbiriyle uyuşan kutular.** İncelemelerde bulunan hataların çoğu, aynı ekrandaki iki yazının farklı şey söylemesiydi. Yazıları tek tek değil birbiriyle karşılaştıran testler bunları yakaladı.
- **Kuralı bilerek bozmak.** Bir teste, koruduğu kural bir kez bilerek bozulup test düştükten sonra güveniyorum.
- **Statik sitede sıkı güvenlik politikası.** Astro satır içi betiklerin özetlerini her sayfaya yazıyor; başka sunucudan hiçbir şey yüklenmiyor.

## Lisans

Kod [MIT Lisansı](LICENSE) ile yayınlanır. Ders içeriği, yani metinler ve çizimler, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ile yayınlanır.
