// TLB deneyinin metinleri. Adım anahtarları src/lib/tlb.ts'teki aşamalardan gelir.
export const tlbLabTexts = {
  tr: {
    and: 've',
    hint: 'Erişime, TLB\'ye, belleğe ya da kayda tıklayıp erişim desenini ve TLB boyunu değiştir.',
    names: {},
    foot: {
      hazir: 'TLB son kullanılan sayfaların çerçevesini tutar.',
      calisma: 'İsabet tek erişim, ıska iki erişim sürer.',
    },
    controls: {
      levers: {
        desen: { label: 'Erişim deseni', options: { yerel: 'yerel', daginik: 'dağınık' } },
        tlb: { label: 'TLB boyu', options: { '2': '2 kayıt', '4': '4 kayıt' } },
      },
      now: 'Sonuç: {r}.',
      table: 'İsabet ve süre',
      cells: { sonuc: '%{r}, {a} ns' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'TLB {t} kayıt tutuyor ve doluyken en uzun süredir kullanılmayanı çıkarıyor. Bellek erişimi {m} ns; isabet {h} ns, ıska {x} ns sürer.',
      'hazir-yerel': 'Süreç {list} sayfalarına sırayla erişecek; hepsi {k} farklı sayfa.',
      'hazir-daginik': 'Süreç {list} sayfalarına sırayla erişecek; {k} farklı sayfa var.',
      sonuc: '{n} erişimin {h} tanesi isabet, oran %{r}; ortalama erişim {a} ns.',
      'sonuc-sigar': 'Desendeki {k} sayfa {t} kayda sığıyor; ilk ıskalardan sonra hep isabet olur.',
      'sonuc-sigmaz': 'Desendeki {k} sayfa {t} kayda sığmıyor; kayıtlar birbirini çıkarır ve ıskalar sürer.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the access, the TLB, the memory or the log to change the access pattern and the TLB size.',
    names: {},
    foot: {
      hazir: 'The TLB keeps the frames of recently used pages.',
      calisma: 'A hit takes one access, a miss takes two.',
    },
    controls: {
      levers: {
        desen: { label: 'Access pattern', options: { yerel: 'local', daginik: 'scattered' } },
        tlb: { label: 'TLB size', options: { '2': '2 entries', '4': '4 entries' } },
      },
      now: 'Result: {r}.',
      table: 'Hits and time',
      cells: { sonuc: '{r}%, {a} ns' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'The TLB holds {t} entries and when full it removes the one unused for the longest time. A memory access is {m} ns; a hit takes {h} ns and a miss {x} ns.',
      'hazir-yerel': 'The process will access the pages {list} in order; {k} different pages in all.',
      'hazir-daginik': 'The process will access the pages {list} in order; there are {k} different pages.',
      sonuc: '{h} of {n} accesses are hits, a rate of {r}%; the average access is {a} ns.',
      'sonuc-sigar': 'The {k} pages of the pattern fit in {t} entries; after the first misses every access hits.',
      'sonuc-sigmaz': 'The {k} pages of the pattern do not fit in {t} entries; entries push each other out and misses go on.',
    },
  },
} as const;
