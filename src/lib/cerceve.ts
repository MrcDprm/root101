import { compressIpv6, groupsToBytes, parseIpv6 } from './ipv6.ts';

// Protokol başlıklarının alan tanımları ve bir çerçevenin baytlara çevrilmesi.
// Wireshark paneli ve başlık yapısı çizimi aynı tanımdan beslenir.

// zeros: değeri olmayan, sıfırla dolu alan; örneğin DHCP'de kullanılmayan sunucu adı.
export type FieldFormat = 'mac' | 'ipv4' | 'ipv6' | 'uint' | 'hex' | 'zeros';
export type FieldValue = string | number;

export interface FieldDef {
  readonly key: string;
  // Wireshark'taki alan adı; panel gerçek görünümü verir, bu yüzden İngilizce kalır.
  readonly name: string;
  readonly bytes: number;
  readonly format: FieldFormat;
  // Bilinen değerlerin adları, örneğin Opcode 1 = request.
  readonly names?: Readonly<Record<number, string>>;
  // Değeri elle yazılmaz, çerçevenin baytlarından hesaplanır: uzunluk, sağlama toplamı gibi.
  readonly compute?:
    | 'ipv4-length'
    | 'ipv6-length'
    | 'ipv4-checksum'
    | 'icmp-checksum'
    | 'icmpv6-checksum'
    | 'tcp-offset-flags'
    | 'tcp-checksum'
    | 'udp-length'
    | 'udp-checksum'
    | 'tls-length'
    | 'eth-length';
  // Wireshark'taki satırın iki noktadan sonraki kısmı; verilmezse değer ve adı yazılır.
  readonly show?: (value: number) => string;
  // Başlık yapısı çiziminde kutudaki kısa ad; verilmezse name kullanılır.
  readonly short?: string;
  // 802.11 başlığındaki sayılar küçük uçtan yazılır: düşük bayt önce gelir.
  readonly le?: boolean;
  // Alan bit düzeyinde birkaç alandan oluşuyorsa, örneğin Version ve IHL tek baytta, çizimde ayrı kutular olur.
  readonly parts?: readonly SubField[];
  readonly tr: string;
  readonly en: string;
}

export interface SubField {
  readonly key: string;
  readonly short: string;
  readonly bits: number;
  // Değer kutuda nasıl yazılır: bits ise ikilik, hex ise onaltılık, verilmezse onluk.
  readonly show?: 'bits' | 'hex';
  readonly tr: string;
  readonly en: string;
}

export interface LayerDef {
  readonly key: string;
  readonly title: (values: Readonly<Record<string, FieldValue>>) => string;
  readonly fields: readonly FieldDef[];
}

export interface LayerSpec {
  readonly layer: string;
  readonly values: Readonly<Record<string, FieldValue>>;
}

export type FrameSpec = readonly LayerSpec[];

const ETHERNET: LayerDef = {
  key: 'eth',
  title: (v) => `Ethernet II, Src: ${v.src}, Dst: ${v.dst}`,
  fields: [
    {
      key: 'dst',
      name: 'Destination',
      bytes: 6,
      format: 'mac',
      tr: 'Çerçevenin gideceği cihazın MAC adresi. ff:ff:ff:ff:ff:ff yayın adresidir, ağdaki herkes alır.',
      en: 'MAC address of the device the frame goes to. ff:ff:ff:ff:ff:ff is the broadcast address, everyone on the network receives it.',
    },
    {
      key: 'src',
      name: 'Source',
      bytes: 6,
      format: 'mac',
      tr: 'Çerçeveyi gönderen cihazın MAC adresi. Switch tablosunu bu alana bakarak öğrenir.',
      en: 'MAC address of the device that sent the frame. The switch learns its table from this field.',
    },
    {
      key: 'type',
      name: 'Type',
      bytes: 2,
      format: 'hex',
      names: { 0x0806: 'ARP', 0x0800: 'IPv4', 0x86dd: 'IPv6', 0x8100: '802.1Q Virtual LAN' },
      tr: 'Çerçevenin içinde hangi protokolün taşındığı. 0x0806 ARP demektir.',
      en: 'Which protocol the frame carries. 0x0806 means ARP.',
    },
  ],
};

// 802.1Q etiketi: trunk'ta Ethernet başlığındaki Type alanının yerine girer. Önce 0x8100 gelir, sonra iki baytlık
// TCI ve asıl Type. Çerçeve 4 bayt büyür.
const DOT1Q: LayerDef = {
  key: 'dot1q',
  title: (v) => `802.1Q Virtual LAN, PRI: ${Number(v.tci) >> 13}, DEI: ${(Number(v.tci) >> 12) & 1}, ID: ${Number(v.tci) & 0xfff}`,
  fields: [
    {
      key: 'tci',
      name: 'TCI',
      bytes: 2,
      format: 'hex',
      show: (n) => `Priority: ${n >> 13}, DEI: ${(n >> 12) & 1}, ID: ${n & 0xfff}`,
      parts: [
        {
          key: 'pri',
          short: 'PRI',
          bits: 3,
          tr: 'Öncelik, 0 ile 7 arası. Ses gibi acele trafik yüksek öncelik alır; burada 0.',
          en: 'Priority, from 0 to 7. Urgent traffic such as voice gets a high priority; here it is 0.',
        },
        {
          key: 'dei',
          short: 'DEI',
          bits: 1,
          tr: 'Yoğunlukta önce atılabilecek çerçeveyi işaretler; burada 0.',
          en: 'Marks a frame that may be dropped first under congestion; here it is 0.',
        },
        {
          key: 'vid',
          short: 'VLAN ID',
          bits: 12,
          tr: 'Çerçevenin ait olduğu VLAN. 12 bit olduğu için 1 ile 4094 arası VLAN kullanılabilir.',
          en: 'The VLAN the frame belongs to. It is 12 bits, so VLANs from 1 to 4094 can be used.',
        },
      ],
      tr: 'Etiketin bilgisi: öncelik, DEI biti ve VLAN numarası. Karşı switch çerçeveyi bu numaranın VLAN\'ına koyar.',
      en: 'The tag information: priority, the DEI bit and the VLAN number. The switch at the other end puts the frame into this VLAN.',
    },
    {
      key: 'type',
      name: 'Type',
      bytes: 2,
      format: 'hex',
      names: { 0x0806: 'ARP', 0x0800: 'IPv4', 0x86dd: 'IPv6' },
      tr: 'Etiketten sonra çerçevenin asıl Type alanı, içinde hangi protokolün taşındığı.',
      en: 'The original Type field of the frame after the tag, which protocol it carries.',
    },
  ],
};

// IEEE 802.3 çerçevesi: Type yerine uzunluk taşır. Spanning Tree BPDU'ları bu biçimde ve LLC başlığıyla gider.
const ETHERNET_8023: LayerDef = {
  key: 'eth8023',
  title: (v) => `IEEE 802.3 Ethernet, Src: ${v.src}, Dst: ${v.dst}`,
  fields: [
    {
      key: 'dst',
      name: 'Destination',
      bytes: 6,
      format: 'mac',
      tr: "Spanning Tree'nin çoklu yayın adresi 01:80:c2:00:00:00. Bu adrese gelen çerçeveyi switch iletmez, kendisi işler.",
      en: 'The Spanning Tree multicast address 01:80:c2:00:00:00. A switch does not forward a frame sent to this address, it processes it itself.',
    },
    {
      key: 'src',
      name: 'Source',
      bytes: 6,
      format: 'mac',
      tr: "BPDU'yu gönderen portun MAC adresi.",
      en: 'MAC address of the port that sent the BPDU.',
    },
    {
      key: 'length',
      name: 'Length',
      bytes: 2,
      format: 'uint',
      compute: 'eth-length',
      tr: "Bu alan 1500'den küçükse Type değil, ardından gelen verinin bayt sayısıdır; çerçeve IEEE 802.3 biçimindedir.",
      en: 'When this field is below 1500 it is not a Type but the number of bytes that follow; the frame is in IEEE 802.3 format.',
    },
  ],
};

const LLC: LayerDef = {
  key: 'llc',
  title: (v) => `Logical-Link Control, DSAP: ${v.dsap === 0x42 ? 'Spanning Tree BPDU' : v.dsap}, SSAP: ${v.ssap === 0x42 ? 'Spanning Tree BPDU' : v.ssap}`,
  fields: [
    {
      key: 'dsap',
      name: 'DSAP',
      bytes: 1,
      format: 'hex',
      names: { 0x42: 'Spanning Tree BPDU' },
      tr: 'Verinin hangi protokole gittiği. 0x42 Spanning Tree demektir.',
      en: 'Which protocol the data goes to. 0x42 means Spanning Tree.',
    },
    {
      key: 'ssap',
      name: 'SSAP',
      bytes: 1,
      format: 'hex',
      names: { 0x42: 'Spanning Tree BPDU' },
      tr: 'Verinin hangi protokolden geldiği; burada da Spanning Tree.',
      en: 'Which protocol the data comes from; here also Spanning Tree.',
    },
    {
      key: 'control',
      name: 'Control field',
      bytes: 1,
      format: 'hex',
      names: { 0x03: 'U, func=UI' },
      tr: 'Bağlantısız, numarasız bilgi çerçevesi. Alındı onayı yoktur.',
      en: 'A connectionless, unnumbered information frame. There is no acknowledgement.',
    },
  ],
};

const STP_TIME = (n: number) => `${n / 256}`;
const bridgeParts = (who: 'Root' | 'Bridge') =>
  [
    {
      key: 'prio',
      short: 'Priority',
      bits: 4,
      tr: `${who === 'Root' ? 'Root' : 'Gönderen'} switch'in önceliği, 4096'nın katı. Küçük olan kazanır.`,
      en: `Priority of the ${who === 'Root' ? 'root' : 'sending'} switch, a multiple of 4096. The lower one wins.`,
    },
    {
      key: 'ext',
      short: 'Sys ID Ext',
      bits: 12,
      tr: "Sistem kimliği uzantısı: Cisco buraya VLAN numarasını yazar, VLAN 1'de 1.",
      en: 'System ID extension: Cisco writes the VLAN number here, 1 for VLAN 1.',
    },
  ] as const;

