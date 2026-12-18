// Dijital imza deneyinin metinleri. Adım anahtarları src/lib/imza.ts'teki aşamalardan gelir.
export const imzaLabTexts = {
  tr: {
    and: 've',
    hint: 'Hesaba, anahtarlara, satırlara ya da kayda tıklayıp saldırıyı ve anahtarın kaynağını değiştir.',
    names: {},
    foot: {
      hazir: 'İmzayı gizli anahtar atar; herkes açık anahtarla denetler.',
      calisma: 'İmzadan çıkan değer mesajın özetine eşitse imza geçerlidir.',
    },
    controls: {
      levers: {
        saldiri: { label: 'Saldırı', options: { yok: 'yok', mesaj: 'mesajı değiştirir', anahtar: 'anahtarı değiştirir' } },
        dogrulama: { label: 'Açık anahtar', options: { dizin: 'dizinden', sertifika: 'sertifikayla' } },
      },
      now: 'Bora\'nın kararı: {r}.',
      table: 'Bora\'nın kararı',
      cells: { gercek: 'gerçek imza', red: 'reddedildi', sahte: 'sahte kabul' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'İmza ve denetim',
      hazir: 'Ali {m} mesajını imzalayacak; açık anahtarı n = 3233, e = 17, gizli anahtarı d = 2753.',
      'hazir-yok': 'Saldırgan araya girmeyecek.',
      'hazir-mesaj': 'Saldırgan mesajı yolda değiştirecek.',
      'hazir-anahtar': 'Saldırgan kendi anahtarıyla imzalayıp kendi açık anahtarını Ali\'ninmiş gibi gösterecek.',
      'hazir-dizin': 'Bora açık anahtarı denetimsiz bir dizinden alacak.',
      'hazir-sertifika': 'Bora açık anahtarı bir sertifikayla doğrulayacak.',
      'sonuc-yok-gercek': 'Ali h = {h} özetini s = {s} olarak imzaladı. Bora {s} üzeri {e} mod {bn} ile {x} buldu, mesajın özeti de {y}; imza geçerli.',
      'sonuc-mesaj-red': 'Saldırgan mesajı {m2} yaptı ama imzayı değiştiremedi. İmzadan {x}, yeni mesajın özetinden {y} çıktı; Bora reddetti.',
      'sonuc-anahtar-sahte': 'Saldırgan {m2} mesajını kendi d\'siyle s = {s} olarak imzaladı. Bora dizindeki n = {bn} anahtarıyla {x} buldu, özet de {y}; sahte imzayı kabul etti.',
      'sonuc-anahtar-red': 'Saldırgan {m2} mesajını kendi anahtarıyla imzaladı, ama Bora Ali\'nin sertifikalı anahtarını kullandı. İmzadan {x}, özetten {y} çıktı; Bora reddetti.',
      'sonuc-pki': 'İmza, açık anahtar kime aitse onu kanıtlar. Anahtarın gerçekten Ali\'nin olduğunu bir sertifika göstermelidir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the computation, the keys, the rows or the log to change the attack and where the key comes from.',
    names: {},
    foot: {
      hazir: 'Only the private key signs; anyone checks with the public key.',
      calisma: 'If the value from the signature equals the hash, it is valid.',
    },
    controls: {
      levers: {
        saldiri: { label: 'Attack', options: { yok: 'none', mesaj: 'changes the message', anahtar: 'swaps the key' } },
        dogrulama: { label: 'Public key', options: { dizin: 'from a directory', sertifika: 'with a certificate' } },
      },
      now: 'Bora\'s decision: {r}.',
      table: 'Bora\'s decision',
      cells: { gercek: 'real signature', red: 'rejected', sahte: 'fake accepted' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Signing and checking',
      hazir: 'Ali will sign the message {m}; the public key is n = 3233, e = 17 and the private key d = 2753.',
      'hazir-yok': 'The attacker will stay out.',
      'hazir-mesaj': 'The attacker will change the message on the way.',
      'hazir-anahtar': 'The attacker will sign with their own key and present their public key as Ali\'s.',
      'hazir-dizin': 'Bora will take the public key from an unchecked directory.',
      'hazir-sertifika': 'Bora will check the public key with a certificate.',
      'sonuc-yok-gercek': 'Ali signed the hash h = {h} as s = {s}. Bora computed {s} to the {e} mod {bn} and got {x}, and the hash of the message is also {y}; the signature is valid.',
      'sonuc-mesaj-red': 'The attacker changed the message to {m2} but could not change the signature. The signature gave {x} and the new message hashed to {y}; Bora rejected it.',
      'sonuc-anahtar-sahte': 'The attacker signed {m2} with their own d as s = {s}. With the key n = {bn} from the directory Bora got {x}, and the hash is also {y}; Bora accepted the fake signature.',
      'sonuc-anahtar-red': 'The attacker signed {m2} with their own key, but Bora used Ali\'s certified key. The signature gave {x} and the hash {y}; Bora rejected it.',
      'sonuc-pki': 'A signature proves whoever owns the public key signed. A certificate must show that the key really belongs to Ali.',
    },
  },
} as const;
