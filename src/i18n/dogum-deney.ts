// Doğum günü saldırısı deneyinin metinleri. Adım anahtarları src/lib/dogum.ts'teki aşamalardan gelir.
export const dogumLabTexts = {
  tr: {
    and: 've',
    hint: 'Denemeye, son denemelere, özetlere ya da kayda tıklayıp çıktı uzunluğunu ve aramayı değiştir.',
    names: {},
    foot: {
      hazir: 'Özetin yalnız ilk bitleri kullanılırsa eşleşme ne kadar sürer?',
      calisma: 'Çarpışma 2 üzeri b/2, sabit hedef 2 üzeri b mertebesinde ister.',
    },
    controls: {
      levers: {
        cikti: { label: 'Çıktı', options: { '8': '8 bit', '12': '12 bit' } },
        arama: { label: 'Arama', options: { carpisma: 'çarpışma', ikinci: 'sabit hedef' } },
      },
      now: 'Deneme sayısı: {r}.',
      table: 'Deneme sayısı',
      cells: { deneme: '{n}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Arama',
      hazir: 'Özetin yalnız ilk {b} biti kullanılıyor; {d} farklı değer var.',
      'hazir-carpisma': 'Saldırgan 190 TL ve 990 TL mesajlarının sürümlerini sırayla özetleyecek ve iki gruptan aynı özeti veren bir çift arayacak.',
      'hazir-ikinci': 'Saldırgan, imzalanmış 190 TL mesajının özetine eşit bir 990 TL sürümü arayacak.',
      'sonuc-carpisma': '{n}. denemede {m} ile {m2} aynı özeti verdi: {h}. Ali 190 TL sürümünü imzalarsa imza 990 TL sürümüne de geçer.',
      'sonuc-ikinci': '{n}. denemede {m} hedefin özetini verdi: {h}. Hedef sabit olduğu için her deneme tek bir değere karşılaştırıldı.',
      'sonuc-oran-carpisma': 'Çarpışma 2 üzeri {k} mertebesinde deneme ister. Burada her özet yalnız karşı grupla karşılaştırıldığı için ortalama, π çarpı {d} sayısının karekökü kadardır, yaklaşık {e}.',
      'sonuc-oran-ikinci': 'Beklenen deneme sayısı 2 üzeri {k}, yani yaklaşık {e}.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the attempt, the latest attempts, the hashes or the log to change the output length and the search.',
    names: {},
    foot: {
      hazir: 'With only the first bits of a hash, how soon is there a match?',
      calisma: 'A collision takes about 2 to the b/2 tries, a target 2 to the b.',
    },
    controls: {
      levers: {
        cikti: { label: 'Output', options: { '8': '8 bits', '12': '12 bits' } },
        arama: { label: 'Search', options: { carpisma: 'collision', ikinci: 'fixed target' } },
      },
      now: 'Attempts: {r}.',
      table: 'Attempts',
      cells: { deneme: '{n}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Search',
      hazir: 'Only the first {b} bits of the hash are used; there are {d} possible values.',
      'hazir-carpisma': 'The attacker will hash versions of the 190 TL and 990 TL messages in turn and look for a pair from the two groups with the same hash.',
      'hazir-ikinci': 'The attacker will look for a version of 990 TL whose hash equals that of the signed 190 TL message.',
      'sonuc-carpisma': 'At attempt {n}, {m} and {m2} gave the same hash: {h}. If Ali signs the 190 TL version, the signature also fits the 990 TL version.',
      'sonuc-ikinci': 'At attempt {n}, {m} gave the hash of the target: {h}. Since the target is fixed, each attempt was compared with a single value.',
      'sonuc-oran-carpisma': 'A collision takes on the order of 2 to the {k} attempts. Here each hash is compared with the other group only, so the average is the square root of π times {d}, about {e}.',
      'sonuc-oran-ikinci': 'The expected number of attempts is 2 to the {k}, about {e}.',
    },
  },
} as const;
