// Klasik şifreler deneyinin metinleri. Adım anahtarları src/lib/klasik.ts'teki aşamalardan gelir.
export const klasikLabTexts = {
  tr: {
    and: 've',
    hint: 'İşleme, anahtar tablosuna, metne ya da kayda tıklayıp anahtarı ve metni değiştir.',
    names: {},
    foot: {
      hazir: 'Her harf altındaki anahtar harfi kadar kaydırılır.',
      calisma: 'Aynı düz harf aynı şifreli harfe giderse sıklık sızar.',
    },
    controls: {
      levers: {
        anahtar: { label: 'Anahtar', options: { D: 'D', KOD: 'KOD', LIMON: 'LIMON' } },
        metin: { label: 'Metin', options: { SALDIRIONDA: 'SALDIRIONDA', ANANAS: 'ANANAS' } },
      },
      now: 'Şifreli metin: {r}.',
      table: 'Şifreli metin',
      cells: { sifreli: '{c}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Şifreleme',
      hazir: '{m} metni {k} anahtarıyla harf harf şifrelenecek. A sıfır, B bir kaydırma, Z yirmi beş kaydırmadır.',
      'hazir-sezar': 'Anahtar tek harf, {k}; her harf {s} kaydırılır. Bu Sezar şifresidir.',
      'hazir-vigenere': 'Anahtar {n} harf, {k}; metnin altına tekrar tekrar yazılır. Bu Vigenère şifresidir.',
      sonuc: '{m} şifrelenince {c} oldu.',
      'sonuc-tekrar': 'Tekrar eden düz harflerden {t} tanesi yine aynı şifreli harfe gitti; saldırgan harf sıklıklarından metni tahmin edebilir.',
      'sonuc-yok': 'Tekrar eden düz harfler farklı şifreli harflere gitti; bu metinde tekrar görünmedi.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the operation, the key table, the text or the log to change the key and the text.',
    names: {},
    foot: {
      hazir: 'Each letter is shifted by the key letter under it.',
      calisma: 'Same plain letter, same cipher letter: frequency leaks.',
    },
    controls: {
      levers: {
        anahtar: { label: 'Key', options: { D: 'D', KOD: 'KOD', LIMON: 'LIMON' } },
        metin: { label: 'Text', options: { SALDIRIONDA: 'SALDIRIONDA', ANANAS: 'ANANAS' } },
      },
      now: 'Ciphertext: {r}.',
      table: 'Ciphertext',
      cells: { sifreli: '{c}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Encryption',
      hazir: 'The text {m} will be encrypted letter by letter with the key {k}. A is a shift of zero, B of one and Z of twenty five.',
      'hazir-sezar': 'The key is a single letter, {k}; every letter is shifted by {s}. This is the Caesar cipher.',
      'hazir-vigenere': 'The key has {n} letters, {k}; it is written under the text again and again. This is the Vigenère cipher.',
      sonuc: 'Encrypted, {m} became {c}.',
      'sonuc-tekrar': 'Repeated plain letters that went to the same cipher letter again: {t}. An attacker can guess the text from letter frequencies.',
      'sonuc-yok': 'Repeated plain letters went to different cipher letters; no repeat shows in this text.',
    },
  },
} as const;
