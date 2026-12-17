// Sanal bellek deneyinin metinleri. Adım anahtarları src/lib/sanal.ts'teki aşamalardan gelir.
export const sanalLabTexts = {
  tr: {
    and: 've',
    hint: 'Erişime, süre tablosuna, belleğe ya da kayda tıklayıp erişim dizisini ve disk türünü değiştir.',
    names: {},
    foot: {
      hazir: 'Sayfalar diskte; ilk kullanıldıklarında belleğe gelir.',
      calisma: 'Geçerli biti sıfır olan sayfa sayfa hatası verir.',
    },
    controls: {
      levers: {
        dizi: { label: 'Erişim dizisi', options: { yerel: 'yerel', genis: 'geniş' } },
        disk: { label: 'Disk', options: { hdd: 'HDD, 8 ms', ssd: 'SSD, 0,1 ms' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Hata ve ortalama',
      cells: { sonuc: '{f} hata, {a} µs' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Sürecin {n} sayfası diskte, bellekte {f} boş çerçeve var. Bellek erişimi {m} ns.',
      'hazir-hdd': 'Disk sabit disk; bir sayfa hatası {d} ms sürer.',
      'hazir-ssd': 'Disk SSD; bir sayfa hatası {d} ms sürer.',
      'hazir-dizi': 'Süreç {list} sayfalarına erişecek; {k} farklı sayfa.',
      sonuc: '{n} erişimde {f} sayfa hatası oldu; ortalama erişim {a} µs.',
      'sonuc-neden': 'Her farklı sayfa ilk kullanıldığında bir kez hata verir; burada {k} farklı sayfa var.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the access, the time table, the memory or the log to change the access sequence and the disk type.',
    names: {},
    foot: {
      hazir: 'Pages are on disk; they come into memory when first used.',
      calisma: 'A page with valid bit zero causes a page fault.',
    },
    controls: {
      levers: {
        dizi: { label: 'Access sequence', options: { yerel: 'local', genis: 'wide' } },
        disk: { label: 'Disk', options: { hdd: 'HDD, 8 ms', ssd: 'SSD, 0.1 ms' } },
      },
      now: 'Result: {r}.',
      table: 'Faults and average',
      cells: { sonuc: '{f} faults, {a} µs' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'The {n} pages of the process are on disk and memory has {f} free frames. A memory access takes {m} ns.',
      'hazir-hdd': 'The disk is a hard disk; a page fault takes {d} ms.',
      'hazir-ssd': 'The disk is an SSD; a page fault takes {d} ms.',
      'hazir-dizi': 'The process will access the pages {list}; {k} different pages.',
      sonuc: 'In {n} accesses there were {f} page faults; the average access is {a} µs.',
      'sonuc-neden': 'Each different page faults once, when it is first used; here there are {k} different pages.',
    },
  },
} as const;
