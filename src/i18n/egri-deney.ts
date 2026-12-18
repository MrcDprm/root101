// Eliptik eğri deneyinin metinleri. Adım anahtarları src/lib/egri.ts'teki aşamalardan gelir.
export const egriLabTexts = {
  tr: {
    and: 've',
    hint: 'İşleme, tabloya, noktalara ya da kayda tıklayıp yöntemi ve gizli k sayısını değiştir.',
    names: {},
    foot: {
      hazir: 'Gizli anahtar k sayısı, açık anahtar kP noktasıdır.',
      calisma: 'Adım sayısı k ile değil, k\'nin bit sayısıyla büyür.',
    },
    controls: {
      levers: {
        yontem: { label: 'Yöntem', options: { tek: 'tek tek ekle', katla: 'ikiye katla ve ekle' } },
        k: { label: 'Gizli k', options: { '11': '11', '16': '16' } },
      },
      now: 'kP için: {r}.',
      table: 'kP kaç işlemde bulundu',
      cells: { islem: '{n} işlem' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Katlar',
      hazir: 'Eğri y² = x³ + 2x + 2 mod 17, başlangıç noktası P, yani x = 5 ve y = 1. Amaç {k}P noktasını bulmak; P\'nin katları {n}P\'de başa döner.',
      'hazir-tek': 'P her adımda bir kez daha eklenecek.',
      'hazir-katla': 'k ikili yazılacak: {b}. İlk bitten sonra her bitte nokta ikiye katlanacak, bit 1 ise P eklenecek.',
      sonuc: '{k}P bulundu, yani x = {x} ve y = {y}; {n} işlem yapıldı.',
      'sonuc-tek': 'Q noktasından k\'yı geri bulmanın hızlı bir yolu bilinmez; 256 bitlik bir eğride en iyi yöntem bile yaklaşık 2 üzeri 128 adım sürer.',
      'sonuc-katla': 'Tek tek eklemek {m} işlem sürerdi; ikiye katlayıp eklemede işlem sayısı k ile değil, k\'nin {b} bitiyle büyür.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the step, the table, the points or the log to change the method and the secret k.',
    names: {},
    foot: {
      hazir: 'The private key is the number k, the public key the point kP.',
      calisma: 'The step count grows with the bits of k, not with k.',
    },
    controls: {
      levers: {
        yontem: { label: 'Method', options: { tek: 'add one by one', katla: 'double and add' } },
        k: { label: 'Secret k', options: { '11': '11', '16': '16' } },
      },
      now: 'For kP: {r}.',
      table: 'Steps needed to find kP',
      cells: { islem: '{n} steps' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Multiples',
      hazir: 'The curve is y² = x³ + 2x + 2 mod 17, and the starting point is P, at x = 5 and y = 1. The goal is the point {k}P; the multiples of P wrap around at {n}P.',
      'hazir-tek': 'P will be added once more at every step.',
      'hazir-katla': 'k will be written in binary: {b}. After the first bit, the point is doubled at every bit, and P is added if the bit is 1.',
      sonuc: '{k}P was found at x = {x} and y = {y}; {n} steps were taken.',
      'sonuc-tek': 'No fast way back from the point Q to k is known; on a 256-bit curve even the best method takes about 2 to the 128 steps.',
      'sonuc-katla': 'Adding one by one would take {m} steps; with double and add the step count grows with the {b} bits of k, not with k itself.',
    },
  },
} as const;
