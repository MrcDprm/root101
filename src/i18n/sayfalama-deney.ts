// Sayfalama deneyinin metinleri. Adım anahtarları src/lib/sayfalama.ts'teki aşamalardan gelir.
export const sayfalamaLabTexts = {
  tr: {
    and: 've',
    hint: 'Adrese, sayfa tablosuna, belleğe ya da kayda tıklayıp sayfa boyunu ve adreslerin gösterimini değiştir.',
    names: {},
    foot: {
      hazir: 'Sayfa ve çerçeve aynı boydadır.',
      calisma: 'Sayfa numarası çerçeveye çevrilir, ofset aynı kalır.',
    },
    controls: {
      levers: {
        boyut: { label: 'Sayfa boyu', options: { '1024': '1024 bayt', '2048': '2048 bayt' } },
        gosterim: { label: 'Adres gösterimi', options: { onluk: 'onluk', ikili: 'ikili' } },
      },
      now: '3200 için sonuç: {r}.',
      table: '3200 ve iç parça',
      cells: { tuzak: 'tuzak; iç parça {w}', ic: '{p}; iç parça {w}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Süreç {n} bayt; sayfa boyu {s} bayt, yani {k} sayfa. Sayfa tablosu {map}.',
      'hazir-onluk': 'Adresler onluk tabanda yazılıyor.',
      'hazir-ikili': 'Adresler 12 bit ikili yazılıyor; üstteki {pb} bit sayfa, alttaki {ob} bit ofset.',
      sonuc: 'Çevrilen adresler {list}.',
      'sonuc-tuzak': '{a} sayfa {p} içinde, ama tabloda yalnız {k} sayfa var; tuzak olur.',
      'sonuc-ic': '{a} sayfa {p} içinde ve {f} adresine çevrilir, ama süreç {n} baytta biter; bu adres sürecin verisi değildir ve tuzak da olmaz.',
      'sonuc-ikili': 'İkilide çeviri yalnız sayfa bitlerini değiştirir; alttaki {ob} bit fiziksel adrese aynen geçer.',
      'sonuc-parca': 'Son sayfada {w} bayt boş kalır; bu iç parçalanmadır.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the address, the page table, the memory or the log to change the page size and how addresses are shown.',
    names: {},
    foot: {
      hazir: 'Pages and frames have the same size.',
      calisma: 'The page number becomes a frame, the offset stays.',
    },
    controls: {
      levers: {
        boyut: { label: 'Page size', options: { '1024': '1024 bytes', '2048': '2048 bytes' } },
        gosterim: { label: 'Address view', options: { onluk: 'decimal', ikili: 'binary' } },
      },
      now: 'Result for 3200: {r}.',
      table: '3200 and waste',
      cells: { tuzak: 'trap; waste {w}', ic: '{p}; waste {w}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'The process is {n} bytes; the page size is {s} bytes, so {k} pages. The page table is {map}.',
      'hazir-onluk': 'Addresses are written in decimal.',
      'hazir-ikili': 'Addresses are written as 12 bit binary; the top {pb} bits are the page and the low {ob} bits the offset.',
      sonuc: 'Translated addresses: {list}.',
      'sonuc-tuzak': '{a} is in page {p}, but the table has only {k} pages; it traps.',
      'sonuc-ic': '{a} is in page {p} and becomes {f}, but the process ends at {n} bytes; this address is not data of the process and there is no trap either.',
      'sonuc-ikili': 'In binary the translation only changes the page bits; the low {ob} bits go into the physical address as they are.',
      'sonuc-parca': 'The last page has {w} bytes unused; this is internal fragmentation.',
    },
  },
} as const;
