// Bitişik bellek deneyinin metinleri. Adım anahtarları src/lib/bitisik.ts'teki aşamalardan gelir.
export const bitisikLabTexts = {
  tr: {
    and: 've',
    hint: 'İsteğe, boşluk listesine, belleğe ya da kayda tıklayıp yerleşim yöntemini ve sıkıştırmayı değiştir.',
    names: {},
    foot: {
      hazir: 'Her süreç bellekte tek parça bir yer ister.',
      calisma: 'Yöntem, isteğe yeten boşluklardan birini seçer.',
    },
    controls: {
      levers: {
        yontem: { label: 'Yerleşim yöntemi', options: { ilk: 'ilk yeten', 'en-iyi': 'en iyi yeten', 'en-kotu': 'en kötü yeten' } },
        sikistirma: { label: 'Sıkıştırma', options: { yok: 'yok', var: 'var' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Sonuç',
      cells: { sigmadi: '{n} sığmadı', hepsi: '{m} KB taşındı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Bellekte {list} boşluk var. Sırayla {r} istenecek.',
      'hazir-ilk': 'İlk yeten, listede isteğe yeten ilk boşluğu seçer.',
      'hazir-en-iyi': 'En iyi yeten, yeten boşlukların en küçüğünü seçer.',
      'hazir-en-kotu': 'En kötü yeten, yeten boşlukların en büyüğünü seçer.',
      'hazir-yok': 'Sıkıştırma yok; sığmayan istek reddedilir.',
      'hazir-var': 'Sıkıştırma var; bir istek sığmazsa bloklar belleğin başına kaydırılır.',
      sonuc: 'Yerleşenler {list}.',
      'sonuc-sigmadi': '{n} sığmadı; o an toplam {f} KB boştu ama hiçbir boşluk tek başına yetmiyordu. Buna dış parçalanma denir.',
      'sonuc-tasindi': 'Sıkıştırma için {m} KB taşındı.',
      'sonuc-bos': 'Sonda {f} KB boş, en büyük boşluk {l} KB.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the request, the hole list, the memory or the log to change the placement method and compaction.',
    names: {},
    foot: {
      hazir: 'Every process needs one piece of memory.',
      calisma: 'The method picks one of the holes that fit.',
    },
    controls: {
      levers: {
        yontem: { label: 'Placement method', options: { ilk: 'first fit', 'en-iyi': 'best fit', 'en-kotu': 'worst fit' } },
        sikistirma: { label: 'Compaction', options: { yok: 'off', var: 'on' } },
      },
      now: 'Result: {r}.',
      table: 'Result',
      cells: { sigmadi: '{n} did not fit', hepsi: '{m} KB moved' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'Memory has holes of {list}. In order, {r} will be requested.',
      'hazir-ilk': 'First fit picks the first hole in the list that is big enough.',
      'hazir-en-iyi': 'Best fit picks the smallest of the holes that are big enough.',
      'hazir-en-kotu': 'Worst fit picks the largest of the holes that are big enough.',
      'hazir-yok': 'No compaction; a request that does not fit is refused.',
      'hazir-var': 'Compaction is on; if a request does not fit, the blocks slide to the start of memory.',
      sonuc: 'Placed: {list}.',
      'sonuc-sigmadi': '{n} did not fit; {f} KB was free at that moment but no single hole was big enough. This is external fragmentation.',
      'sonuc-tasindi': 'Compaction moved {m} KB.',
      'sonuc-bos': 'At the end {f} KB is free and the largest hole is {l} KB.',
    },
  },
} as const;
