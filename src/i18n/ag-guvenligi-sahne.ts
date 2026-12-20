// Ağ güvenliği ünitesinin ortak sahne yazıları. Sahne bellek yönetimi ünitesinin dört kutulu sahnesidir: solda üstte
// işlem, sağda üstte tablo, ortada paketler ya da kayıtlar, altta adım kaydı. Her konunun yazıları kendi adıyla bir
// bölümdedir. Konuların adım metinleri src/i18n/<konu>-deney.ts dosyalarındadır.
export const agGuvenligiSceneTexts = {
  tr: {
    lang: 'tr',
    start: 'Başlangıç: henüz paket yok.',
    duvar: {
      baslik: 'Paket süzme',
      bekliyor: 'paket bekleniyor',
      hedef: 'hedef',
      kural: 'kural',
      kaynak: 'kaynak',
      eylem: 'eylem',
      eylemAdi: { izin: 'izin', red: 'red' },
      sonuc: { gecti: 'izin: geçti', dustu: 'red: düştü', acik: 'izin: geçti, düşmeliydi', engel: 'red: düştü, geçmeliydi' },
      tablo: 'Kural listesi',
      not: { red: 'hiçbir kural tutmazsa: red', izin: 'hiçbir kural tutmazsa: izin' },
      bellek: 'Gelen, geçen ve düşen paketler',
      gelen: 'gelen',
      gecen: 'geçen',
      dusen: 'düşen',
      paket: { dis: 'dış :{p}', yonetici: 'yönetici :{p}' },
      sayac: 'Yanlış karar: {n}',
      ev: {
        kural: { izin: '{s} → :{p}; {k}. kural tuttu, izin verildi.', red: '{s} → :{p}; {k}. kural tuttu, paket düştü.' },
        varsayilan: { izin: '{s} → :{p}; kural tutmadı, varsayılan izin.', red: '{s} → :{p}; kural tutmadı, varsayılan red.' },
      },
      bitti: {
        dogru: 'Bitti: dört kararın dördü de doğru.',
        engel: 'Bitti: yönetici dışarıda kaldı.',
        acik: 'Bitti: uzak masaüstü internete açık kaldı.',
        ikisi: 'Bitti: yönetici dışarıda, uzak masaüstü açık.',
      },
    },
  },
  en: {
    lang: 'en',
    start: 'Start: no packets yet.',
    duvar: {
      baslik: 'Packet filtering',
      bekliyor: 'waiting for a packet',
      hedef: 'target',
      kural: 'rule',
      kaynak: 'source',
      eylem: 'action',
      eylemAdi: { izin: 'allow', red: 'deny' },
      sonuc: { gecti: 'allowed', dustu: 'dropped', acik: 'allowed, should drop', engel: 'dropped, should pass' },
      tablo: 'Rule list',
      not: { red: 'if no rule matches: deny', izin: 'if no rule matches: allow' },
      bellek: 'Incoming, passed and dropped packets',
      gelen: 'incoming',
      gecen: 'passed',
      dusen: 'dropped',
      paket: { dis: 'outside :{p}', yonetici: 'admin :{p}' },
      sayac: 'Wrong decisions: {n}',
      ev: {
        kural: { izin: '{s} → :{p}; rule {k} matched, allowed.', red: '{s} → :{p}; rule {k} matched, dropped.' },
        varsayilan: { izin: '{s} → :{p}; no rule matched, default allow.', red: '{s} → :{p}; no rule matched, default deny.' },
      },
      bitti: {
        dogru: 'Done: all four decisions are right.',
        engel: 'Done: the admin was locked out.',
        acik: 'Done: remote desktop was left open to the internet.',
        ikisi: 'Done: admin locked out, remote desktop open.',
      },
    },
  },
} as const;
