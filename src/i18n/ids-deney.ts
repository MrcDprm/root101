// IDS ve IPS deneyinin metinleri. Adım anahtarları src/lib/ids.ts'teki aşamalardan gelir.
export const idsLabTexts = {
  tr: {
    and: 've',
    hint: 'İsteğe, imza listesine, satırlara ya da kayda tıklayıp sistemin kipini ve saldırının yazılışını değiştir.',
    names: {},
    foot: {
      hazir: 'Her istek imza listesindeki desenlerle karşılaştırılır.',
      calisma: 'İmza yalnız bildiği deseni yakalar.',
    },
    controls: {
      levers: {
        kip: { label: 'Sistem', options: { ids: 'IDS', ips: 'IPS' } },
        istek: { label: 'Saldırı', options: { bilinen: 'bilinen yazılış', degistirilmis: 'değiştirilmiş' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırının sonu',
      cells: { alarm: 'alarm, ama sızdı', engel: 'engellendi', kacti: 'alarmsız sızdı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'İstekler',
      hazir: 'Web sunucusunun önündeki sistem gelen her isteği imza listesindeki desenlerle karşılaştırıyor. Sunucuya üç istek geliyor; ikisi normal ürün sorgusu, üçüncüsü bir SQL enjeksiyonu.',
      'hazir-ids': 'IDS trafiğin bir kopyasına bakar; eşleşen istek için alarm yazar ama isteği durduramaz.',
      'hazir-ips': 'IPS trafiğin yolunda durur; eşleşen isteği düşürür ve alarm yazar.',
      'hazir-bilinen': 'Saldırgan id={q} yolluyor; ders kitaplarındaki haliyle.',
      'hazir-degistirilmis': 'Saldırgan id={q} yolluyor; anlamı bilinen saldırıyla aynı, yazılışı farklı.',
      'sonuc-alarm': 'İstek {s} numaralı imzaya uydu ve alarm yazıldı. Ama IDS araya girmediği için istek sunucuya ulaştı ve veritabanı {t} ürünün hepsini döndü. Alarmı birinin görüp müdahale etmesi gerekir.',
      'sonuc-engel': 'İstek {s} numaralı imzaya uydu; IPS onu düşürdü ve alarm yazdı. Sunucu isteği hiç görmedi.',
      'sonuc-kacti': 'id={q} hiçbir imzaya uymadı. İstek alarm bile yazılmadan sunucuya ulaştı ve veritabanı {t} ürünün hepsini döndü. İmza tabanlı tespit yalnız bildiği desenleri yakalar.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the request, the signature list, the rows or the log to change the mode of the system and how the attack is written.',
    names: {},
    foot: {
      hazir: 'Each request is compared with signature patterns.',
      calisma: 'A signature only catches the pattern it knows.',
    },
    controls: {
      levers: {
        kip: { label: 'System', options: { ids: 'IDS', ips: 'IPS' } },
        istek: { label: 'Attack', options: { bilinen: 'known form', degistirilmis: 'rewritten' } },
      },
      now: 'Result: {r}.',
      table: 'End of the attack',
      cells: { alarm: 'alert, but leaked', engel: 'blocked', kacti: 'leaked, no alert' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Requests',
      hazir: 'The system in front of the web server compares each incoming request with the patterns in its signature list. Three requests come to the server; two are normal product queries and the third is an SQL injection.',
      'hazir-ids': 'An IDS reads a copy of the traffic; it writes an alert for a matching request but cannot stop it.',
      'hazir-ips': 'An IPS sits in the traffic path; it drops a matching request and writes an alert.',
      'hazir-bilinen': 'The attacker sends id={q}, as written in textbooks.',
      'hazir-degistirilmis': 'The attacker sends id={q}; it means the same as the known attack but is written differently.',
      'sonuc-alarm': 'The request matched signature {s} and an alert was written. But the IDS is not in the way, so the request reached the server and the database returned all {t} products. Someone has to see the alert and act.',
      'sonuc-engel': 'The request matched signature {s}; the IPS dropped it and wrote an alert. The server never saw the request.',
      'sonuc-kacti': 'id={q} matched no signature. The request reached the server without even an alert, and the database returned all {t} products. Signature based detection only catches patterns it knows.',
    },
  },
} as const;