const STP_BPDU: LayerDef = {
  key: 'stp',
  title: () => 'Spanning Tree Protocol',
  fields: [
    { key: 'proto', name: 'Protocol Identifier', bytes: 2, format: 'hex', names: { 0: 'Spanning Tree Protocol' }, tr: 'Her zaman 0.', en: 'Always 0.' },
    { key: 'version', name: 'Protocol Version Identifier', bytes: 1, format: 'uint', names: { 0: 'Spanning Tree' }, tr: "0 klasik STP'dir, 802.1D.", en: '0 is classic STP, 802.1D.' },
    { key: 'type', name: 'BPDU Type', bytes: 1, format: 'hex', names: { 0: 'Configuration' }, tr: 'Configuration BPDU: root seçimi ve yol maliyeti bilgisini taşır.', en: 'Configuration BPDU: carries the root election and path cost information.' },
    { key: 'flags', name: 'BPDU flags', bytes: 1, format: 'hex', tr: 'Topoloji değişikliği bayrakları; burada değişiklik yok.', en: 'Topology change flags; no change here.' },
    {
      key: 'rootPrio',
      name: 'Root Bridge Priority',
      bytes: 2,
      format: 'uint',
      show: (n) => `${n & 0xf000}, System ID Extension: ${n & 0xfff}`,
      parts: bridgeParts('Root'),
      tr: "Gönderenin root sandığı switch'in önceliği.",
      en: 'Priority of the switch the sender believes is the root.',
    },
    { key: 'rootMac', name: 'Root Bridge System ID', bytes: 6, format: 'mac', tr: "Root sanılan switch'in MAC adresi. Öncelikler eşitse küçük MAC adresi kazanır.", en: 'MAC address of the believed root. When priorities are equal, the lower MAC address wins.' },
    { key: 'cost', name: 'Root Path Cost', bytes: 4, format: 'uint', tr: "Gönderenin root'a toplam yol maliyeti. Root kendisi 0 yazar.", en: 'Total path cost from the sender to the root. The root itself writes 0.' },
    {
      key: 'bridgePrio',
      name: 'Bridge Priority',
      bytes: 2,
      format: 'uint',
      show: (n) => `${n & 0xf000}, System ID Extension: ${n & 0xfff}`,
      parts: bridgeParts('Bridge'),
      tr: "BPDU'yu gönderen switch'in önceliği.",
      en: 'Priority of the switch that sent the BPDU.',
    },
    { key: 'bridgeMac', name: 'Bridge System ID', bytes: 6, format: 'mac', tr: "BPDU'yu gönderen switch'in MAC adresi.", en: 'MAC address of the switch that sent the BPDU.' },
    {
      key: 'port',
      name: 'Port identifier',
      bytes: 2,
      format: 'hex',
      tr: 'Gönderen portun kimliği: önce port önceliği 128, sonra port numarası. Maliyet ve Bridge ID eşitse küçük olan kazanır.',
      en: 'ID of the sending port: first the port priority 128, then the port number. When cost and Bridge ID are equal, the lower one wins.',
    },
    { key: 'age', name: 'Message Age', bytes: 2, format: 'uint', show: STP_TIME, tr: "BPDU root'tan çıkalı kaç switch geçti; her switch 1 ekler.", en: 'How many switches the BPDU has passed since it left the root; each switch adds 1.' },
    { key: 'maxAge', name: 'Max Age', bytes: 2, format: 'uint', show: STP_TIME, tr: 'BPDU bu kadar saniye gelmezse bilgi eskir ve port yeniden hesaplanır.', en: 'If no BPDU arrives for this many seconds, the information expires and the port is recalculated.' },
    { key: 'hello', name: 'Hello Time', bytes: 2, format: 'uint', show: STP_TIME, tr: "Root'un BPDU gönderme aralığı, saniye.", en: 'How often the root sends a BPDU, in seconds.' },
    { key: 'delay', name: 'Forward Delay', bytes: 2, format: 'uint', show: STP_TIME, tr: 'Port iletmeye başlamadan önce listening ve learning durumlarında bu kadar saniye bekler.', en: 'A port waits this many seconds in each of the listening and learning states before it forwards.' },
  ],
};

// 802.11 çerçevelerinin başlığı. Frame Control'ün ilk baytı tür ve alt tür, ikincisi bayraklardır; Wireshark iki baytı
// yazıldığı sırayla gösterir. Duration ve Sequence küçük uçtandır. FCS yakalamada yoktur, gösterilmez.
const WLAN_FLAGS = (fc: number) => {
  const f = fc & 0xff;
  return ['O', 'P', 'D', 'M', 'R', 'F', 'F', 'T'].map((ch, i) => (f & (0x80 >> i) ? ch : '.')).join('');
};
const WLAN_KINDS: Readonly<Record<number, string>> = { 0xb4: 'Request-to-send', 0xc4: 'Clear-to-send', 0xd4: 'Acknowledgement', 0x08: 'Data' };
const wlanTitle = (v: Readonly<Record<string, FieldValue>>) => {
  const fc = Number(v.fc);
  return `IEEE 802.11 ${WLAN_KINDS[fc >> 8] ?? 'Frame'}, Flags: ${WLAN_FLAGS(fc)}`;
};
const WLAN_FC = (tr: string, en: string): FieldDef => ({
  key: 'fc',
  name: 'Frame Control Field',
  bytes: 2,
  format: 'hex',
  names: { 0xb400: 'Request-to-send', 0xc400: 'Clear-to-send', 0xd400: 'Acknowledgement', 0x0801: 'Data, To DS', 0x0809: 'Data, To DS, Retry' },
  tr,
  en,
});
const WLAN_DURATION = (tr: string, en: string): FieldDef => ({ key: 'dur', name: 'Duration', bytes: 2, format: 'uint', le: true, show: (n) => `${n} microseconds`, tr, en });
const WLAN_RA = (tr: string, en: string): FieldDef => ({ key: 'ra', name: 'Receiver address', bytes: 6, format: 'mac', tr, en });

const WLAN_RTS: LayerDef = {
  key: 'wlan-rts',
  title: wlanTitle,
  fields: [
    WLAN_FC('Tür kontrol, alt tür RTS. İstasyon kanalı veri göndermeden önce ayırmak ister.', 'Type control, subtype RTS. The station asks to reserve the channel before it sends data.'),
    WLAN_DURATION(
      'Bu çerçeveden sonra alışverişin daha ne kadar süreceği: SIFS, CTS, SIFS, DATA, SIFS ve ACK. RTS\'i duyan istasyonlar NAV\'ını bu kadar kurar.',
      'How long the exchange lasts after this frame: SIFS, CTS, SIFS, DATA, SIFS and ACK. Stations that hear the RTS set their NAV for this long.',
    ),
    WLAN_RA('Alıcı, yani erişim noktası.', 'The receiver, the access point.'),
    { key: 'ta', name: 'Transmitter address', bytes: 6, format: 'mac', tr: 'RTS\'i gönderen istasyonun MAC adresi.', en: 'MAC address of the station that sends the RTS.' },
  ],
};

const WLAN_CTS: LayerDef = {
  key: 'wlan-cts',
  title: wlanTitle,
  fields: [
    WLAN_FC('Tür kontrol, alt tür CTS. AP kanalı RTS\'i gönderen istasyona ayırır.', 'Type control, subtype CTS. The AP reserves the channel for the station that sent the RTS.'),
    WLAN_DURATION(
      'RTS\'teki süreden SIFS ve CTS düşülür. AP\'yi herkes duyduğu için CTS, göndereni duymayan istasyonlarda da NAV kurar.',
      'The duration in the RTS minus SIFS and the CTS. Everyone hears the AP, so the CTS sets the NAV even at stations that cannot hear the sender.',
    ),
    WLAN_RA('Kanalın ayrıldığı istasyon. CTS\'te gönderen adresi yoktur.', 'The station the channel is reserved for. A CTS has no transmitter address.'),
  ],
};

const WLAN_ACK: LayerDef = {
  key: 'wlan-ack',
  title: wlanTitle,
  fields: [
    WLAN_FC('Tür kontrol, alt tür ACK. AP çerçeveyi bozulmadan aldığını bildirir.', 'Type control, subtype ACK. The AP reports that it received the frame intact.'),
    WLAN_DURATION('Alışveriş bu çerçeveyle biter; Duration 0 olur ve NAV kurulmaz.', 'The exchange ends with this frame; the duration is 0 and no NAV is set.'),
    WLAN_RA('Verisi onaylanan istasyon.', 'The station whose data is acknowledged.'),
  ],
};

const WLAN_DATA: LayerDef = {
  key: 'wlan-data',
  title: wlanTitle,
  fields: [
    WLAN_FC(
      'Tür veri. To DS bayrağı çerçevenin AP üzerinden kablolu ağa gittiğini söyler. Yeniden denemede Retry bayrağı da 1 olur.',
      'Type data. The To DS flag says that the frame goes through the AP to the wired network. On a retry the Retry flag is also 1.',
    ),
    WLAN_DURATION('Bu çerçeveden sonra SIFS ve ACK gelecek; duyan istasyonlar NAV\'ı ACK\'in sonuna kadar kurar.', 'SIFS and an ACK follow this frame; stations that hear it set their NAV until the end of the ACK.'),
    WLAN_RA('Alıcı, yani AP. Wireshark bu adresi BSS Id olarak da gösterir.', 'The receiver, the AP. Wireshark also shows this address as the BSS Id.'),
    { key: 'ta', name: 'Transmitter address', bytes: 6, format: 'mac', tr: 'Gönderen istasyonun MAC adresi.', en: 'MAC address of the sending station.' },
    {
      key: 'da',
      name: 'Destination address',
      bytes: 6,
      format: 'mac',
      tr: 'Paketin asıl hedefi, kablolu ağdaki router. Ethernet\'te tek adres yeterken 802.11\'de üç adres gerekir.',
      en: 'The real destination of the packet, the router on the wired network. Ethernet needs one address here; 802.11 needs three.',
    },
    {
      key: 'seq',
      name: 'Sequence number',
      bytes: 2,
      format: 'uint',
      le: true,
      show: (n) => `${n >> 4}`,
      tr: 'Çerçevenin sıra numarası; alt 4 bit parça numarasıdır. Yeniden denemede aynı kalır, AP kopyayı bundan tanır.',
      en: 'The sequence number of the frame; the low 4 bits are the fragment number. It stays the same on a retry, and the AP recognizes a copy by it.',
    },
  ],
};

// 802.11'de veri LLC ve SNAP başlığıyla taşınır; SNAP'teki Type, Ethernet'teki Type alanının yerini tutar.
const LLC_SNAP: LayerDef = {
  key: 'llc-snap',
  title: () => 'Logical-Link Control',
  fields: [
    { key: 'dsap', name: 'DSAP', bytes: 1, format: 'hex', names: { 0xaa: 'SNAP' }, tr: '0xaa, ardından SNAP başlığı geldiğini söyler.', en: '0xaa says that a SNAP header follows.' },
    { key: 'ssap', name: 'SSAP', bytes: 1, format: 'hex', names: { 0xaa: 'SNAP' }, tr: 'Kaynak tarafında da SNAP.', en: 'SNAP on the source side too.' },
    { key: 'control', name: 'Control field', bytes: 1, format: 'hex', names: { 0x03: 'U, func=UI' }, tr: 'Bağlantısız, numarasız bilgi çerçevesi.', en: 'A connectionless, unnumbered information frame.' },
    { key: 'oui', name: 'Organization Code', bytes: 3, format: 'hex', names: { 0: 'Encapsulated Ethernet' }, tr: '0, ardından gelen Type alanının Ethernet\'teki gibi okunacağını söyler.', en: '0 says that the Type field that follows is read as in Ethernet.' },
    { key: 'type', name: 'Type', bytes: 2, format: 'hex', names: { 0x0800: 'IPv4' }, tr: 'Taşınan protokol; 0x0800 IPv4 demektir.', en: 'The carried protocol; 0x0800 means IPv4.' },
  ],
};

