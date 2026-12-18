// Blok şifreler ve DES deneyinin metinleri. Adım anahtarları src/lib/feistel.ts'teki aşamalardan gelir.
export const feistelLabTexts = {
  tr: {
    and: 've',
    hint: 'Tura, tur tablosuna, bitlere ya da kayda tıklayıp yönü ve tur sayısını değiştir.',
    names: {},
    foot: {
      hazir: 'Blok iki yarıya bölünür; her turda yalnız bir yarı değişir.',
      calisma: 'Çözme aynı devredir, tur anahtarları ters sırayla verilir.',
    },
    controls: {
      levers: {
        yon: { label: 'Yön', options: { sifrele: 'şifrele', coz: 'çöz' } },
        tur: { label: 'Tur', options: { '1': '1', '2': '2', '4': '4' } },
      },
      now: 'Çıktı: {r}.',
      table: 'Çıkan blok',
      cells: { cikti: '{y}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Turlar',
      'hazir-sifrele': '8 bitlik {x} bloğu {n} turla şifrelenecek; tur anahtarları {k}.',
      'hazir-coz': 'Şifreli {x} bloğu {n} turla çözülecek; tur anahtarları ters sırayla, {k}.',
      'hazir-f': 'Her turda sağ yarı R, tur anahtarıyla XOR\'lanıp S kutusundan geçer; çıkan F sol yarıyla XOR\'lanır ve yarılar yer değiştirir.',
      'sonuc-sifrele': '{x} bloğu {n} turdan sonra {y} oldu.',
      'sonuc-coz': 'Şifreli {x} bloğu {n} turla çözülünce {y} geri geldi.',
      'sonuc-bir': 'Tek turda sağ yarı {r} olduğu gibi çıktıya geçti; saldırgan bloğun yarısını okur. Bu yüzden blok şifreler çok tur yapar.',
      'sonuc-ters': 'F tersinir olmasa da çözme çalıştı: her tur yalnız bir XOR ekler ve aynı XOR onu geri alır. Anahtarlar {k} sırasıyla verildi.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the round, the round table, the bits or the log to change the direction and the number of rounds.',
    names: {},
    foot: {
      hazir: 'The block is split into two halves; each round changes only one.',
      calisma: 'Decryption is the same circuit with the round keys reversed.',
    },
    controls: {
      levers: {
        yon: { label: 'Direction', options: { sifrele: 'encrypt', coz: 'decrypt' } },
        tur: { label: 'Rounds', options: { '1': '1', '2': '2', '4': '4' } },
      },
      now: 'Output: {r}.',
      table: 'Output block',
      cells: { cikti: '{y}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Rounds',
      'hazir-sifrele': 'The 8-bit block {x} will be encrypted; rounds: {n}, round keys: {k}.',
      'hazir-coz': 'The cipher block {x} will be decrypted; rounds: {n}, round keys in reverse order: {k}.',
      'hazir-f': 'In each round the right half R is XORed with the round key and goes through the S-box; the output F is XORed into the left half and the halves swap.',
      'sonuc-sifrele': 'The block {x} became {y}; rounds: {n}.',
      'sonuc-coz': 'Decrypting the cipher block {x} gave back {y}; rounds: {n}.',
      'sonuc-bir': 'With one round the right half {r} passed to the output unchanged; an attacker reads half the block. This is why block ciphers use many rounds.',
      'sonuc-ters': 'Decryption worked although F is not invertible: each round only adds an XOR, and the same XOR undoes it. The keys were given in the order {k}.',
    },
  },
} as const;
