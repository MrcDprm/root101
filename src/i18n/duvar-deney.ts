// Güvenlik duvarı deneyinin metinleri. Adım anahtarları src/lib/duvar.ts'teki aşamalardan gelir.
export const duvarLabTexts = {
  tr: {
    and: 've',
    hint: 'Pakete, kural listesine, paket satırlarına ya da kayda tıklayıp kural sırasını ve varsayılan eylemi değiştir.',
    names: {},
    foot: {
      hazir: 'Duvar her paketi kural listesinde yukarıdan aşağı arar.',
      calisma: 'İlk tutan kural uygulanır; sonrakilere hiç bakılmaz.',
    },
    controls: {
      levers: {
        sira: { label: 'Kural sırası', options: { dogru: 'yönetici izni önce', ters: 'SSH yasağı önce' } },
        varsayilan: { label: 'Varsayılan eylem', options: { red: 'red', izin: 'izin' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Duvarın kararları',
      cells: { dogru: 'hepsi doğru', engel: 'yönetici dışarıda', acik: 'uzak masaüstü açık', ikisi: 'ikisi de yanlış' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Paketler',
      hazir: 'Güvenlik duvarı {w} adresli web sunucusunun önünde. Gelen her paketi kural listesinde yukarıdan aşağı arar ve ilk tutan kuralı uygular. 443 portu herkese açık, 22 portundaki SSH yalnız {a} adresindeki yöneticiye açık olmalı.',
      'hazir-dogru': 'Yöneticiye SSH izni, herkese SSH yasağından önce yazılmış.',
      'hazir-ters': 'Herkese SSH yasağı, yöneticiye SSH izninden önce yazılmış.',
      'hazir-red': 'Hiçbir kural tutmazsa paket düşer.',
      'hazir-izin': 'Hiçbir kural tutmazsa paket geçer.',
      'sonuc-dogru': 'Dört kararın dördü de doğru: web isteği ve yöneticinin SSH bağlantısı geçti, {d} adresinden gelen SSH ve uzak masaüstü paketleri düştü.',
      'sonuc-engel': 'Yöneticinin paketi 2. kurala, herkese SSH yasağına takılıp düştü. Yönetici sunucuya bağlanamadı.',
      'sonuc-acik': '{d} adresinden 3389 portuna gelen uzak masaüstü paketi hiçbir kurala uymadı ve varsayılan izinle geçti. Kimsenin açmak istemediği bir hizmet internete açık kaldı.',
      'sonuc-ikisi': 'Yönetici SSH yasağına takıldı; uzak masaüstü paketi ise hiçbir kurala uymayıp varsayılan izinle geçti. İki hata birden oldu.',
      'sonuc-golge': 'Yöneticiye izin veren 3. kurala hiçbir paket ulaşmaz; üstündeki geniş kural onu gölgeler.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the packet, the rule list, the packet rows or the log to change the rule order and the default action.',
    names: {},
    foot: {
      hazir: 'The firewall looks up each packet in the rule list, top down.',
      calisma: 'The first matching rule applies; later ones are never read.',
    },
    controls: {
      levers: {
        sira: { label: 'Rule order', options: { dogru: 'admin allow first', ters: 'SSH ban first' } },
        varsayilan: { label: 'Default action', options: { red: 'deny', izin: 'allow' } },
      },
      now: 'Result: {r}.',
      table: 'Firewall decisions',
      cells: { dogru: 'all right', engel: 'admin locked out', acik: 'remote desktop open', ikisi: 'both wrong' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Packets',
      hazir: 'The firewall sits in front of the web server at {w}. It looks up each incoming packet in the rule list from the top down and applies the first rule that matches. Port 443 is open to everyone; SSH on port 22 should be open only to the admin at {a}.',
      'hazir-dogru': 'The SSH allow for the admin comes before the SSH ban for everyone.',
      'hazir-ters': 'The SSH ban for everyone comes before the SSH allow for the admin.',
      'hazir-red': 'If no rule matches, the packet is dropped.',
      'hazir-izin': 'If no rule matches, the packet passes.',
      'sonuc-dogru': 'All four decisions are right: the web request and the admin SSH connection passed, and the SSH and remote desktop packets from {d} were dropped.',
      'sonuc-engel': 'The admin packet hit rule 2, the SSH ban for everyone, and was dropped. The admin could not connect to the server.',
      'sonuc-acik': 'The remote desktop packet from {d} to port 3389 matched no rule and passed by the default allow. A service nobody meant to open was left open to the internet.',
      'sonuc-ikisi': 'The admin hit the SSH ban, and the remote desktop packet matched no rule and passed by the default allow. Both mistakes happened at once.',
      'sonuc-golge': 'No packet ever reaches rule 3, which allows the admin; the broader rule above it shadows it.',
    },
  },
} as const;