const ARP: LayerDef = {
  key: 'arp',
  title: (v) => `Address Resolution Protocol (${v.opcode === 2 ? 'reply' : 'request'})`,
  fields: [
    {
      key: 'htype',
      name: 'Hardware type',
      bytes: 2,
      format: 'uint',
      names: { 1: 'Ethernet' },
      tr: 'Fiziksel ağın türü. 1, Ethernet demektir.',
      en: 'Type of the physical network. 1 means Ethernet.',
    },
    {
      key: 'ptype',
      name: 'Protocol type',
      bytes: 2,
      format: 'hex',
      names: { 0x0800: 'IPv4' },
      tr: 'Çözülmek istenen adresin protokolü. 0x0800 IPv4 demektir.',
      en: 'Protocol of the address being resolved. 0x0800 means IPv4.',
    },
    {
      key: 'hlen',
      name: 'Hardware size',
      bytes: 1,
      format: 'uint',
      tr: 'Donanım adresinin bayt uzunluğu. MAC adresi 6 bayttır.',
      en: 'Length of the hardware address in bytes. A MAC address is 6 bytes.',
    },
    {
      key: 'plen',
      name: 'Protocol size',
      bytes: 1,
      format: 'uint',
      tr: 'Protokol adresinin bayt uzunluğu. IPv4 adresi 4 bayttır.',
      en: 'Length of the protocol address in bytes. An IPv4 address is 4 bytes.',
    },
    {
      key: 'opcode',
      name: 'Opcode',
      bytes: 2,
      format: 'uint',
      names: { 1: 'request', 2: 'reply' },
      tr: 'İşlem: 1 istek, 2 cevap.',
      en: 'Operation: 1 is a request, 2 is a reply.',
    },
    {
      key: 'sha',
      name: 'Sender MAC address',
      bytes: 6,
      format: 'mac',
      tr: 'Gönderenin MAC adresi. Cevabı alan cihaz bu eşleşmeyi kendi önbelleğine de yazar.',
      en: 'MAC address of the sender. The receiver also stores this mapping in its own cache.',
    },
    {
      key: 'spa',
      name: 'Sender IP address',
      bytes: 4,
      format: 'ipv4',
      tr: 'Gönderenin IP adresi.',
      en: 'IP address of the sender.',
    },
    {
      key: 'tha',
      name: 'Target MAC address',
      bytes: 6,
      format: 'mac',
      tr: 'Hedefin MAC adresi. İstekte bilinmediği için sıfırlarla doldurulur.',
      en: 'MAC address of the target. In a request it is unknown, so it is filled with zeros.',
    },
    {
      key: 'tpa',
      name: 'Target IP address',
      bytes: 4,
      format: 'ipv4',
      tr: 'MAC adresi sorulan cihazın IP adresi.',
      en: 'IP address of the device whose MAC address is being asked for.',
    },
  ],
};

const hex = (n: number, bytes: number) => `0x${n.toString(16).padStart(bytes * 2, '0')}`;

