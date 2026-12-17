// Sayfa değiştirme deneyinin metinleri. Adım anahtarları src/lib/degistirme.ts'teki aşamalardan gelir.
export const degistirmeLabTexts = {
  tr: {
    and: 've',
    hint: 'Başvuruya, karar tablosuna, çerçevelere ya da kayda tıklayıp algoritmayı ve çerçeve sayısını değiştir.',
    names: {},
    foot: {
      hazir: 'Bellek dolunca her sayfa hatası bir sayfayı çıkarır.',
      calisma: 'Algoritma hangi sayfanın çıkacağını seçer.',
    },
    controls: {
      levers: {
        algoritma: { label: 'Algoritma', options: { fifo: 'FIFO', lru: 'LRU', opt: 'OPT' } },
        cerceve: { label: 'Çerçeve sayısı', options: { '3': '3 çerçeve', '4': '4 çerçeve' } },
      },
      now: 'Sayfa hatası: {r}.',
      table: 'Sayfa hatası',
      cells: { sonuc: '{f} hata' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Süreç sırasıyla {list} sayfalarına başvuracak. Bellekte {c} çerçeve var ve başta hepsi boş.',
      'hazir-fifo': 'FIFO, bellekte en önce gelen sayfayı çıkarır.',
      'hazir-lru': 'LRU, en uzun süredir kullanılmayan sayfayı çıkarır.',
      'hazir-opt': 'OPT, bir daha en geç kullanılacak sayfayı çıkarır; geleceği bilmeyi gerektirdiği için yalnız ölçü olarak kullanılır.',
      sonuc: '{n} başvuruda {c} çerçeveyle {f} sayfa hatası oldu.',
      'sonuc-belady': 'Aynı algoritma 3 çerçeveyle {a}, 4 çerçeveyle {b} hata verir; çerçeve arttığı halde hata arttı. Buna Belady anomalisi denir.',
      'sonuc-normal': 'Aynı algoritma 3 çerçeveyle {a}, 4 çerçeveyle {b} hata verir; çerçeve arttıkça hata artmaz.',
      'sonuc-opt': 'OPT aynı çerçeveyle {o} hata verir; hiçbir algoritma bundan azına inemez.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the reference, the decision table, the frames or the log to change the algorithm and the number of frames.',
    names: {},
    foot: {
      hazir: 'When memory is full every page fault removes a page.',
      calisma: 'The algorithm picks which page goes out.',
    },
    controls: {
      levers: {
        algoritma: { label: 'Algorithm', options: { fifo: 'FIFO', lru: 'LRU', opt: 'OPT' } },
        cerceve: { label: 'Frames', options: { '3': '3 frames', '4': '4 frames' } },
      },
      now: 'Page faults: {r}.',
      table: 'Page faults',
      cells: { sonuc: '{f} faults' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'The process will refer to the pages {list} in order. Memory has {c} frames, all empty at the start.',
      'hazir-fifo': 'FIFO removes the page that came into memory first.',
      'hazir-lru': 'LRU removes the page unused for the longest time.',
      'hazir-opt': 'OPT removes the page that will be used again last; it needs to know the future, so it is only used as a yardstick.',
      sonuc: 'In {n} references with {c} frames there were {f} page faults.',
      'sonuc-belady': 'The same algorithm gives {a} faults with 3 frames and {b} with 4; more frames, yet more faults. This is called the Belady anomaly.',
      'sonuc-normal': 'The same algorithm gives {a} faults with 3 frames and {b} with 4; more frames never mean more faults.',
      'sonuc-opt': 'OPT gives {o} faults with the same frames; no algorithm can do better.',
    },
  },
} as const;
