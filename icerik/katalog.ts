// Root 101'in tek öğrenme yolu: bütün üniteler ve konular öğrenme sırasıyla. Okullarda ders adları değiştiği için
// ayrı dersler yoktur; önce ağlar, sonra işletim sistemleri, güvenlik ve kriptografi, en son sızma testleri gelir.
// Ağ üniteleri Kurose ve Ross ile Tanenbaum'un katman katman düzenini izler.
// Konu sayfası henüz yazılmamış olanlar da buradadır; önce bunları bil ve ilgili konular listeleri adlarını buradan alır.
export interface CatalogTopic {
  readonly slug: string;
  readonly tr: string;
  readonly en: string;
}

export interface CatalogUnit {
  readonly slug: string;
  readonly tr: string;
  readonly en: string;
  readonly topics: readonly CatalogTopic[];
}

const t = (slug: string, tr: string, en: string): CatalogTopic => ({ slug, tr, en });

export const catalogUnits: readonly CatalogUnit[] = [
  {
    slug: '01-temeller',
    tr: 'Temeller',
    en: 'Foundations',
    topics: [
      t('haberlesme-modeli', 'Haberleşme modeli', 'Communication model'),
      t('analog-sayisal', 'Analog ve sayısal', 'Analog and digital'),
      t('bant-genisligi', 'Bant genişliği, veri hızı ve gecikme', 'Bandwidth, data rate and delay'),
      t('ag-turleri', 'Ağ türleri', 'Network types'),
      t('topolojiler', 'Topolojiler', 'Topologies'),
      t('istemci-sunucu', 'İstemci sunucu ve eşler arası', 'Client server and peer to peer'),
      t('paket-devre-anahtarlama', 'Paket ve devre anahtarlama', 'Packet and circuit switching'),
      t('gecikme-turleri', 'Gecikme türleri', 'Types of delay'),
      t('internet-mimarisi', 'İnternet mimarisi', 'Internet architecture'),
    ],
  },
  {
    slug: '02-katmanli-mimari',
    tr: 'Katmanlı mimari',
    en: 'Layered architecture',
    topics: [
      t('osi', 'OSI modeli', 'OSI model'),
      t('tcp-ip', 'TCP/IP modeli', 'TCP/IP model'),
      t('kapsulleme', 'Kapsülleme', 'Encapsulation'),
    ],
  },
  {
    slug: '03-fiziksel',
    tr: 'Fiziksel katman',
    en: 'Physical layer',
    topics: [
      t('iletim-ortamlari', 'İletim ortamları', 'Transmission media'),
      t('seri-paralel', 'Seri ve paralel iletim', 'Serial and parallel transmission'),
      t('senkron-asenkron', 'Senkron ve asenkron iletim', 'Synchronous and asynchronous transmission'),
      t('hat-kodlama', 'Hat kodlama', 'Line coding'),
      t('modulasyon', 'Modülasyon', 'Modulation'),
      t('iletim-modlari', 'İletim modları', 'Transmission modes'),
      t('kanal-kapasitesi', 'Kanal kapasitesi', 'Channel capacity'),
    ],
  },
  {
    slug: '04-veri-bagi',
    tr: 'Veri bağı katmanı',
    en: 'Data link layer',
    topics: [
      t('cerceveleme', 'Çerçeveleme', 'Framing'),
      t('eslik-checksum', 'Eşlik ve checksum', 'Parity and checksum'),
      t('crc', 'CRC', 'CRC'),
      t('hamming', 'Hamming kodu', 'Hamming code'),
      t('akis-hata-kontrolu', 'Akış ve hata kontrolü', 'Flow and error control'),
      t('mac-ethernet', 'MAC adresi ve Ethernet çerçevesi', 'MAC address and Ethernet frame'),
      t('csma-cd', 'CSMA/CD', 'CSMA/CD'),
      t('hub-switch', 'Hub ve switch', 'Hub and switch'),
      t('mac-tablosu', 'Switch MAC tablosu', 'Switch MAC table'),
      t('arp', 'ARP', 'ARP'),
      t('vlan', 'VLAN ve trunk', 'VLAN and trunk'),
      t('spanning-tree', 'Spanning Tree', 'Spanning Tree'),
      t('csma-ca', 'Kablosuz LAN ve CSMA/CA', 'Wireless LAN and CSMA/CA'),
    ],
  },
  {
    slug: '05-ag',
    tr: 'Ağ katmanı',
    en: 'Network layer',
    topics: [
      t('ipv4-adres', 'IPv4 adresi ve alt ağ maskesi', 'IPv4 address and subnet mask'),
      t('alt-aglar', 'Alt ağlara bölme', 'Subnetting'),
      t('cidr', 'CIDR hesaplayıcı', 'CIDR calculator'),
      t('ip-baslik', 'IP paket başlığı ve parçalama', 'IP header and fragmentation'),
      t('dhcp', 'DHCP', 'DHCP'),
      t('nat', 'NAT', 'NAT'),
      t('yonlendirme-tablosu', 'Yönlendirme tablosu', 'Routing table'),
      t('distance-vector', 'Distance vector ve RIP', 'Distance vector and RIP'),
      t('link-state', 'Link state ve OSPF', 'Link state and OSPF'),
      t('bgp', 'BGP', 'BGP'),
      t('icmp-traceroute', 'ICMP ve traceroute', 'ICMP and traceroute'),
      t('ipv6-adres', 'IPv6 adresi', 'IPv6 address'),
      t('ipv6-baslik', 'IPv6 başlığı', 'IPv6 header'),
      t('ipv6-gecis', "IPv6'ya geçiş", 'Transition to IPv6'),
    ],
  },
  {
    slug: '06-tasima',
    tr: 'Taşıma katmanı',
    en: 'Transport layer',
    topics: [
      t('port-cogullama', 'Port ve çoğullama', 'Ports and multiplexing'),
      t('udp', 'UDP', 'UDP'),
      t('tcp-baglanti', 'TCP bağlantısı', 'TCP connection'),
      t('guvenilir-iletim', 'Güvenilir iletim', 'Reliable delivery'),
      t('akis-kontrolu', 'Akış kontrolü', 'Flow control'),
      t('tikaniklik-kontrolu', 'Tıkanıklık kontrolü', 'Congestion control'),
    ],
  },
  {
    slug: '07-uygulama',
    tr: 'Uygulama katmanı',
    en: 'Application layer',
    topics: [
      t('dns', 'DNS', 'DNS'),
      t('http', 'HTTP', 'HTTP'),
      t('e-posta', 'E-posta', 'Email'),
      t('soket', 'Soket programlama', 'Socket programming'),
    ],
  },
  {
    slug: '08-isletim-sistemine-giris',
    tr: 'İşletim sistemine giriş',
    en: 'Introduction to operating systems',
    topics: [
      t('isletim-sistemi-nedir', 'İşletim sistemi ne yapar', 'What an operating system does'),
      t('cekirdek-kullanici-kipi', 'Çekirdek ve kullanıcı kipi', 'Kernel and user mode'),
      t('kesmeler', 'Kesmeler', 'Interrupts'),
      t('sistem-cagrilari', 'Sistem çağrıları', 'System calls'),
      t('cekirdek-mimarileri', 'Monolitik çekirdek ve mikroçekirdek', 'Monolithic kernel and microkernel'),
      t('onyukleme', 'Önyükleme', 'Booting'),
    ],
  },
  {
    slug: '09-surecler',
    tr: 'Süreçler ve iş parçacıkları',
    en: 'Processes and threads',
    topics: [
      t('surec', 'Süreç ve süreç durumları', 'Process and process states'),
      t('baglam-degistirme', 'Süreç kontrol bloğu ve bağlam değiştirme', 'Process control block and context switch'),
      t('fork-exec', 'fork ve exec', 'fork and exec'),
      t('is-parcaciklari', 'İş parçacıkları', 'Threads'),
      t('surecler-arasi-iletisim', 'Süreçler arası iletişim', 'Interprocess communication'),
      t('sinyaller', 'Sinyaller', 'Signals'),
    ],
  },
  {
    slug: '10-senkronizasyon',
    tr: 'Senkronizasyon ve kilitlenme',
    en: 'Synchronization and deadlock',
    topics: [
      t('yaris-durumu', 'Yarış durumu ve kritik bölge', 'Race condition and critical section'),
      t('mutex', 'Kilit ve mutex', 'Lock and mutex'),
      t('semafor', 'Semafor', 'Semaphore'),
      t('monitor', 'Monitör ve koşul değişkeni', 'Monitor and condition variable'),
      t('uretici-tuketici', 'Üretici tüketici problemi', 'Producer consumer problem'),
      t('yemek-yiyen-filozoflar', 'Yemek yiyen filozoflar', 'Dining philosophers'),
      t('kilitlenme', 'Kilitlenme koşulları', 'Deadlock conditions'),
      t('bankaci-algoritmasi', 'Bankacı algoritması', "Banker's algorithm"),
    ],
  },
  {
    slug: '11-cpu-planlama',
    tr: 'CPU planlama',
    en: 'CPU scheduling',
    topics: [
      t('planlama-olcutleri', 'Planlama ölçütleri', 'Scheduling criteria'),
      t('fcfs-sjf', 'FCFS ve SJF', 'FCFS and SJF'),
      t('round-robin', 'Round robin', 'Round robin'),
      t('oncelikli-planlama', 'Öncelikli planlama', 'Priority scheduling'),
      t('cok-duzeyli-kuyruk', 'Çok düzeyli kuyruk', 'Multilevel queue'),
      t('linux-cfs', 'Linux CFS', 'Linux CFS'),
    ],
  },
  {
    slug: '12-bellek',
    tr: 'Bellek yönetimi',
    en: 'Memory management',
    topics: [
      t('adres-uzayi', 'Mantıksal ve fiziksel adres', 'Logical and physical address'),
      t('bitisik-bellek', 'Bitişik bellek ve parçalanma', 'Contiguous allocation and fragmentation'),
      t('sayfalama', 'Sayfalama', 'Paging'),
      t('tlb', 'TLB', 'TLB'),
      t('segmentasyon', 'Segmentasyon', 'Segmentation'),
      t('sanal-bellek', 'Sanal bellek ve sayfa hatası', 'Virtual memory and page fault'),
      t('sayfa-degistirme', 'Sayfa değiştirme algoritmaları', 'Page replacement algorithms'),
      t('bellek-korumasi', 'Bellek koruması, NX ve ASLR', 'Memory protection, NX and ASLR'),
    ],
  },
  {
    slug: '13-dosya-sistemi',
    tr: 'Dosya sistemi ve giriş çıkış',
    en: 'File systems and input output',
    topics: [
      t('dosya-dizin', 'Dosya ve dizin', 'Files and directories'),
      t('inode', 'inode ve bağlantılar', 'inodes and links'),
      t('dosya-izinleri', 'Dosya izinleri', 'File permissions'),
      t('kullanicilar-ayricaliklar', 'Kullanıcılar ve ayrıcalıklar', 'Users and privileges'),
      t('disk-planlama', 'Disk planlama', 'Disk scheduling'),
      t('gunluklu-dosya-sistemi', 'Günlüklü dosya sistemi', 'Journaling file system'),
    ],
  },
  {
    slug: '14-guvenlik-temelleri',
    tr: 'Güvenlik temelleri',
    en: 'Security foundations',
    topics: [
      t('gizlilik-butunluk-erisilebilirlik', 'Gizlilik, bütünlük, erişilebilirlik', 'Confidentiality, integrity, availability'),
      t('tehdit-zafiyet-risk', 'Tehdit, zafiyet ve risk', 'Threat, vulnerability and risk'),
      t('kimlik-dogrulama', 'Kimlik doğrulama ve yetkilendirme', 'Authentication and authorization'),
      t('erisim-kontrol-modelleri', 'Erişim kontrol modelleri', 'Access control models'),
      t('parola-saklama', 'Parola saklama', 'Password storage'),
      t('guvenlik-standartlari', 'Güvenlik standartları ve ISO 27001', 'Security standards and ISO 27001'),
    ],
  },
  {
    slug: '15-simetrik',
    tr: 'Simetrik şifreleme',
    en: 'Symmetric encryption',
    topics: [
      t('klasik-sifreler', 'Klasik şifreler', 'Classical ciphers'),
      t('xor-tek-kullanimlik', 'XOR ve tek kullanımlık şerit', 'XOR and one-time pad'),
      t('akis-sifreleri', 'Akış şifreleri', 'Stream ciphers'),
      t('blok-sifreler', 'Blok şifreler ve DES', 'Block ciphers and DES'),
      t('aes', 'AES', 'AES'),
      t('calisma-kipleri', 'Çalışma kipleri, ECB, CBC, CTR ve GCM', 'Modes of operation, ECB, CBC, CTR and GCM'),
    ],
  },
  {
    slug: '16-asimetrik',
    tr: 'Asimetrik şifreleme ve anahtar değişimi',
    en: 'Asymmetric encryption and key exchange',
    topics: [
      t('moduler-aritmetik', 'Modüler aritmetik', 'Modular arithmetic'),
      t('rsa', 'RSA', 'RSA'),
      t('diffie-hellman', 'Diffie-Hellman', 'Diffie-Hellman'),
      t('eliptik-egri', 'Eliptik eğri kriptografisi', 'Elliptic curve cryptography'),
      t('anahtar-yonetimi', 'Anahtar yönetimi', 'Key management'),
    ],
  },
  {
    slug: '17-hash-imza',
    tr: 'Hash ve dijital imza',
    en: 'Hashing and digital signatures',
    topics: [
      t('hash', 'Hash fonksiyonları', 'Hash functions'),
      t('hmac', 'MAC ve HMAC', 'MAC and HMAC'),
      t('dijital-imza', 'Dijital imza', 'Digital signature'),
      t('dogum-gunu-saldirisi', 'Doğum günü saldırısı', 'Birthday attack'),
    ],
  },
  {
    slug: '18-guvenli-iletisim',
    tr: 'Güvenli iletişim',
    en: 'Secure communication',
    topics: [
      t('pki', 'Sertifikalar ve PKI', 'Certificates and PKI'),
      t('tls', 'TLS el sıkışması', 'TLS handshake'),
      t('https', 'HTTPS', 'HTTPS'),
      t('ssh', 'SSH', 'SSH'),
      t('vpn-ipsec', 'VPN ve IPsec', 'VPN and IPsec'),
      t('pgp-smime', 'PGP ve S/MIME', 'PGP and S/MIME'),
    ],
  },
  {
    slug: '19-ag-guvenligi',
    tr: 'Ağ güvenliği',
    en: 'Network security',
    topics: [
      t('guvenlik-duvari', 'Güvenlik duvarı', 'Firewall'),
      t('durum-tutan-guvenlik-duvari', 'Durum tutan güvenlik duvarı', 'Stateful firewall'),
      t('ids-ips', 'IDS ve IPS', 'IDS and IPS'),
      t('dmz', 'DMZ ve ağ bölümleme', 'DMZ and network segmentation'),
      t('kablosuz-guvenlik', 'Kablosuz güvenlik, WPA2 ve WPA3', 'Wireless security, WPA2 and WPA3'),
      t('arp-zehirleme', 'ARP zehirleme', 'ARP poisoning'),
      t('hizmet-engelleme', 'Hizmet engelleme', 'Denial of service'),
    ],
  },
  {
    slug: '20-saldirilar-savunma',
    tr: 'Saldırılar ve savunma',
    en: 'Attacks and defense',
    topics: [
      t('zararli-yazilim', 'Zararlı yazılım türleri', 'Types of malware'),
      t('fidye-yazilimi', 'Fidye yazılımı', 'Ransomware'),
      t('sosyal-muhendislik', 'Sosyal mühendislik ve oltalama', 'Social engineering and phishing'),
      t('tampon-tasmasi', 'Tampon taşması', 'Buffer overflow'),
      t('web-zafiyetleri', 'Web zafiyetleri, XSS ve SQL injection', 'Web vulnerabilities, XSS and SQL injection'),
      t('olay-mudahalesi', 'Olay müdahalesi', 'Incident response'),
    ],
  },
  {
    slug: '21-sizma-testi-kesif',
    tr: 'Sızma testi ve keşif',
    en: 'Penetration testing and reconnaissance',
    topics: [
      t('sizma-testi-nedir', 'Sızma testi nedir', 'What a penetration test is'),
      t('kapsam-izin', 'Kapsam, izin ve kurallar', 'Scope, permission and rules'),
      t('metodolojiler', 'Metodolojiler, PTES ve OWASP', 'Methodologies, PTES and OWASP'),
      t('pasif-kesif', 'Pasif keşif', 'Passive reconnaissance'),
      t('dns-kesfi', 'DNS keşfi', 'DNS reconnaissance'),
    ],
  },
  {
    slug: '22-tarama-zafiyet',
    tr: 'Tarama ve zafiyet analizi',
    en: 'Scanning and vulnerability analysis',
    topics: [
      t('port-tarama', 'Port tarama', 'Port scanning'),
      t('servis-surum-tespiti', 'Servis ve sürüm tespiti', 'Service and version detection'),
      t('isletim-sistemi-tespiti', 'İşletim sistemi tespiti', 'OS fingerprinting'),
      t('zafiyet-tarama', 'Zafiyet tarama', 'Vulnerability scanning'),
      t('cve-cvss', 'CVE ve CVSS', 'CVE and CVSS'),
    ],
  },
  {
    slug: '23-somuru',
    tr: 'Sömürü',
    en: 'Exploitation',
    topics: [
      t('somuru-kavramlari', 'Sömürü kavramları', 'Exploitation concepts'),
      t('parola-saldirilari', 'Parola saldırıları', 'Password attacks'),
      t('web-uygulama-testi', 'Web uygulama testi', 'Web application testing'),
      t('ortadaki-adam', 'Ortadaki adam', 'Man in the middle'),
      t('ag-servisleri', 'Ağ servislerine saldırılar', 'Attacks on network services'),
    ],
  },
  {
    slug: '24-somuru-sonrasi',
    tr: 'Sömürü sonrası, mobil ve bulut',
    en: 'Post-exploitation, mobile and cloud',
    topics: [
      t('yetki-yukseltme', 'Yetki yükseltme', 'Privilege escalation'),
      t('kalicilik', 'Kalıcılık', 'Persistence'),
      t('yanal-hareket', 'Yanal hareket', 'Lateral movement'),
      t('mobil-guvenlik', 'Mobil uygulama güvenliği', 'Mobile application security'),
      t('bulut-guvenligi', 'Bulut güvenliği', 'Cloud security'),
    ],
  },
  {
    slug: '25-raporlama',
    tr: 'Raporlama',
    en: 'Reporting',
    topics: [
      t('bulgu-yazimi', 'Bulgu yazımı', 'Writing findings'),
      t('risk-derecelendirme', 'Risk derecelendirme', 'Risk rating'),
      t('rapor-yapisi', 'Rapor yapısı', 'Report structure'),
    ],
  },
];

export interface CatalogEntry extends CatalogTopic {
  readonly unit: CatalogUnit;
  readonly index: number;
}

// Bütün konular tek sırada.
export const catalogTopics: readonly CatalogEntry[] = catalogUnits.flatMap((unit) => unit.topics.map((topic) => ({ ...topic, unit }))).map(
  (entry, index) => ({ ...entry, index }),
);

export function findTopic(slug: string): CatalogEntry | undefined {
  return catalogTopics.find((x) => x.slug === slug);
}

// Dört ders ve kapsadıkları ünite numaraları, katalog sırasıyla; karar 003. Konunun metinleri
// icerik/<ders>/<ünite>/<konu>/ klasöründedir.
export const COURSES = ['ag', 'isletim', 'guvenlik', 'sizma'] as const;
export type Course = (typeof COURSES)[number];
export const COURSE_UNITS: Readonly<Record<Course, readonly [number, number]>> = {
  ag: [1, 7],
  isletim: [8, 13],
  guvenlik: [14, 20],
  sizma: [21, 25],
};
export function courseOfUnit(unitNo: number): Course | undefined {
  return COURSES.find((c) => unitNo >= COURSE_UNITS[c][0] && unitNo <= COURSE_UNITS[c][1]);
}