const IPV4: LayerDef = {
  key: 'ipv4',
  title: (v) => `Internet Protocol Version 4, Src: ${v.src}, Dst: ${v.dst}`,
  fields: [
    {
      key: 'verihl',
      name: 'Version',
      bytes: 1,
      format: 'hex',
      show: (n) => `${n >> 4}, Header Length: ${(n & 15) * 4} bytes`,
      parts: [
        { key: 'version', short: 'Version', bits: 4, tr: 'IP sürümü. IPv4 için 4.', en: 'The IP version. 4 for IPv4.' },
        {
          key: 'ihl',
          short: 'IHL',
          bits: 4,
          tr: 'Başlık uzunluğu, 4 baytlık birimlerle. Seçenek yoksa 5, yani 20 bayt.',
          en: 'Header length in 4-byte units. 5 without options, which is 20 bytes.',
        },
      ],
      tr: 'İlk dört bit sürüm, yani 4. Son dört bit başlık uzunluğunu 4 baytlık birimlerle verir, 5 birim 20 bayt eder.',
      en: 'The first four bits are the version, 4. The last four bits give the header length in 4-byte units, 5 units is 20 bytes.',
    },
    {
      key: 'tos',
      name: 'Differentiated Services Field',
      short: 'ToS',
      bytes: 1,
      format: 'hex',
      tr: 'Paketin öncelik sınıfı. Sıradan trafikte 0 kalır.',
      en: 'The priority class of the packet. It stays 0 for ordinary traffic.',
    },
    {
      key: 'totlen',
      name: 'Total Length',
      bytes: 2,
      format: 'uint',
      compute: 'ipv4-length',
      tr: 'IP başlığı ile içindeki TCP segmentinin toplam bayt sayısı. Ethernet başlığı sayılmaz.',
      en: 'The total number of bytes of the IP header and the TCP segment inside it. The Ethernet header is not counted.',
    },
    {
      key: 'id',
      name: 'Identification',
      bytes: 2,
      format: 'uint',
      show: (n) => `0x${n.toString(16).padStart(4, '0')} (${n})`,
      tr: 'Paketin kimliği. Paket parçalanırsa parçalar bu değerle yeniden birleştirilir.',
      en: 'The packet identifier. If the packet is fragmented, the pieces are reassembled by this value.',
    },
    {
      key: 'flagsfrag',
      name: 'Flags',
      bytes: 2,
      format: 'hex',
      show: (n) => `0x${(n >> 13).toString(16)}${n & 0x4000 ? ", Don't fragment" : ''}${n & 0x2000 ? ', More fragments' : ''}, Fragment Offset: ${n & 0x1fff}`,
      parts: [
        {
          key: 'flags',
          short: 'Flags',
          bits: 3,
          show: 'bits',
          tr: 'Üç bit: ayrılmış bit, DF ve MF. DF parçalamayı yasaklar. MF 1 ise arkadan başka parça gelir, son parçada 0 olur.',
          en: 'Three bits: a reserved bit, DF and MF. DF forbids fragmentation. MF is 1 when more fragments follow and 0 in the last one.',
        },
        {
          key: 'offset',
          short: 'Fragment Offset',
          bits: 13,
          tr: 'Parçanın verisinin, asıl datagramın verisi içinde nerede başladığı. 8 baytlık birimlerle yazılır, 185 demek 1480. bayt demektir.',
          en: "Where this fragment's data starts within the original datagram's data. It is written in 8-byte units, so 185 means byte 1480.",
        },
      ],
      tr: 'Parçalama bayrakları. Don\'t fragment, yolda paketin bölünmemesini ister.',
      en: "Fragmentation flags. Don't fragment asks that the packet is not split on the way.",
    },
    {
      key: 'ttl',
      name: 'Time to Live',
      short: 'TTL',
      bytes: 1,
      format: 'uint',
      tr: 'Her router bu sayıyı bir azaltır, sıfır olunca paket atılır. Gelen paketin TTL değeri yolda kaç router geçtiğini ele verir.',
      en: 'Every router lowers this number by one, and the packet is dropped at zero. The TTL of an arriving packet hints at how many routers it passed.',
    },
    {
      key: 'proto',
      name: 'Protocol',
      bytes: 1,
      format: 'uint',
      names: { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6' },
      tr: 'İçerideki protokol. 1 ICMP, 6 TCP, 17 UDP demektir; 41 ise içeride bütün bir IPv6 paketi taşındığını söyler.',
      en: 'The protocol inside. 1 means ICMP, 6 TCP and 17 UDP; 41 says a whole IPv6 packet is carried inside.',
    },
    {
      key: 'csum',
      name: 'Header Checksum',
      bytes: 2,
      format: 'hex',
      compute: 'ipv4-checksum',
      tr: 'Yalnızca IP başlığının sağlama toplamı. Başlığın 16 bitlik sözcükleri birler tümleyeniyle toplanır.',
      en: "The checksum of the IP header only. The header's 16-bit words are added with ones' complement arithmetic.",
    },
    { key: 'src', name: 'Source Address', bytes: 4, format: 'ipv4', tr: 'Gönderenin IP adresi.', en: 'IP address of the sender.' },
    { key: 'dst', name: 'Destination Address', bytes: 4, format: 'ipv4', tr: 'Alıcının IP adresi.', en: 'IP address of the receiver.' },
  ],
};

const TCP_FLAGS: readonly [number, string][] = [
  [0x01, 'FIN'],
  [0x02, 'SYN'],
  [0x04, 'RST'],
  [0x08, 'PSH'],
  [0x10, 'ACK'],
];
export const tcpFlagNames = (flags: number): string =>
  TCP_FLAGS.filter(([bit]) => flags & bit)
    .map(([, name]) => name)
    .join(', ');

const tcpFields = (withMss: boolean): FieldDef[] => [
  { key: 'sport', name: 'Source Port', bytes: 2, format: 'uint', tr: 'Gönderen uygulamanın portu.', en: 'Port of the sending application.' },
  { key: 'dport', name: 'Destination Port', bytes: 2, format: 'uint', tr: 'Alıcı uygulamanın portu. 80, web sunucusudur.', en: 'Port of the receiving application. 80 is a web server.' },
  {
    key: 'seq',
    name: 'Sequence Number (raw)',
    bytes: 4,
    format: 'uint',
    tr: 'Bu segmentin ilk baytının sıra numarası. SYN de bir bayt sayılır, bu yüzden karşı taraf bir fazlasını bekler.',
    en: 'The sequence number of the first byte of this segment. SYN also counts as one byte, so the other side expects one more.',
  },
  {
    key: 'ack',
    name: 'Acknowledgment Number (raw)',
    bytes: 4,
    format: 'uint',
    tr: 'Karşı taraftan beklenen bir sonraki bayt. ACK bayrağı yoksa anlamı yoktur ve 0 olur.',
    en: 'The next byte expected from the other side. Without the ACK flag it has no meaning and is 0.',
  },
  {
    key: 'offflags',
    name: 'Header Length',
    bytes: 2,
    format: 'hex',
    compute: 'tcp-offset-flags',
    show: (n) => `${(n >> 12) * 4} bytes, Flags: ${hex(n & 0x1ff, 2).replace('0x0', '0x')} (${tcpFlagNames(n & 0x1ff)})`,
    tr: 'İlk dört bit TCP başlık uzunluğu, kalan bitler bayraklar: SYN bağlantı açar, ACK onaylar, FIN kapatır.',
    en: 'The first four bits are the TCP header length and the rest are flags: SYN opens a connection, ACK acknowledges, FIN closes.',
  },
  {
    key: 'win',
    name: 'Window',
    bytes: 2,
    format: 'uint',
    tr: 'Gönderenin şu an alabileceği bayt sayısı. Akış kontrolü bu değerle yapılır.',
    en: 'How many bytes the sender can receive right now. Flow control works with this value.',
  },
  {
    key: 'csum',
    name: 'Checksum',
    bytes: 2,
    format: 'hex',
    compute: 'tcp-checksum',
    tr: 'TCP sağlama toplamı. IP adreslerini içeren bir sahte başlıkla birlikte bütün segment üzerinden hesaplanır.',
    en: 'The TCP checksum. It is computed over the whole segment together with a pseudo header that holds the IP addresses.',
  },
  { key: 'urg', name: 'Urgent Pointer', bytes: 2, format: 'uint', tr: 'Acil veri göstergesi, pratikte kullanılmaz.', en: 'Urgent data pointer, unused in practice.' },
  ...(withMss
    ? [
        {
          key: 'opt',
          name: 'Options',
          bytes: 4,
          format: 'hex' as const,
          show: (n: number) => `Maximum segment size: ${n & 0xffff} bytes`,
          tr: 'Seçenekler. MSS, bu tarafın tek segmentte alabileceği en büyük veri miktarıdır ve yalnızca SYN segmentlerinde gönderilir.',
          en: 'Options. The MSS is the largest amount of data this side accepts in one segment and is only sent in SYN segments.',
        },
      ]
    : []),
];

const tcpTitle = (v: Readonly<Record<string, FieldValue>>) =>
  `Transmission Control Protocol, Src Port: ${v.sport}, Dst Port: ${v.dport}, Flags: ${tcpFlagNames(Number(v.flags ?? 0))}`;

const TCP: LayerDef = { key: 'tcp', title: tcpTitle, fields: tcpFields(false) };
const TCP_MSS: LayerDef = { key: 'tcp-mss', title: tcpTitle, fields: tcpFields(true) };

const UDP: LayerDef = {
  key: 'udp',
  title: (v) => `User Datagram Protocol, Src Port: ${v.sport}, Dst Port: ${v.dport}`,
  fields: [
    { key: 'sport', name: 'Source Port', bytes: 2, format: 'uint', tr: 'Gönderen uygulamanın portu.', en: 'Port of the sending application.' },
    {
      key: 'dport',
      name: 'Destination Port',
      bytes: 2,
      format: 'uint',
      tr: 'Alıcı uygulamanın portu. DNS sunucusu 53, DHCP sunucusu 67, DHCP istemcisi 68 numaralı portu kullanır.',
      en: 'Port of the receiving application. A DNS server uses port 53, a DHCP server port 67 and a DHCP client port 68.',
    },
    {
      key: 'length',
      name: 'Length',
      bytes: 2,
      format: 'uint',
      compute: 'udp-length',
      tr: 'UDP başlığı ile verinin toplam bayt sayısı. Başlık her zaman 8 bayttır.',
      en: 'The total number of bytes of the UDP header and the data. The header is always 8 bytes.',
    },
    {
      key: 'csum',
      name: 'Checksum',
      bytes: 2,
      format: 'hex',
      compute: 'udp-checksum',
      tr: "UDP sağlama toplamı, TCP gibi IP adreslerini içeren bir sahte başlıkla hesaplanır. UDP'nin hata denetimi bundan ibarettir, kayıp ya da sıra denetimi yoktur.",
      en: "The UDP checksum, computed like TCP's with a pseudo header that holds the IP addresses. This is all the error checking UDP does; there is no loss or order control.",
    },
  ],
};

const notGiven = () => 'not given';

const DHCP: LayerDef = {
  key: 'dhcp',
  title: (v) => `Dynamic Host Configuration Protocol (${v.msg})`,
  fields: [
    {
      key: 'op',
      name: 'Message type',
      bytes: 1,
      format: 'uint',
      names: { 1: 'Boot Request', 2: 'Boot Reply' },
      tr: 'İstemciden giden mesajlarda 1, sunucudan gelenlerde 2. Asıl DHCP mesaj türü seçeneklerdedir.',
      en: 'It is 1 in messages from the client and 2 in messages from the server. The actual DHCP message type is in the options.',
    },
    { key: 'htype', name: 'Hardware type', bytes: 1, format: 'hex', names: { 1: 'Ethernet' }, tr: 'Donanım türü, 1 Ethernet demektir.', en: 'The hardware type, 1 means Ethernet.' },
    { key: 'hlen', name: 'Hardware address length', bytes: 1, format: 'uint', tr: 'Donanım adresinin uzunluğu. MAC adresi 6 bayttır.', en: 'The length of the hardware address. A MAC address is 6 bytes.' },
    { key: 'hops', name: 'Hops', bytes: 1, format: 'uint', tr: 'Mesajı ileten DHCP aktarıcılarının sayısı. Aynı ağda 0.', en: 'The number of DHCP relays that forwarded the message. 0 on the same network.' },
    {
      key: 'xid',
      name: 'Transaction ID',
      bytes: 4,
      format: 'hex',
      tr: 'İstemcinin rastgele seçtiği numara. Cevaplar aynı numarayı taşır, istemci kendi isteğinin cevabını buradan tanır.',
      en: 'A random number chosen by the client. Replies carry the same number, so the client recognises the answer to its own request.',
    },
    { key: 'secs', name: 'Seconds elapsed', bytes: 2, format: 'uint', tr: 'İstemcinin adres almaya başladığından beri geçen saniye.', en: 'Seconds since the client started getting an address.' },
    {
      key: 'flags',
      name: 'Bootp flags',
      bytes: 2,
      format: 'hex',
      show: (n) => (n & 0x8000 ? '0x8000, Broadcast flag (Broadcast)' : '0x0000 (Unicast)'),
      tr: 'Yayın bayrağı. Kapalıysa sunucu cevabı istemcinin MAC adresine tek hedefli gönderir, açıksa herkese yayınlar.',
      en: "The broadcast flag. When it is off, the server sends the reply unicast to the client's MAC address; when it is on, it broadcasts.",
    },
    { key: 'ciaddr', name: 'Client IP address', bytes: 4, format: 'ipv4', tr: 'İstemcinin şu an kullandığı adres. İlk alışta 0.0.0.0, yenilemede kendi adresi.', en: 'The address the client uses now. 0.0.0.0 at first, its own address when renewing.' },
    { key: 'yiaddr', name: 'Your (client) IP address', bytes: 4, format: 'ipv4', tr: 'Sunucunun istemciye verdiği adres. Offer ve ACK mesajlarında dolar.', en: 'The address the server gives to the client. It is filled in Offer and ACK messages.' },
    { key: 'siaddr', name: 'Next server IP address', bytes: 4, format: 'ipv4', tr: 'Ağdan açılış için sonraki sunucu. Burada kullanılmıyor.', en: 'The next server for network boot. Not used here.' },
    { key: 'giaddr', name: 'Relay agent IP address', bytes: 4, format: 'ipv4', tr: 'DHCP aktarıcısının adresi. Sunucu başka ağdaysa dolar, burada 0.0.0.0.', en: 'The address of a DHCP relay. It is filled when the server is on another network, here 0.0.0.0.' },
    { key: 'chaddr', name: 'Client MAC address', bytes: 6, format: 'mac', tr: 'İstemcinin MAC adresi. Sunucu adresi bu MAC adresine ayırır.', en: "The client's MAC address. The server reserves the address for this MAC address." },
    { key: 'chpad', name: 'Client hardware address padding', bytes: 10, format: 'zeros', show: () => '00000000000000000000', tr: 'Donanım adresi alanı 16 bayttır, MAC adresinden artan 10 bayt sıfırdır.', en: 'The hardware address field is 16 bytes; the 10 bytes left after the MAC address are zero.' },
    { key: 'sname', name: 'Server host name', bytes: 64, format: 'zeros', show: notGiven, tr: 'Sunucu adı için ayrılmış 64 bayt, kullanılmıyor.', en: '64 bytes reserved for a server name, not used.' },
    { key: 'file', name: 'Boot file name', bytes: 128, format: 'zeros', show: notGiven, tr: 'Açılış dosyası adı için ayrılmış 128 bayt, kullanılmıyor.', en: '128 bytes reserved for a boot file name, not used.' },
    {
      key: 'cookie',
      name: 'Magic cookie',
      bytes: 4,
      format: 'hex',
      names: { 0x63825363: 'DHCP' },
      tr: 'Bu sabit sayı, ardından DHCP seçeneklerinin geldiğini söyler.',
      en: 'This fixed number says that DHCP options follow.',
    },
  ],
};

const DNS: LayerDef = {
  key: 'dns',
  title: (v) => `Domain Name System (${v.msg})`,
  fields: [
    {
      key: 'id',
      name: 'Transaction ID',
      bytes: 2,
      format: 'hex',
      tr: 'İstemcinin seçtiği numara. Cevap aynı numarayı taşır, istemci hangi sorunun cevabı olduğunu buradan anlar.',
      en: 'A number chosen by the client. The response carries the same number, so the client knows which question it answers.',
    },
    {
      key: 'flags',
      name: 'Flags',
      bytes: 2,
      format: 'hex',
      show: (n) => `0x${n.toString(16).padStart(4, '0')} ${n & 0x8000 ? `Standard query response, ${n & 0xf ? 'Error' : 'No error'}` : 'Standard query'}`,
      tr: 'İlk bit soru mu cevap mı olduğunu söyler. Recursion desired, sunucudan cevabı kendisinin bulmasını ister.',
      en: 'The first bit says whether this is a query or a response. Recursion desired asks the server to find the answer itself.',
    },
    { key: 'qd', name: 'Questions', bytes: 2, format: 'uint', tr: 'Sorulan soru sayısı.', en: 'The number of questions.' },
    { key: 'an', name: 'Answer RRs', bytes: 2, format: 'uint', tr: 'Cevap kaydı sayısı. Sorguda 0.', en: 'The number of answer records. 0 in a query.' },
    { key: 'ns', name: 'Authority RRs', bytes: 2, format: 'uint', tr: 'Yetkili sunucu kaydı sayısı.', en: 'The number of authority records.' },
    { key: 'ar', name: 'Additional RRs', bytes: 2, format: 'uint', tr: 'Ek kayıt sayısı.', en: 'The number of additional records.' },
  ],
};

// DNS soruları ve cevapları: values.list, örneğin q:example.com:A;a:example.com:A:300:203.0.113.10.
// AAAA cevabında adres IPv6'dır ve iki nokta içerir: a:example.com:AAAA:300:2001:db8::80.
// Cevaptaki ad, sorudaki ada işaret eden iki baytlık bir göstergeyle yazılır: c0 0c.
export const DNS_RECORDS = 'dns-rr';
const DNS_TYPES: Readonly<Record<string, number>> = { A: 1, AAAA: 28 };

interface EncodedRecord {
  readonly bytes: number[];
  readonly line: string;
  readonly answer: boolean;
  readonly type: string;
}

function dnsName(name: string, where: string): number[] {
  const labels = name.split('.');
  if (labels.some((l) => !/^[a-z0-9-]{1,63}$/i.test(l))) throw new FrameError(`${where}: geçersiz alan adı ${name}`);
  return [...labels.flatMap((l) => [l.length, ...textBytes(l)]), 0];
}

function dnsRecords(list: FieldValue | undefined): EncodedRecord[] {
  if (typeof list !== 'string' || list === '') throw new FrameError('dns-rr.list: kayıt listesi gerekli');
  return list.split(';').map((item) => {
    const [kind, name = '', type = '', ttl = '', ...rest] = item.split(':');
    const addr = rest.join(':');
    const code = DNS_TYPES[type];
    if (!code) throw new FrameError(`dns-rr: desteklenmeyen kayıt türü ${item}`);
    if (kind === 'q') return { bytes: [...dnsName(name, 'dns-rr'), 0, code, 0, 1], line: `${name}: type ${type}, class IN`, answer: false, type };
    if (kind !== 'a') throw new FrameError(`dns-rr: bilinmeyen kayıt ${item}`);
    const rdata = type === 'AAAA' ? ipv6Bytes(addr, 'dns-rr.addr') : ipv4Bytes(addr, 'dns-rr.addr');
    const shown = type === 'AAAA' ? compressIpv6(parseIpv6(addr) ?? []) : addr;
    return {
      bytes: [0xc0, 0x0c, 0, code, 0, 1, ...uintBytes(Number(ttl), 4, 'dns-rr.ttl'), 0, rdata.length, ...rdata],
      line: `${name}: type ${type}, class IN, ttl ${ttl}, addr ${shown}`,
      answer: true,
      type,
    };
  });
}

const RECORD_NOTE = {
  question: {
    tr: 'Soru: hangi ad için hangi tür kayıt isteniyor. A türü IPv4 adresi demektir. Ad, her parçanın önüne uzunluğu yazılarak kodlanır.',
    en: 'The question: which record type is wanted for which name. Type A means an IPv4 address. The name is encoded with the length in front of each part.',
  },
  answer: {
    tr: 'Cevap: adın IPv4 adresi. TTL, bu cevabın kaç saniye önbellekte tutulabileceğini söyler.',
    en: "The answer: the name's IPv4 address. The TTL says how many seconds this answer may be kept in a cache.",
  },
  question6: {
    tr: 'Soru: hangi ad için hangi tür kayıt isteniyor. AAAA türü 128 bitlik IPv6 adresi demektir; adı dört A, çünkü adres A kaydındakinin dört katı uzunlukta.',
    en: 'The question: which record type is wanted for which name. Type AAAA means a 128-bit IPv6 address; four As, because the address is four times as long as the one in an A record.',
  },
  answer6: {
    tr: 'Cevap: adın IPv6 adresi, 16 bayt. TTL, bu cevabın kaç saniye önbellekte tutulabileceğini söyler.',
    en: "The answer: the name's IPv6 address, 16 bytes. The TTL says how many seconds this answer may be kept in a cache.",
  },
};
const recordNote = (r: EncodedRecord) => RECORD_NOTE[`${r.answer ? 'answer' : 'question'}${r.type === 'AAAA' ? '6' : ''}` as keyof typeof RECORD_NOTE];

// DHCP seçenekleri: her biri kod, uzunluk ve değerden oluşur; 255 listeyi bitirir.
// Tanımda values.list kullanılır, örneğin 53=1;50=192.168.1.23;255.
export const DHCP_OPTIONS = 'dhcp-opt';
const DHCP_TYPES: Readonly<Record<number, string>> = { 1: 'Discover', 2: 'Offer', 3: 'Request', 4: 'Decline', 5: 'ACK', 6: 'NAK', 7: 'Release' };
const OPTION_DEFS: Readonly<Record<number, { name: string; kind: 'type' | 'ip' | 'u32' | 'list' | 'end'; tr: string; en: string }>> = {
  53: { name: 'DHCP Message Type', kind: 'type', tr: 'Asıl mesaj türü: Discover, Offer, Request ya da ACK.', en: 'The actual message type: Discover, Offer, Request or ACK.' },
  50: { name: 'Requested IP Address', kind: 'ip', tr: 'İstemcinin istediği adres. Request mesajında teklif edilen adres yazılır.', en: 'The address the client asks for. In a Request it is the offered address.' },
  54: { name: 'DHCP Server Identifier', kind: 'ip', tr: 'Teklifi yapan ya da seçilen sunucunun adresi. Request mesajında hangi teklifin kabul edildiğini söyler.', en: 'The address of the server that made or won the offer. In a Request it says which offer was accepted.' },
  51: { name: 'IP Address Lease Time', kind: 'u32', tr: 'Kira süresi, saniye. Süre dolmadan yenilenmezse adres geri alınır.', en: 'The lease time in seconds. If it is not renewed in time, the address is taken back.' },
  58: { name: 'Renewal Time Value', kind: 'u32', tr: 'T1: istemcinin kirayı yenilemeye başlayacağı an, genellikle sürenin yarısı.', en: 'T1, when the client starts renewing the lease, usually half of the lease time.' },
  1: { name: 'Subnet Mask', kind: 'ip', tr: 'Alt ağ maskesi. Hangi adreslerin aynı ağda olduğunu söyler.', en: 'The subnet mask. It says which addresses are on the same network.' },
  3: { name: 'Router', kind: 'ip', tr: 'Varsayılan ağ geçidi, başka ağlara giden paketlerin gönderileceği router.', en: 'The default gateway, the router that packets to other networks are sent to.' },
  6: { name: 'Domain Name Server', kind: 'ip', tr: 'Alan adlarını IP adresine çevirecek DNS sunucusu.', en: 'The DNS server that will turn domain names into IP addresses.' },
  55: { name: 'Parameter Request List', kind: 'list', tr: 'İstemcinin almak istediği seçeneklerin kodları: 1 maske, 3 router, 6 DNS.', en: 'The codes of the options the client wants: 1 mask, 3 router, 6 DNS.' },
  255: { name: 'End', kind: 'end', tr: 'Seçenek listesinin sonu.', en: 'The end of the option list.' },
};

interface EncodedOption {
  readonly code: number;
  readonly bytes: number[];
  readonly line: string;
}

function dhcpOptions(list: FieldValue | undefined): EncodedOption[] {
  if (typeof list !== 'string' || list === '') throw new FrameError('dhcp-opt.list: seçenek listesi gerekli');
  return list.split(';').map((item) => {
    const [codeText, value = ''] = item.split('=');
    const code = Number(codeText);
    const def = OPTION_DEFS[code];
    if (!def) throw new FrameError(`dhcp-opt: bilinmeyen seçenek ${item}`);
    if (def.kind === 'end') return { code, bytes: [255], line: 'Option: (255) End' };
    let data: number[];
    let shown: string;
    if (def.kind === 'type') {
      const n = Number(value);
      if (!DHCP_TYPES[n]) throw new FrameError(`dhcp-opt: geçersiz mesaj türü ${value}`);
      data = [n];
      shown = DHCP_TYPES[n] as string;
    } else if (def.kind === 'ip') {
      data = ipv4Bytes(value, `dhcp-opt.${code}`);
      shown = value;
    } else if (def.kind === 'u32') {
      const n = Number(value);
      data = uintBytes(n, 4, `dhcp-opt.${code}`);
      shown = `${n}s`;
    } else {
      data = value.split(',').map((x) => uintBytes(Number(x), 1, `dhcp-opt.${code}`)[0] as number);
      shown = value;
    }
    return { code, bytes: [code, data.length, ...data], line: `Option: (${code}) ${def.name} (${shown})` };
  });
}

// BGP UPDATE mesajı, RFC 4271 ve 4 baytlık AS numaraları için RFC 6793. Uzunluğu içeriğine göre değiştiği için
// alanları elle sıralanır. values: withdrawn geri çekilen önek, path AS_PATH, nexthop NEXT_HOP, nlri duyurulan önek;
// örneğin { withdrawn: '', path: '64501 64500', nexthop: '10.0.1.1', nlri: '203.0.113.0/24' }. Boş değer o kısmın
// mesajda olmadığını söyler: yalnızca geri çekme taşıyan mesajda yol özellikleri ve NLRI yoktur.
export const BGP_UPDATE = 'bgp-update';

interface EncodedPart {
  readonly key: string;
  readonly bytes: number[];
  readonly line: string;
  readonly tr: string;
  readonly en: string;
}

// Önek, uzunluk baytı ve ağ adresinin yalnızca gereken baytlarıyla yazılır: /24 için 3 bayt, /25 için 4 bayt.
function prefixBytes(prefix: string, where: string): number[] {
  const [addr = '', lenText = ''] = prefix.split('/');
  const len = Number(lenText);
  if (!Number.isInteger(len) || len < 0 || len > 32) throw new FrameError(`${where}: geçersiz önek ${prefix}`);
  return [len, ...ipv4Bytes(addr, where).slice(0, Math.ceil(len / 8))];
}

function bgpUpdate(values: Readonly<Record<string, FieldValue>>): EncodedPart[] {
  const text = (key: string) => {
    const v = values[key];
    if (typeof v !== 'string') throw new FrameError(`${BGP_UPDATE}.${key}: değer eksik`);
    return v;
  };
  const withdrawn = text('withdrawn');
  const path = text('path');
  const nexthop = text('nexthop');
  const nlri = text('nlri');
  if ((nlri === '') !== (path === '' && nexthop === '')) throw new FrameError(`${BGP_UPDATE}: NLRI yol özellikleriyle birlikte verilir`);
  if (withdrawn === '' && nlri === '') throw new FrameError(`${BGP_UPDATE}: mesaj boş`);
  const wd = withdrawn === '' ? [] : prefixBytes(withdrawn, `${BGP_UPDATE}.withdrawn`);
  const asns = path === '' ? [] : path.split(' ').map(Number);
  const attrs: EncodedPart[] = [];
  if (nlri !== '') {
    if (asns.length === 0 || asns.length > 255) throw new FrameError(`${BGP_UPDATE}.path: geçersiz yol ${path}`);
    attrs.push(
      {
        key: 'origin',
        // Bayrak 0x40: herkesin tanıdığı, aktarılan özellik. Tür 1, uzunluk 1, değer 0 yani IGP.
        bytes: [0x40, 1, 1, 0],
        line: 'Path Attribute - ORIGIN: IGP',
        tr: 'Önekin nereden geldiği: IGP, yani önek sahibi AS onu kendi ağından duyurdu.',
        en: 'Where the prefix came from: IGP, the owner AS announced it from its own network.',
      },
      {
        key: 'aspath',
        bytes: [0x40, 2, 2 + 4 * asns.length, 2, asns.length, ...asns.flatMap((n) => uintBytes(n, 4, `${BGP_UPDATE}.path`))],
        line: `Path Attribute - AS_PATH: ${path}`,
        tr: "Duyurunun geçtiği AS'ler, en yakından önek sahibine. Her AS duyuruyu iletirken kendi numarasını başa ekler; numarasını yolda gören AS duyuruyu döngü olarak atar.",
        en: 'The ASes the announcement passed through, from the nearest to the owner of the prefix. Each AS adds its own number at the front; an AS that sees its own number in the path drops the announcement as a loop.',
      },
      {
        key: 'nexthop',
        bytes: [0x40, 3, 4, ...ipv4Bytes(nexthop, `${BGP_UPDATE}.nexthop`)],
        line: `Path Attribute - NEXT_HOP: ${nexthop}`,
        tr: 'Bu önekin paketlerinin gönderileceği adres: duyuruyu gönderen komşu router.',
        en: 'The address packets for this prefix are sent to: the neighbor router that sent the announcement.',
      },
    );
  }
  const attrLen = attrs.reduce((n, a) => n + a.bytes.length, 0);
  const nl = nlri === '' ? [] : prefixBytes(nlri, `${BGP_UPDATE}.nlri`);
  const length = 19 + 2 + wd.length + 2 + attrLen + nl.length;
  return [
    {
      key: 'marker',
      bytes: Array.from({ length: 16 }, () => 0xff),
      line: `Marker: ${'ff'.repeat(16)}`,
      tr: "Bütün bitleri 1 olan 16 bayt. Her BGP mesajı bununla başlar; TCP akışında mesajın başını bulmayı kolaylaştırır.",
      en: 'Sixteen bytes of ones. Every BGP message starts with it, which makes the start of a message easy to find in the TCP stream.',
    },
    { key: 'length', bytes: uintBytes(length, 2, `${BGP_UPDATE}.length`), line: `Length: ${length}`, tr: 'Başlık dahil mesajın bayt sayısı.', en: 'The number of bytes in the message, header included.' },
    {
      key: 'type',
      bytes: [2],
      line: 'Type: UPDATE Message (2)',
      tr: 'Mesaj türü. 1 OPEN oturumu açar, 2 UPDATE yol duyurur ya da geri çeker, 4 KEEPALIVE oturumun canlı olduğunu söyler.',
      en: 'The message type. 1 OPEN starts the session, 2 UPDATE announces or withdraws routes, 4 KEEPALIVE says the session is alive.',
    },
    {
      key: 'wlen',
      bytes: uintBytes(wd.length, 2, `${BGP_UPDATE}.wlen`),
      line: `Withdrawn Routes Length: ${wd.length}`,
      tr: 'Geri çekilen öneklerin bayt sayısı; 0 ise mesaj hiçbir öneki geri çekmez.',
      en: 'The number of bytes of withdrawn prefixes; 0 means the message withdraws nothing.',
    },
    ...(withdrawn === ''
      ? []
      : [
          {
            key: 'withdrawn',
            bytes: wd,
            line: `Withdrawn Routes: ${withdrawn}`,
            tr: 'Artık ulaşılamayan önek. Komşu bu önek için bu AS üzerinden giden yolu tablosundan siler.',
            en: 'A prefix that can no longer be reached. The neighbor deletes the route through this AS from its table.',
          },
        ]),
    {
      key: 'alen',
      bytes: uintBytes(attrLen, 2, `${BGP_UPDATE}.alen`),
      line: `Total Path Attribute Length: ${attrLen}`,
      tr: 'Yol özelliklerinin bayt sayısı. Yalnızca geri çekme taşıyan mesajda 0 olur.',
      en: 'The number of bytes of path attributes. It is 0 in a message that only withdraws.',
    },
    ...attrs,
    ...(nlri === ''
      ? []
      : [
          {
            key: 'nlri',
            bytes: nl,
            line: `Network Layer Reachability Information (NLRI): ${nlri}`,
            tr: 'Duyurulan önek: bu AS üzerinden ulaşılabilen adresler.',
            en: 'The announced prefix: the addresses that can be reached through this AS.',
          },
        ]),
  ];
}

// Başlıkların taşıdığı veri: values.length bayt sıfır, values.text metninin baytları ya da values.bytes ham baytları.
// Metinli verinin başlığı values.title'dır, örneğin Hypertext Transfer Protocol. Ham baytlarda values.field verilirse
// panelde o adla tek bir satır olur, örneğin şifreli verinin Encrypted Application Data satırı.
export const DATA = 'data';

// Protokol metinleri ASCII'dir; başka harf bir yazım hatasıdır.
export function textBytes(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code > 127) throw new FrameError(`data.text: ASCII olmayan harf ${ch}`);
    out.push(code);
  }
  return out;
}

