# SEO notları

Amaç, bir konuyu arayan öğrencinin o konunun sayfasına ulaşması. Türkçe sayfalar kökte, İngilizce sayfalar `/en/` altındadır, örneğin `/arp/` ve `/en/arp/`. Konu adı adreste iki dilde aynıdır; İngilizce sayfayı arayan kişiye başlık ve açıklama yol gösterir.

## Hedef aramalar

Genel kelimeler çok rekabetli olduğu için konu adıyla birlikte aranan daha uzun ifadeler hedeflenir.

| Sayfa | Türkçe aramalar | İngilizce karşılığı |
|---|---|---|
| Ana sayfa | bilgisayar ağları konu anlatımı, işletim sistemleri ders notu, siber güvenlik dersi animasyonlu | computer networks animated lessons |
| Okulundaki ders | sızma testleri dersi konuları, kriptografi dersi konuları | penetration testing course topics |
| arp | arp nedir, arp nasıl çalışır | how arp works |
| tcp-baglanti | tcp üçlü el sıkışma, three way handshake nedir | tcp three way handshake |
| cidr, alt-aglar | alt ağlara bölme örnekleri, cidr hesaplama | subnetting examples |
| crc | crc hesaplama örneği | crc calculation example |
| fcfs-sjf, round-robin | round robin algoritması örneği, sjf örnek soru | round robin scheduling example |
| bankaci-algoritmasi | banker algoritması çözümlü soru | bankers algorithm example |
| sayfa-degistirme | lru fifo sayfa değiştirme örneği | page replacement example |
| rsa, diffie-hellman | rsa örnek soru, diffie hellman hesaplama | rsa worked example |
| aes | aes nasıl çalışır | how aes works |
| web-zafiyetleri | sql injection nedir, xss nedir | what is sql injection |
| cve-cvss | cvss puanı nasıl hesaplanır | cvss score calculation |
| rapor-yapisi | sızma testi raporu nasıl yazılır | penetration test report structure |

## Sayfada olanlar

- Konu adını içeren tek `h1` ve `<title>`, 160 karaktere sığan açıklama: `src/lib/seo.ts`
- `canonical`, Open Graph ve Twitter kartı: `src/layouts/Temel.astro`, görseller `public/paylasim.png` ve `public/paylasim-en.png`
- JSON-LD: ana sayfada `Course`, konularda `LearningResource` ve `BreadcrumbList`
- `hreflang`: her sayfa kendi dilini, öteki dili ve varsayılan olarak Türkçeyi bildirir; site haritası da aynı bilgiyi taşır
- `sitemap.xml` ve `robots.txt`: `src/pages/`

## Yayından sonra

Google Search Console'a site eklenir ve `https://root101.miracdeprem.com/sitemap.xml` gönderilir.
