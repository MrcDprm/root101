// Durum tutan güvenlik duvarı deneyinin metinleri. Adım anahtarları src/lib/durum.ts'teki aşamalardan gelir.
export const durumLabTexts = {
  tr: {
    and: 've',
    hint: 'Pakete, tabloya, paket satırlarına ya da kayda tıklayıp duvarın türünü ve saldırganın paketini değiştir.',
    names: {},
    foot: {
      hazir: 'Önce bir bağlantı kurulur, sonra saldırgan paket yollar.',
      calisma: 'Cevabı tanımak için bağlantıyı hatırlamak gerekir.',
    },
    controls: {
      levers: {
        tur: { label: 'Duvar', options: { durumsuz: 'durum tutmayan', durumlu: 'durum tutan' } },
        saldiri: { label: 'Saldırganın paketi', options: { ack: 'sahte ACK', syn: 'SYN' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırganın paketi',
      cells: { gecti: 'içeri girdi', dustu: 'düştü' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Paketler',
      hazir: 'İç ağdaki {c} bilgisayarı {k} portundan {s} adresli sitenin 443 portuna bağlanıyor. Duvar dışarı giden her pakete izin veriyor. Bağlantıdan sonra {a} adresindeki saldırgan içeri bir paket yolluyor.',
      'hazir-durumsuz': 'Durum tutmayan duvar her paketi tek başına değerlendirir. Sitenin cevapları geçebilsin diye 443 portundan gelen ve ACK bayrağı taşıyan her pakete izin verilmiş.',
      'hazir-durumlu': 'Durum tutan duvar dışarı açılan her bağlantıyı bir tabloya yazar; içeri gelen paket ancak tablodaki bir bağlantıya aitse geçer.',
      'hazir-ack': 'Saldırganın paketi kaynak portu 443 olan, ACK bayraklı bir paket; bir cevap gibi görünüyor.',
      'hazir-syn': 'Saldırgan 445 portuna yeni bir bağlantı açmak için SYN yolluyor.',
      'sonuc-durumsuz-ack': 'Sitenin cevapları geçti. Saldırganın paketi de 443 portundan geldiği ve ACK taşıdığı için aynı kurala uydu ve {k} portuna ulaştı. Duvar bu paketin hiçbir bağlantıya ait olmadığını bilemez.',
      'sonuc-durumsuz-syn': 'Sitenin cevapları geçti. Saldırganın SYN paketinde ACK bayrağı yok; hiçbir kurala uymadı ve düştü. Durum tutmayan duvar dışarıdan açılan yeni bağlantıları durdurabilir.',
      'sonuc-durumlu-ack': 'Duvar {k} portundan {s} adresine açılan bağlantıyı tabloya yazdı; sitenin cevapları bu kayda uydu. Saldırganın paketi {a} adresinden geldiği için hiçbir kayda uymadı ve düştü.',
      'sonuc-durumlu-syn': 'Sitenin cevapları tablodaki kayda uyup geçti. Saldırganın SYN paketi hiçbir kayda uymadı; dışarıdan bağlantı açmaya izin de olmadığı için düştü.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the packet, the table, the packet rows or the log to change the firewall type and the attacker packet.',
    names: {},
    foot: {
      hazir: 'A connection comes first; then the attacker sends a packet.',
      calisma: 'Recognising a reply takes remembering the connection.',
    },
    controls: {
      levers: {
        tur: { label: 'Firewall', options: { durumsuz: 'stateless', durumlu: 'stateful' } },
        saldiri: { label: 'Attacker packet', options: { ack: 'fake ACK', syn: 'SYN' } },
      },
      now: 'Result: {r}.',
      table: 'The attacker packet',
      cells: { gecti: 'got in', dustu: 'dropped' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Packets',
      hazir: 'The inside computer {c} connects from port {k} to port 443 of the site at {s}. The firewall allows every outgoing packet. After the connection, the attacker at {a} sends a packet in.',
      'hazir-durumsuz': 'A stateless firewall judges each packet on its own. So that the site replies can pass, every packet from port 443 carrying the ACK flag is allowed.',
      'hazir-durumlu': 'A stateful firewall writes each connection opened from inside into a table; an incoming packet passes only if it belongs to a connection in the table.',
      'hazir-ack': 'The attacker packet has source port 443 and the ACK flag; it looks like a reply.',
      'hazir-syn': 'The attacker sends a SYN to open a new connection to port 445.',
      'sonuc-durumsuz-ack': 'The site replies passed. The attacker packet came from port 443 and carried ACK too, so it matched the same rule and reached port {k}. The firewall cannot know that this packet belongs to no connection.',
      'sonuc-durumsuz-syn': 'The site replies passed. The attacker SYN has no ACK flag; it matched no rule and was dropped. A stateless firewall can stop new connections opened from outside.',
      'sonuc-durumlu-ack': 'The firewall wrote the connection from port {k} to {s} into its table; the site replies matched this entry. The attacker packet came from {a}, so it matched no entry and was dropped.',
      'sonuc-durumlu-syn': 'The site replies matched the entry in the table and passed. The attacker SYN matched no entry, and as opening connections from outside is not allowed, it was dropped.',
    },
  },
} as const;