const RAW_NOTE = {
  tr: 'Taşınan veri. Wireshark içini çözemediği baytları ham olarak gösterir; şifreli veri de böyle görünür, anahtarı bilmeyen biri bu baytlardan mesajı çıkaramaz.',
  en: 'The carried data. Wireshark shows bytes it cannot decode as raw bytes. Encrypted data looks like this, and without the key nobody can recover the message from these bytes.',
};

const LINE_NOTE = {
  tr: 'Metnin bir satırı. Her harf bir bayttır, satır \\r\\n ile, yani 0d 0a baytlarıyla biter.',
  en: 'One line of the text. Every character is one byte, and the line ends with \\r\\n, the bytes 0d 0a.',
};

// Metinli veride her satır ayrı bir alan olur; Wireshark da HTTP isteğini satır satır gösterir.
function dataView(spec: LayerSpec, span: FieldSpan, layer: number, lang: 'tr' | 'en', bytes: readonly number[]) {
  const text = spec.values.text;
  const field = spec.values.field;
  if (typeof text !== 'string' && typeof field === 'string') {
    // İlk 12 bayt gösterilir; veri daha uzunsa satır üç noktayla biter.
    const shown = bytes.slice(span.start, Math.min(span.end, span.start + 12)).map((b) => b.toString(16).padStart(2, '0')).join('');
    const hex = span.end - span.start > 12 ? `${shown}…` : shown;
    return {
      title: typeof spec.values.title === 'string' ? spec.values.title : `Data (${span.end - span.start} bytes)`,
      fields: [{ id: `${layer}.bytes`, line: `${field}: ${hex}`, note: RAW_NOTE[lang], start: span.start, end: span.end }],
    };
  }
  if (typeof text !== 'string') return { title: `Data (${span.end - span.start} bytes)`, fields: [] };
  const fields: { id: string; line: string; note: string; start: number; end: number }[] = [];
  let at = span.start;
  text.split(/(?<=\r\n)/).forEach((line, i) => {
    fields.push({ id: `${layer}.line${i}`, line: line.replace(/\r\n$/, '\\r\\n'), note: LINE_NOTE[lang], start: at, end: at + line.length });
    at += line.length;
  });
  return { title: typeof spec.values.title === 'string' ? spec.values.title : `Data (${span.end - span.start} bytes)`, fields };
}

