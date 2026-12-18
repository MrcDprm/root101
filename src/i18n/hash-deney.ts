// Hash fonksiyonları deneyinin metinleri. Adım anahtarları src/lib/hash.ts'teki aşamalardan gelir.
export const hashLabTexts = {
  tr: {
    and: 've',
    hint: 'Hesaba, tabloya, baytlara ya da kayda tıklayıp fonksiyonu ve değişikliği değiştir.',
    names: {},
    foot: {
      hazir: 'Aynı girdi her zaman aynı özeti verir.',
      calisma: 'İyi özette küçük değişiklik bitlerin yarıya yakınını çevirir.',
    },
    controls: {
      levers: {
        fonksiyon: { label: 'Fonksiyon', options: { saglama: 'sağlama toplamı', sha256: 'SHA-256' } },
        degisiklik: { label: 'Değişiklik', options: { bit: 'bir bit', yer: 'rakam yeri' } },
      },
      now: 'Özette değişen: {r}.',
      table: 'Özette değişen bit',
      cells: { fark: '{n} bit', carpisma: 'çarpışma' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Özetler',
      'hazir-bit': '{m} ve {m2} karşılaştırılacak; 1 ile 9\'un kodları yalnız bir bitte farklı.',
      'hazir-yer': '{m} ve {m2} karşılaştırılacak; rakamlar aynı, yerleri farklı.',
      'hazir-saglama': 'Özet, mesaj baytlarının toplamı olacak.',
      'hazir-sha256': 'Özet SHA-256 olacak; çıktının ilk 4 baytına bakılacak.',
      'sonuc-saglama-fark': '{m} için {h1}, {m2} için {h2} çıktı; 32 bitten yalnız {n} tanesi değişti. Toplam tam 8 arttı; saldırgan özetin nasıl değişeceğini önceden bilir.',
      'sonuc-saglama-carpisma': '{m} ve {m2} aynı özeti, {h1} değerini verdi. Toplam baytların sırasına bakmaz; farklı tutarlar aynı özetle geçer.',
      'sonuc-sha256-fark': '{m} için {h1}, {m2} için {h2} çıktı; ilk 32 bitten {n} tanesi değişti ve değişen bitler önceden kestirilemez.',
      'sonuc-tam': 'Tam 256 bitlik özetlerde {f} bit farklı, yarıya yakın.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the computation, the table, the bytes or the log to change the function and the change.',
    names: {},
    foot: {
      hazir: 'The same input always gives the same digest.',
      calisma: 'In a good digest a small change flips about half of the bits.',
    },
    controls: {
      levers: {
        fonksiyon: { label: 'Function', options: { saglama: 'checksum', sha256: 'SHA-256' } },
        degisiklik: { label: 'Change', options: { bit: 'one bit', yer: 'digit order' } },
      },
      now: 'Change in the digest: {r}.',
      table: 'Digest bits changed',
      cells: { fark: '{n} bits', carpisma: 'collision' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Digests',
      'hazir-bit': '{m} and {m2} will be compared; the codes of 1 and 9 differ in a single bit.',
      'hazir-yer': '{m} and {m2} will be compared; the same digits in a different order.',
      'hazir-saglama': 'The digest will be the sum of the message bytes.',
      'hazir-sha256': 'The digest will be SHA-256; the first 4 bytes of the output are compared.',
      'sonuc-saglama-fark': '{m} gave {h1} and {m2} gave {h2}; only {n} of the 32 bits changed. The sum grew by exactly 8, so an attacker knows in advance how the digest will change.',
      'sonuc-saglama-carpisma': '{m} and {m2} gave the same digest, {h1}. A sum ignores the order of the bytes, so different amounts pass with the same digest.',
      'sonuc-sha256-fark': '{m} gave {h1} and {m2} gave {h2}; {n} of the first 32 bits changed, and which ones cannot be predicted.',
      'sonuc-tam': 'In the full 256-bit digests {f} bits differ, close to half.',
    },
  },
} as const;
