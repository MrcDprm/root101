// Bilgisayar Ağları dersinin ünite ve konu sırası. Sıra Kurose ve Ross ile Tanenbaum'un katman katman düzenini izler.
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

export const networkUnits: readonly CatalogUnit[] = [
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
];

export interface CatalogEntry extends CatalogTopic {
  readonly unit: CatalogUnit;
  readonly index: number;
}

// Dersin bütün konuları tek sırada.
export const networkTopics: readonly CatalogEntry[] = networkUnits.flatMap((unit) => unit.topics.map((topic) => ({ ...topic, unit }))).map(
  (entry, index) => ({ ...entry, index }),
);

export function findTopic(slug: string): CatalogEntry | undefined {
  return networkTopics.find((x) => x.slug === slug);
}
