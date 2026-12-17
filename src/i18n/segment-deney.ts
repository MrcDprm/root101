// Segmentasyon deneyinin metinleri. Adım anahtarları src/lib/segment.ts'teki aşamalardan gelir.
export const segmentLabTexts = {
  tr: {
    and: 've',
    hint: 'Adrese, kesim tablosuna, belleğe ya da kayda tıklayıp çalışan süreci ve izin denetimini değiştir.',
    names: { kod: 'kod', veri: 'veri', yigin: 'yığın' },
    foot: {
      hazir: 'Her kesimin kendi tabanı, sınırı ve izni var.',
      calisma: 'MMU sınırı ve izni denetler, sonra tabanı ekler.',
    },
    controls: {
      levers: {
        surec: { label: 'Çalışan süreç', options: { P1: 'P1', P2: 'P2' } },
        koruma: { label: 'İzin denetimi', options: { var: 'açık', yok: 'kapalı' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Sonuç',
      cells: { izin: 'izin tuzağı', ikisi: 'kod bozuk, tuzak', bozuk: 'kod bozuk' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: '{s} çalışıyor. Kod kesimi {kb} adresinde ve {kl} bayt, veri {vb} adresinde ve {vl} bayt, yığın {yb} adresinde ve {yl} bayt. Kod yalnız okunur ve çalıştırılır, veri ile yığın okunur ve yazılır.',
      'hazir-var': 'MMU her erişimde sınırı ve izni denetler.',
      'hazir-yok': 'İzin denetimi kapalı; MMU yalnız sınırı denetler.',
      sonuc: 'Çevrilen erişimler {list}.',
      'sonuc-paylasim': 'Kod kesimine {a} ofsetinde yazıldı ve {p} adresi değişti; bu kod iki sürecin ortak kodu.',
      'sonuc-izin': 'Kod kesimine {a} ofsetinde yazmak izinli değil; tuzak olur.',
      'sonuc-sinir': '{k} kesiminde {a}, sınır olan {l} değerini aşıyor; tuzak olur ve {s} durur.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the address, the segment table, the memory or the log to change the running process and the permission check.',
    names: { kod: 'code', veri: 'data', yigin: 'stack' },
    foot: {
      hazir: 'Each segment has its own base, limit and permission.',
      calisma: 'The MMU checks limit and permission, then adds the base.',
    },
    controls: {
      levers: {
        surec: { label: 'Running process', options: { P1: 'P1', P2: 'P2' } },
        koruma: { label: 'Permission check', options: { var: 'on', yok: 'off' } },
      },
      now: 'Result: {r}.',
      table: 'Result',
      cells: { izin: 'permission trap', ikisi: 'code broken, trap', bozuk: 'code broken' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: '{s} is running. The code segment is at {kb} with {kl} bytes, data at {vb} with {vl} bytes, the stack at {yb} with {yl} bytes. Code can only be read and run, data and stack can be read and written.',
      'hazir-var': 'The MMU checks the limit and the permission on every access.',
      'hazir-yok': 'The permission check is off; the MMU only checks the limit.',
      sonuc: 'Translated accesses: {list}.',
      'sonuc-paylasim': 'The code segment was written at offset {a} and the address {p} changed; this code is shared by both processes.',
      'sonuc-izin': 'Writing to the code segment at offset {a} is not allowed; it traps.',
      'sonuc-sinir': 'In the {k} segment {a} is over the limit {l}; it traps and {s} stops.',
    },
  },
} as const;