// IPv6 başlığı sabit 40 bayttır. Sağlama toplamı ve parçalama alanları yoktur; uzunluk yalnızca yükü sayar.
const IPV6: LayerDef = {
  key: 'ipv6',
  title: (v) => `Internet Protocol Version 6, Src: ${v.src}, Dst: ${v.dst}`,
  fields: [
    {
      key: 'vtcfl',
      name: 'Version',
      bytes: 4,
      format: 'hex',
      show: (n) => `${Math.floor(n / 2 ** 28)}, Traffic Class: 0x${((n >>> 20) & 255).toString(16).padStart(2, '0')}, Flow Label: 0x${(n & 0xfffff).toString(16).padStart(5, '0')}`,
      parts: [
        { key: 'version', short: 'Version', bits: 4, tr: 'IP sürümü. IPv6 için 6.', en: 'The IP version. 6 for IPv6.' },
        {
          key: 'tc',
          short: 'Traffic Class',
          bits: 8,
          tr: "Paketin öncelik sınıfı, IPv4'teki ToS alanının karşılığı. Sıradan trafikte 0 kalır.",
          en: 'The priority class of the packet, the counterpart of the ToS field in IPv4. It stays 0 for ordinary traffic.',
        },
        {
          key: 'fl',
          short: 'Flow Label',
          bits: 20,
          show: 'hex',
          tr: 'Aynı akışa ait paketleri işaretler. Router bu etiketle bir bağlantının paketlerini aynı yoldan gönderebilir.',
          en: 'Marks packets that belong to the same flow. A router can use it to send the packets of one connection along the same path.',
        },
      ],
      tr: 'İlk dört bit sürüm, yani 6. Sonra 8 bitlik trafik sınıfı ve 20 bitlik akış etiketi gelir.',
      en: 'The first four bits are the version, 6. Then come the 8-bit traffic class and the 20-bit flow label.',
    },
    {
      key: 'plen',
      name: 'Payload Length',
      bytes: 2,
      format: 'uint',
      compute: 'ipv6-length',
      tr: "Başlıktan sonra gelen yükün bayt sayısı. IPv4'teki Total Length'in aksine 40 baytlık başlığı saymaz.",
      en: "The number of bytes of the payload after the header. Unlike IPv4's Total Length it does not count the 40-byte header.",
    },
    {
      key: 'nh',
      name: 'Next Header',
      bytes: 1,
      format: 'uint',
      names: { 6: 'TCP', 17: 'UDP', 58: 'ICMPv6' },
      tr: "Başlıktan sonra ne geldiğini söyler, IPv4'teki Protocol alanının karşılığı. 6 TCP, 17 UDP, 58 ICMPv6 demektir.",
      en: "Says what comes after the header, the counterpart of the Protocol field in IPv4. 6 means TCP, 17 UDP and 58 ICMPv6.",
    },
    {
      key: 'hlim',
      name: 'Hop Limit',
      bytes: 1,
      format: 'uint',
      tr: "Her router bu sayıyı bir azaltır, sıfır olunca paket atılır. IPv4'teki TTL'in adı burada ne yaptığını söyler.",
      en: "Every router lowers this number by one and the packet is dropped at zero. The TTL of IPv4, renamed to say what it does.",
    },
    { key: 'src', name: 'Source Address', bytes: 16, format: 'ipv6', tr: 'Gönderenin 128 bitlik IPv6 adresi.', en: "The sender's 128-bit IPv6 address." },
    { key: 'dst', name: 'Destination Address', bytes: 16, format: 'ipv6', tr: 'Alıcının 128 bitlik IPv6 adresi.', en: "The receiver's 128-bit IPv6 address." },
  ],
};

