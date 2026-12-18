// Modüler aritmetik deneyinin metinleri. Adım anahtarları src/lib/moduler.ts'teki aşamalardan gelir.
export const modulerLabTexts = {
  tr: {
    and: 've',
    hint: 'Kuvvete, tabloya, kalanlara ya da kayda tıklayıp modülü ve tabanı değiştir.',
    names: {},
    foot: {
      hazir: 'Her adımda önceki kalan tabanla çarpılıp modüle bölünür.',
      calisma: 'Kalan 1 olunca döngü kapanır ve kuvvetler tekrar eder.',
    },
    controls: {
      levers: {
        modul: { label: 'Modül', options: { '11': '11, asal', '15': '15, bileşik' } },
        taban: { label: 'Taban', options: { '2': '2', '3': '3' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Kuvvetlerin döngüsü',
      cells: { uretec: 'üreteç, {k} adım', alt: '{k} adımda 1', donmez: '1 olmaz' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Kuvvetler',
      hazir: '{g} tabanının 1. kuvvetinden {s}. kuvvetine kadar bütün kuvvetleri mod {n} hesaplanacak.',
      'hazir-ortaksiz': '{g} ile {n} arasında 1 dışında ortak bölen yok.',
      'hazir-ortak': '{g} ile {n} sayılarının ortak böleni {d}.',
      sonuc: 'Kalanlar sırayla: {r}.',
      'sonuc-uretec': 'Kuvvet {k}. adımda 1 oldu ve {s} kalanın hepsi göründü; {g}, mod {n} için bir üreteç.',
      'sonuc-alt': 'Kuvvet {k}. adımda 1 oldu, sonra aynı {d} kalan tekrar etti; {g} kalanların yalnız bir kısmını dolaşır.',
      'sonuc-ters': 'Kuvvet 1\'e döndüğü için {g} sayısının mod {n} tersi var: {t}.',
      'sonuc-donmez': '{g} ile {n} sayılarının ortak böleni {d}; kuvvet hiç 1 olmadı, bu yüzden {g} sayısının mod {n} tersi yok.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the power, the table, the residues or the log to change the modulus and the base.',
    names: {},
    foot: {
      hazir: 'Each step multiplies by the base and keeps the remainder.',
      calisma: 'At residue 1 the cycle closes and the powers repeat.',
    },
    controls: {
      levers: {
        modul: { label: 'Modulus', options: { '11': '11, prime', '15': '15, composite' } },
        taban: { label: 'Base', options: { '2': '2', '3': '3' } },
      },
      now: 'Result: {r}.',
      table: 'Cycle of the powers',
      cells: { uretec: 'generator, {k} steps', alt: '1 after {k} steps', donmez: 'never 1' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Powers',
      hazir: 'Every power of {g} from the 1st to the {s}th will be computed mod {n}.',
      'hazir-ortaksiz': '{g} and {n} share no divisor other than 1.',
      'hazir-ortak': '{g} and {n} share the divisor {d}.',
      sonuc: 'The residues in order: {r}.',
      'sonuc-uretec': 'At step {k} the power became 1 and all {s} residues appeared; {g} is a generator mod {n}.',
      'sonuc-alt': 'At step {k} the power became 1, then the same {d} residues repeated; {g} visits only some of the residues.',
      'sonuc-ters': 'Since it reaches 1, {g} has an inverse mod {n}: {t}.',
      'sonuc-donmez': '{g} and {n} share the divisor {d}; the power never became 1, so {g} has no inverse mod {n}.',
    },
  },
} as const;
