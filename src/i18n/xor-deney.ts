// XOR ve tek kullanımlık şerit deneyinin metinleri. Adım anahtarları src/lib/xor.ts'teki aşamalardan gelir.
export const xorLabTexts = {
  tr: {
    and: 've',
    hint: 'Bayta, tabloya, bitlere ya da kayda tıklayıp anahtarı ve kaç kez kullanıldığını değiştir.',
    names: {},
    foot: {
      hazir: 'Şifreli bayt, düz bayt ile anahtar baytının XOR\'udur.',
      calisma: 'Anahtar biti 1 olan yerde düz bit ters çevrilir.',
    },
    controls: {
      levers: {
        anahtar: { label: 'Anahtar', options: { tek: 'mesaj kadar', kisa: 'tek bayt' } },
        kullanim: { label: 'Kullanım', options: { bir: 'bir kez', iki: 'iki kez' } },
      },
      now: 'Saldırganın elde ettiği: {r}.',
      table: 'Saldırganın elde ettiği',
      cells: { gizli: 'hiçbir şey', sizdi: 'P1 ⊕ P2', kaba: 'deneyerek düz metin' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Şifreleme',
      'hazir-tek': 'Anahtar mesaj kadar uzun ve rastgele: {k}. Her bayt kendi anahtar baytıyla XOR\'lanacak.',
      'hazir-kisa': 'Anahtar tek bayt: {k}. Aynı bayt mesajın her baytına uygulanacak.',
      'hazir-bir': 'Yalnız SALI mesajı gönderilecek.',
      'hazir-iki': 'Önce SALI, sonra CUMA aynı anahtarla gönderilecek.',
      sonuc: 'SALI şifrelenince {c} oldu.',
      'sonuc-iki': 'CUMA {d} oldu. Saldırgan iki şifreli metni XOR\'layınca {x} buldu; bu SALI ⊕ CUMA\'dır, anahtar aradan çıktı.',
      'sonuc-gizli': 'Anahtar rastgele, mesaj kadar uzun ve bir kez kullanıldı; her düz metin eşit olasılıklı, saldırgan hiçbir şey öğrenemez.',
      'sonuc-sizdi': 'Saldırgan mesajlardan birini tahmin ederse öbürünü de okur. Tek kullanımlık şerit ancak bir kez kullanılırsa güvenlidir.',
      'sonuc-kaba': 'Anahtarın yalnız {n} olası değeri var; saldırgan hepsini dener ve okunabilir metni veren anahtarı bulur.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the byte, the table, the bits or the log to change the key and how many times it is used.',
    names: {},
    foot: {
      hazir: 'A cipher byte is the XOR of a plain byte and a key byte.',
      calisma: 'Where the key bit is 1, the plain bit is flipped.',
    },
    controls: {
      levers: {
        anahtar: { label: 'Key', options: { tek: 'message long', kisa: 'one byte' } },
        kullanim: { label: 'Use', options: { bir: 'once', iki: 'twice' } },
      },
      now: 'The attacker gets: {r}.',
      table: 'What the attacker gets',
      cells: { gizli: 'nothing', sizdi: 'P1 ⊕ P2', kaba: 'plaintext by trying' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Encryption',
      'hazir-tek': 'The key is random and as long as the message: {k}. Each byte will be XORed with its own key byte.',
      'hazir-kisa': 'The key is a single byte: {k}. The same byte will be applied to every byte of the message.',
      'hazir-bir': 'Only the message SALI, Turkish for Tuesday, will be sent.',
      'hazir-iki': 'First SALI, then CUMA, Turkish for Tuesday and Friday, will be sent with the same key.',
      sonuc: 'Encrypted, SALI became {c}.',
      'sonuc-iki': 'CUMA became {d}. XORing the two ciphertexts, the attacker found {x}; this is SALI ⊕ CUMA, the key cancelled out.',
      'sonuc-gizli': 'The key is random, as long as the message and used once; every plaintext is equally likely and the attacker learns nothing.',
      'sonuc-sizdi': 'If the attacker guesses one message, they read the other too. A one-time pad is secure only if it is used once.',
      'sonuc-kaba': 'The key has only {n} possible values; the attacker tries them all and finds the one that gives readable text.',
    },
  },
} as const;
