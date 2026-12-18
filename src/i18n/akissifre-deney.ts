// Akış şifreleri deneyinin metinleri. Adım anahtarları src/lib/akissifre.ts'teki aşamalardan gelir.
export const akisLabTexts = {
  tr: {
    and: 've',
    hint: 'Yazmaca, kaydırma tablosuna, akışa ya da kayda tıklayıp geri beslemeyi ve başlangıç değerini değiştir.',
    names: {},
    foot: {
      hazir: 'En sağdaki bit akışa çıkar, iki bitin XOR\'u sola girer.',
      calisma: 'Yazmaç başa dönünce anahtar akışı tekrar eder.',
    },
    controls: {
      levers: {
        besleme: { label: 'Geri besleme', options: { '34': 'b3 ⊕ b4', '24': 'b2 ⊕ b4' } },
        tohum: { label: 'Başlangıç', options: { '1000': '1000', '0110': '0110' } },
      },
      now: 'Periyot: {r}.',
      table: 'Akışın periyodu',
      cells: { periyot: '{t}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Akış üretimi',
      hazir: '4 bitlik yazmaç {s} değeriyle başlıyor, geri besleme {f}. Üretilen akış {m} mesajının 16 bitiyle XOR\'lanacak.',
      'hazir-adim': 'Yazmaç {n} kez kaydırılacak; her kaydırmada bir bit akışa çıkar.',
      sonuc: 'Anahtar akışı {a}; yazmaç {t} adımda başa döndü.',
      'sonuc-tam': 'Periyot {t}: yazmaç sıfırdan farklı 15 durumun hepsini dolaştı, 4 bitle bulunabilecek en uzun periyot bu.',
      'sonuc-kisa': 'Periyot yalnız {t}; {n} bitlik akışta aynı parça tekrar ediyor. Tekrar eden akış, aynı anahtarın tekrar kullanılması gibidir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the register, the shift table, the stream or the log to change the feedback and the start value.',
    names: {},
    foot: {
      hazir: 'The rightmost bit goes out, the XOR of two bits comes in.',
      calisma: 'When the register returns to its start, the keystream repeats.',
    },
    controls: {
      levers: {
        besleme: { label: 'Feedback', options: { '34': 'b3 ⊕ b4', '24': 'b2 ⊕ b4' } },
        tohum: { label: 'Start', options: { '1000': '1000', '0110': '0110' } },
      },
      now: 'Period: {r}.',
      table: 'Period of the stream',
      cells: { periyot: '{t}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Stream output',
      hazir: 'The 4-bit register starts at {s}, the feedback is {f}. The stream will be XORed with the 16 bits of the message {m}.',
      'hazir-adim': 'The register will shift {n} times; each shift sends one bit to the stream.',
      sonuc: 'The keystream is {a}; the register returned to its start after {t} steps.',
      'sonuc-tam': 'Period {t}: the register went through all 15 nonzero states, the longest period 4 bits can give.',
      'sonuc-kisa': 'The period is only {t}; the same piece repeats within the {n}-bit stream. A repeating stream is like reusing the same key.',
    },
  },
} as const;
