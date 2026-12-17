// Mantıksal ve fiziksel adres deneyinin metinleri. Adım anahtarları src/lib/adres.ts'teki aşamalardan gelir.
export const adresLabTexts = {
  tr: {
    and: 've',
    hint: 'Adrese, MMU yazmaçlarına, belleğe ya da kayda tıklayıp çalışan süreci ve sınır denetimini değiştir.',
    names: {},
    foot: {
      hazir: 'Süreç belleğinin başını 0 sayar; gerçek yeri tabandadır.',
      calisma: 'Fiziksel adres taban artı mantıksal adrestir.',
    },
    controls: {
      levers: {
        surec: { label: 'Çalışan süreç', options: { P1: 'P1', P2: 'P2' } },
        sinir: { label: 'Sınır denetimi', options: { var: 'açık', yok: 'kapalı' } },
      },
      now: 'Son erişim: {r}.',
      table: 'Son erişim',
      cells: { tuzak: '{a} tuzağa düştü', ihlal: '{a}, {o} belleğinde' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: '{s} çalışıyor; taban yazmacında {b}, sınır yazmacında {l} var.',
      'hazir-var': 'Süreç {list} adreslerine erişecek; MMU her adresi önce sınırla karşılaştırır.',
      'hazir-yok': 'Süreç {list} adreslerine erişecek; sınır denetimi kapalı, MMU yalnız tabanı ekler.',
      sonuc: 'Çevrilen adresler {list}.',
      'sonuc-tuzak': '{a}, sınır olan {l} değerinden büyük; donanım tuzak kurar ve işletim sistemi {s} sürecini durdurur.',
      'sonuc-ihlal': '{a} denetlenmeden {p} adresine çevrildi; bu adres {o} sürecinin belleğinde.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the address, the MMU registers, the memory or the log to change the running process and the limit check.',
    names: {},
    foot: {
      hazir: 'A process counts its memory from 0; the base says where it is.',
      calisma: 'The physical address is the base plus the logical address.',
    },
    controls: {
      levers: {
        surec: { label: 'Running process', options: { P1: 'P1', P2: 'P2' } },
        sinir: { label: 'Limit check', options: { var: 'on', yok: 'off' } },
      },
      now: 'Last access: {r}.',
      table: 'Last access',
      cells: { tuzak: '{a} trapped', ihlal: '{a} in {o} memory' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: '{s} is running; the base register holds {b} and the limit register {l}.',
      'hazir-var': 'The process will access {list}; the MMU first compares each address with the limit.',
      'hazir-yok': 'The process will access {list}; the limit check is off and the MMU only adds the base.',
      sonuc: 'Translated addresses: {list}.',
      'sonuc-tuzak': '{a} is larger than the limit {l}; the hardware raises a trap and the operating system stops {s}.',
      'sonuc-ihlal': '{a} went to {p} without a check; that address is in the memory of {o}.',
    },
  },
} as const;