// ICMP: hata ve bilgi mesajları. Time Exceeded ve Destination Unreachable, sorun çıkaran paketin IP başlığını ve
// verisinin başını taşır; gönderen hangi paketinin başına ne geldiğini buradan anlar. RFC 792.
const ICMP: LayerDef = {
  key: 'icmp',
  title: () => 'Internet Control Message Protocol',
  fields: [
    {
      key: 'type',
      name: 'Type',
      bytes: 1,
      format: 'uint',
      names: { 0: 'Echo (ping) reply', 3: 'Destination unreachable', 8: 'Echo (ping) request', 11: 'Time-to-live exceeded' },
      tr: 'Mesajın türü. 11 yolda TTL sıfırlandı, 3 hedefe ulaşılamadı, 8 ve 0 ping isteği ve cevabı demektir.',
      en: 'The message type. 11 means the TTL ran out on the way, 3 the destination is unreachable, 8 and 0 are the ping request and reply.',
    },
    {
      key: 'code',
      name: 'Code',
      bytes: 1,
      format: 'uint',
      tr: 'Türün ayrıntısı. Time Exceeded için 0 TTL bitti demektir. Destination Unreachable için 3, porta ulaşılamadı demektir.',
      en: 'The detail of the type. For Time Exceeded, 0 means the TTL ran out. For Destination Unreachable, 3 means the port is unreachable.',
    },
    {
      key: 'csum',
      name: 'Checksum',
      bytes: 2,
      format: 'hex',
      compute: 'icmp-checksum',
      tr: 'ICMP mesajının tamamının, içindeki eski paket dahil, birler tümleyeni sağlama toplamı.',
      en: "The ones' complement checksum of the whole ICMP message, the quoted old packet included.",
    },
    {
      key: 'rest',
      name: 'Unused',
      bytes: 4,
      format: 'hex',
      tr: "Bu iki türde kullanılmaz ve sıfırdır. Ping'de burada kimlik ve sıra numarası bulunur.",
      en: 'Unused and zero for these two types. In ping it holds the identifier and the sequence number.',
    },
  ],
};

// ICMPv6 Packet Too Big, RFC 4443 bölüm 3.2. IPv6'da router paketi parçalamaz; bağlantıya sığmayan paketi atar ve
// gönderene bu mesajla sığan en büyük boyu bildirir. Mesaj, atılan paketin başını 1280 baytı aşmayacak kadar taşır.
const ICMPV6_PTB: LayerDef = {
  key: 'icmpv6-ptb',
  title: () => 'Internet Control Message Protocol v6',
  fields: [
    {
      key: 'type',
      name: 'Type',
      bytes: 1,
      format: 'uint',
      names: { 1: 'Destination Unreachable', 2: 'Packet Too Big', 3: 'Time Exceeded', 128: 'Echo (ping) request', 129: 'Echo (ping) reply' },
      tr: "Mesajın türü. 2 paketin bağlantıya sığmadığını söyler. ICMPv6'da 128 ve üstü bilgi, altı hata mesajıdır.",
      en: 'The message type. 2 says the packet did not fit the link. In ICMPv6, 128 and above are informational, lower values are errors.',
    },
    { key: 'code', name: 'Code', bytes: 1, format: 'uint', tr: 'Packet Too Big için her zaman 0.', en: 'Always 0 for Packet Too Big.' },
    {
      key: 'csum',
      name: 'Checksum',
      bytes: 2,
      format: 'hex',
      compute: 'icmpv6-checksum',
      tr: "Sağlama toplamı. ICMP'den farklı olarak IPv6 adreslerini içeren sözde başlığı da kapsar; IPv6 başlığının kendi sağlama toplamı yoktur.",
      en: 'The checksum. Unlike ICMP it also covers a pseudo header with the IPv6 addresses, because the IPv6 header has no checksum of its own.',
    },
    {
      key: 'mtu',
      name: 'MTU',
      bytes: 4,
      format: 'uint',
      tr: 'Sonraki bağlantıya sığan en büyük IPv6 paketinin bayt sayısı. Gönderen bu yola giden paketlerini bu boya indirir.',
      en: 'The size in bytes of the largest IPv6 packet that fits the next link. The sender cuts its packets on this path down to it.',
    },
  ],
};

// TLS kayıt başlığı, RFC 8446 bölüm 5.1. TLS 1.3'te el sıkışmadan sonraki bütün kayıtlar dışarıdan Application Data
// görünür; kaydın gerçek türü şifreli verinin içindedir. Ardından şifreli veri gelir, ham baytlı bir veri katmanı olarak.
const TLS: LayerDef = {
  key: 'tls',
  title: (v) => `Transport Layer Security, TLSv1.3 Record Layer: Application Data Protocol: ${typeof v.app === 'string' ? v.app : 'Application Data'}`,
  fields: [
    {
      key: 'type',
      name: 'Opaque Type',
      short: 'Type',
      bytes: 1,
      format: 'uint',
      names: { 20: 'Change Cipher Spec', 21: 'Alert', 22: 'Handshake', 23: 'Application Data' },
      tr: "Kaydın dışarıdan görünen türü. TLS 1.3'te şifreli bütün kayıtlarda 23, yani Application Data yazar. Kaydın gerçek türü şifreli verinin içinde saklıdır, yoldaki biri onu da göremez.",
      en: 'The type of the record as seen from outside. In TLS 1.3 every encrypted record says 23, Application Data. The real type is hidden inside the encrypted data, so an observer cannot see it either.',
    },
    {
      key: 'version',
      name: 'Version',
      bytes: 2,
      format: 'hex',
      names: { 0x0301: 'TLS 1.0', 0x0302: 'TLS 1.1', 0x0303: 'TLS 1.2' },
      tr: "Eski ağ cihazları takılmasın diye TLS 1.3 de burada TLS 1.2'nin numarasını, 0x0303 yazar. Kullanılan gerçek sürüm el sıkışmada anlaşılır.",
      en: 'So that old network devices do not choke on it, TLS 1.3 also writes the number of TLS 1.2 here, 0x0303. The real version is agreed in the handshake.',
    },
    {
      key: 'length',
      name: 'Length',
      bytes: 2,
      format: 'uint',
      compute: 'tls-length',
      tr: 'Başlıktan sonra gelen şifreli verinin bayt sayısı. Şifreli veri mesajdan 17 bayt uzundur: sonuna 1 baytlık gerçek tür ve verinin yolda değişmediğini kanıtlayan 16 baytlık doğrulama etiketi eklenir.',
      en: 'The number of encrypted bytes after the header. The encrypted data is 17 bytes longer than the message: one byte for the real type and a 16-byte authentication tag that proves the data was not changed on the way.',
    },
  ],
};

export const LAYERS: Readonly<Record<string, LayerDef>> = {
  eth: ETHERNET,
  dot1q: DOT1Q,
  eth8023: ETHERNET_8023,
  llc: LLC,
  'llc-snap': LLC_SNAP,
  'wlan-rts': WLAN_RTS,
  'wlan-cts': WLAN_CTS,
  'wlan-ack': WLAN_ACK,
  'wlan-data': WLAN_DATA,
  stp: STP_BPDU,
  arp: ARP,
  ipv4: IPV4,
  ipv6: IPV6,
  icmp: ICMP,
  'icmpv6-ptb': ICMPV6_PTB,
  tcp: TCP,
  'tcp-mss': TCP_MSS,
  udp: UDP,
  dhcp: DHCP,
  dns: DNS,
  tls: TLS,
};

// Birler tümleyeni toplamı: 16 bitlik sözcükler toplanır, taşan bitler başa eklenir, sonuç ters çevrilir.
export function onesComplementSum(bytes: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 2) sum += ((bytes[i] ?? 0) << 8) + (bytes[i + 1] ?? 0);
  while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
  return sum;
}

const checksumOf = (bytes: readonly number[]) => ~onesComplementSum(bytes) & 0xffff;

export class FrameError extends Error {
  override name = 'FrameError';
}

function macBytes(v: FieldValue, where: string): number[] {
  const parts = String(v).split(':');
  if (parts.length !== 6 || parts.some((p) => !/^[0-9a-f]{2}$/i.test(p))) throw new FrameError(`${where}: geçersiz MAC adresi ${v}`);
  return parts.map((p) => Number.parseInt(p, 16));
}

function ipv4Bytes(v: FieldValue, where: string): number[] {
  const parts = String(v).split('.');
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : Number.NaN));
  if (parts.length !== 4 || nums.some((n) => !(n >= 0 && n <= 255))) throw new FrameError(`${where}: geçersiz IPv4 adresi ${v}`);
  return nums;
}

function ipv6Bytes(v: FieldValue, where: string): number[] {
  const groups = parseIpv6(String(v));
  if (!groups) throw new FrameError(`${where}: geçersiz IPv6 adresi ${v}`);
  return groupsToBytes(groups);
}

function uintBytes(v: FieldValue, size: number, where: string): number[] {
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isInteger(n) || n < 0 || n >= 2 ** (8 * size)) throw new FrameError(`${where}: ${size} bayta sığmayan değer ${v}`);
  return Array.from({ length: size }, (_, i) => Math.floor(n / 2 ** (8 * (size - 1 - i))) % 256);
}

export interface FieldSpan {
  readonly layer: number;
  readonly field: string;
  readonly start: number;
  readonly end: number;
}

export interface EncodedFrame {
  readonly bytes: readonly number[];
  readonly spans: readonly FieldSpan[];
  // Hesaplanan alanların bulunan değerleri, katman.alan anahtarıyla.
  readonly computed: Readonly<Record<string, number>>;
}

export function encodeFrame(frame: FrameSpec): EncodedFrame {
  const bytes: number[] = [];
  const spans: FieldSpan[] = [];
  const layerStart: number[] = [];
  frame.forEach((spec, layer) => {
    layerStart.push(bytes.length);
    // Taşınan veri: içeriği önemsiz, yalnızca uzunluğu başlıkların hesabına girer.
    if (spec.layer === DATA) {
      // Metin verilirse veri onun ASCII baytlarıdır, örneğin bir HTTP isteği; verilmezse length kadar sıfır.
      // Ham baytlar da verilebilir, virgülle ayrılmış; örneğin bir metnin UTF-8 baytları.
      const raw = spec.values.bytes;
      if (typeof raw === 'string') {
        const list = raw === '' ? [] : raw.split(',').map((x) => uintBytes(Number(x), 1, 'data.bytes')[0] as number);
        spans.push({ layer, field: 'bytes', start: bytes.length, end: bytes.length + list.length });
        bytes.push(...list);
        return;
      }
      const text = spec.values.text;
      if (typeof text === 'string') {
        const encoded = textBytes(text);
        spans.push({ layer, field: 'text', start: bytes.length, end: bytes.length + encoded.length });
        bytes.push(...encoded);
        return;
      }
      const n = Number(spec.values.length);
      if (!Number.isInteger(n) || n < 0 || n > 65535) throw new FrameError(`data.length: geçersiz uzunluk ${String(spec.values.length)}`);
      spans.push({ layer, field: 'length', start: bytes.length, end: bytes.length + n });
      for (let i = 0; i < n; i++) bytes.push(0);
      return;
    }
    if (spec.layer === DNS_RECORDS) {
      dnsRecords(spec.values.list).forEach((r, i) => {
        spans.push({ layer, field: `rr${i}`, start: bytes.length, end: bytes.length + r.bytes.length });
        bytes.push(...r.bytes);
      });
      return;
    }
    if (spec.layer === DHCP_OPTIONS) {
      dhcpOptions(spec.values.list).forEach((o, i) => {
        spans.push({ layer, field: `opt${i}`, start: bytes.length, end: bytes.length + o.bytes.length });
        bytes.push(...o.bytes);
      });
      return;
    }
    if (spec.layer === BGP_UPDATE) {
      for (const part of bgpUpdate(spec.values)) {
        spans.push({ layer, field: part.key, start: bytes.length, end: bytes.length + part.bytes.length });
        bytes.push(...part.bytes);
      }
      return;
    }
    const def = LAYERS[spec.layer];
    if (!def) throw new FrameError(`Bilinmeyen katman: ${spec.layer}`);
    for (const f of def.fields) {
      const where = `${spec.layer}.${f.key}`;
      // Hesaplanan alan önce sıfırla doldurulur, bütün baytlar yerleşince yazılır.
      const v = f.compute || f.format === 'zeros' ? 0 : spec.values[f.key];
      if (v === undefined) throw new FrameError(`${where}: değer eksik`);
      const part =
        f.format === 'zeros'
          ? Array.from({ length: f.bytes }, () => 0)
          : f.format === 'mac'
            ? macBytes(v, where)
            : f.format === 'ipv4'
              ? ipv4Bytes(v, where)
              : f.format === 'ipv6'
                ? ipv6Bytes(v, where)
                : uintBytes(v, f.bytes, where);
      if (f.le) part.reverse();
      if (part.length !== f.bytes) throw new FrameError(`${where}: ${f.bytes} bayt olmalı`);
      spans.push({ layer, field: f.key, start: bytes.length, end: bytes.length + part.length });
      bytes.push(...part);
    }
  });
  layerStart.push(bytes.length);

  const computed: Record<string, number> = {};
  const write = (layer: number, key: string, value: number) => {
    const span = spans.find((s) => s.layer === layer && s.field === key) as FieldSpan;
    uintBytes(value, span.end - span.start, key).forEach((b, i) => (bytes[span.start + i] = b));
    computed[`${layer}.${key}`] = value;
  };
  const layerBytes = (layer: number) => bytes.slice(layerStart[layer], layerStart[layer + 1]);
  // Sıra önemli: uzunluk ve bayraklar önce, sağlama toplamları en son yazılır.
  const order = ['eth-length', 'tls-length', 'ipv4-length', 'ipv6-length', 'udp-length', 'tcp-offset-flags', 'tcp-checksum', 'udp-checksum', 'icmpv6-checksum', 'ipv4-checksum', 'icmp-checksum'] as const;
  for (const kind of order) {
    frame.forEach((spec, layer) => {
      const def = LAYERS[spec.layer];
      if (!def) return;
      for (const f of def.fields.filter((x) => x.compute === kind)) {
        const start = layerStart[layer] as number;
        if (kind === 'ipv4-length') write(layer, f.key, bytes.length - start);
        if (kind === 'ipv6-length') write(layer, f.key, bytes.length - (layerStart[layer + 1] as number));
        if (kind === 'tls-length') write(layer, f.key, bytes.length - (layerStart[layer + 1] as number));
        if (kind === 'eth-length') write(layer, f.key, bytes.length - (layerStart[layer + 1] as number));
        if (kind === 'ipv4-checksum') write(layer, f.key, checksumOf(layerBytes(layer)));
        // ICMP toplamı mesajın sonuna kadar gider; içindeki eski paketin baytları önce yerine yazılmış olmalı.
        if (kind === 'icmp-checksum') write(layer, f.key, checksumOf(bytes.slice(start)));
        if (kind === 'tcp-offset-flags') {
          const flags = Number(spec.values.flags ?? 0);
          if (!Number.isInteger(flags) || flags < 0 || flags > 0x1ff) throw new FrameError(`${spec.layer}.flags: geçersiz bayrak ${flags}`);
          write(layer, f.key, ((layerBytes(layer).length / 4) << 12) | flags);
        }
        if (kind === 'udp-length') write(layer, f.key, bytes.length - start);
        if (kind === 'tcp-checksum' || kind === 'udp-checksum') {
          const ip = frame[layer - 1];
          const proto = kind === 'tcp-checksum' ? 6 : 17;
          if (ip?.layer !== 'ipv4' && ip?.layer !== 'ipv6') throw new FrameError(`${spec.layer}: önünde IP katmanı olmalı`);
          const segment = bytes.slice(start);
          // Sözde başlık: IPv4'te adresler, sıfır, protokol ve 2 baytlık uzunluk; IPv6'da adresler, 4 baytlık uzunluk,
          // üç sıfır bayt ve Next Header, RFC 8200 bölüm 8.1.
          const pseudo =
            ip.layer === 'ipv4'
              ? [...ipv4Bytes(ip.values.src ?? '', 'ipv4.src'), ...ipv4Bytes(ip.values.dst ?? '', 'ipv4.dst'), 0, proto, ...uintBytes(segment.length, 2, 'length')]
              : [...ipv6Bytes(ip.values.src ?? '', 'ipv6.src'), ...ipv6Bytes(ip.values.dst ?? '', 'ipv6.dst'), ...uintBytes(segment.length, 4, 'length'), 0, 0, 0, proto];
          const sum = checksumOf([...pseudo, ...segment]);
          // UDP'de 0 sağlama toplamı yok demektir; hesap 0 çıkarsa 0xffff yazılır.
          write(layer, f.key, kind === 'udp-checksum' && sum === 0 ? 0xffff : sum);
        }
        if (kind === 'icmpv6-checksum') {
          const ip = frame[layer - 1];
          if (ip?.layer !== 'ipv6') throw new FrameError(`${spec.layer}: önünde IPv6 katmanı olmalı`);
          const message = bytes.slice(start);
          const pseudo = [...ipv6Bytes(ip.values.src ?? '', 'ipv6.src'), ...ipv6Bytes(ip.values.dst ?? '', 'ipv6.dst'), ...uintBytes(message.length, 4, 'length'), 0, 0, 0, 58];
          write(layer, f.key, checksumOf([...pseudo, ...message]));
        }
      }
    });
  }
  return { bytes, spans, computed };
}

// Alanın Wireshark'taki satırı: Type: ARP (0x0806), Opcode: request (1) gibi.
export function fieldLine(f: FieldDef, v: FieldValue): string {
  if (f.show && typeof v === 'number') return `${f.name}: ${f.show(v)}`;
  const name = typeof v === 'number' ? f.names?.[v] : undefined;
  if (f.format === 'hex' && typeof v === 'number') {
    const hex = `0x${v.toString(16).padStart(f.bytes * 2, '0')}`;
    return `${f.name}: ${name ? `${name} (${hex})` : hex}`;
  }
  if (f.format === 'mac' && String(v).toLowerCase() === 'ff:ff:ff:ff:ff:ff') return `${f.name}: Broadcast (${v})`;
  if (f.format === 'ipv6') return `${f.name}: ${compressIpv6(parseIpv6(String(v)) ?? [])}`;
  return `${f.name}: ${name ? `${name} (${v})` : v}`;
}

// Bayt dökümü satırları: 0000  ff ff ff ... Wireshark satır başına 16 bayt gösterir; dar ekranda 8 bayt sığar.
export function hexRows(bytes: readonly number[], perRow = 16): { offset: string; cells: { index: number; hex: string }[] }[] {
  const rows = [];
  for (let i = 0; i < bytes.length; i += perRow) {
    rows.push({
      offset: i.toString(16).padStart(4, '0'),
      cells: bytes.slice(i, i + perRow).map((b, j) => ({ index: i + j, hex: b.toString(16).padStart(2, '0') })),
    });
  }
  return rows;
}

// Tarayıcıya gönderilen, fonksiyon içermeyen panel görünümü.
export interface FrameView {
  readonly bytes: readonly number[];
  readonly layers: readonly {
    readonly title: string;
    readonly fields: readonly { readonly id: string; readonly line: string; readonly note: string; readonly start: number; readonly end: number }[];
  }[];
}

export function frameView(frame: FrameSpec, lang: 'tr' | 'en'): FrameView {
  const { bytes, spans, computed } = encodeFrame(frame);
  const layers = frame.map((spec, layer) => {
    if (spec.layer === DATA) return dataView(spec, spans.find((s) => s.layer === layer) as FieldSpan, layer, lang, bytes);
    if (spec.layer === DNS_RECORDS) {
      const records = dnsRecords(spec.values.list);
      return {
        title: records.some((r) => r.answer) ? 'Queries and Answers' : 'Queries',
        fields: records.map((r, i) => {
          const span = spans.find((s) => s.layer === layer && s.field === `rr${i}`) as FieldSpan;
          return { id: `${layer}.rr${i}`, line: r.line, note: recordNote(r)[lang], start: span.start, end: span.end };
        }),
      };
    }
    if (spec.layer === DHCP_OPTIONS) {
      return {
        title: 'DHCP Options',
        fields: dhcpOptions(spec.values.list).map((o, i) => {
          const span = spans.find((s) => s.layer === layer && s.field === `opt${i}`) as FieldSpan;
          return { id: `${layer}.opt${i}`, line: o.line, note: (OPTION_DEFS[o.code] as { tr: string; en: string })[lang], start: span.start, end: span.end };
        }),
      };
    }
    if (spec.layer === BGP_UPDATE) {
      return {
        title: 'Border Gateway Protocol - UPDATE Message',
        fields: bgpUpdate(spec.values).map((part) => {
          const span = spans.find((s) => s.layer === layer && s.field === part.key) as FieldSpan;
          return { id: `${layer}.${part.key}`, line: part.line, note: part[lang], start: span.start, end: span.end };
        }),
      };
    }
    const def = LAYERS[spec.layer] as LayerDef;
    return {
      title: def.title(spec.values),
      fields: def.fields.map((f) => {
        const span = spans.find((s) => s.layer === layer && s.field === f.key) as FieldSpan;
        // Sıfır alanların değeri yazılmaz; satırı show verir.
        const value = computed[`${layer}.${f.key}`] ?? (f.format === 'zeros' ? 0 : (spec.values[f.key] as FieldValue));
        return { id: `${layer}.${f.key}`, line: fieldLine(f, value), note: f[lang], start: span.start, end: span.end };
      }),
    };
  });
  return { bytes, layers };
}
