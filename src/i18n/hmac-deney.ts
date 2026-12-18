// MAC ve HMAC deneyinin metinleri. Adım anahtarları src/lib/hmac.ts'teki aşamalardan gelir.
export const hmacLabTexts = {
  tr: {
    and: 've',
    hint: 'Hesaba, mesajlara, bilgilere ya da kayda tıklayıp etiketi ve saldırganı değiştir.',
    names: {},
    foot: {
      hazir: 'Etiket mesajın yanında gider; Bora onu yeniden hesaplar.',
      calisma: 'Etiketi yalnız anahtarı bilen doğru hesaplayabilir.',
    },
    controls: {
      levers: {
        etiket: { label: 'Etiket', options: { ozet: 'düz özet', hmac: 'HMAC' } },
        saldirgan: { label: 'Saldırgan', options: { degistirir: 'değiştirir', tekrarlar: 'tekrar yollar' } },
      },
      now: 'Bora\'nın kararı: {r}.',
      table: 'Bora\'nın kararı',
      cells: { sahte: 'sahte kabul', red: 'reddedildi', tekrar: 'iki kez ödendi' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Gönderim',
      hazir: 'Ali, Bora\'ya {m} ödeme emri yollayacak ve yanına bir etiket koyacak.',
      'hazir-ozet': 'Etiket mesajın SHA-256 özeti olacak; anahtar yok.',
      'hazir-hmac': 'Etiket HMAC-SHA256 olacak; K anahtarını yalnız Ali ile Bora biliyor.',
      'hazir-degistirir': 'Saldırgan mesajı yolda değiştirmeye çalışacak.',
      'hazir-tekrarlar': 'Saldırgan mesajı kaydedip sonra yeniden yollayacak.',
      'sonuc-ozet-sahte': 'Saldırgan mesajı {m2} yaptı ve etiketi {f} olarak yeniden hesapladı. Bora da {f} buldu ve sahte emri ödedi; anahtarsız özet kimin hesapladığını göstermez.',
      'sonuc-hmac-red': 'Saldırgan mesajı {m2} yaptı, ama K olmadan doğru etiketi hesaplayamadı ve eski {t} etiketini bıraktı. Bora {m2} için {t2} buldu ve emri reddetti.',
      'sonuc-tekrar': 'Saldırgan {m} emrini ve {t} etiketini kaydedip yeniden yolladı. Etiket doğruydu ve Bora iki kez ödedi, toplam {o} TL.',
      'sonuc-sira': 'Etiket mesajın değişmediğini kanıtlar, kaç kez geldiğini değil. Mesaja sıra numarası ya da zaman damgası eklenir ve etikete dahil edilir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the computation, the messages, the knowledge rows or the log to change the tag and the attacker.',
    names: {},
    foot: {
      hazir: 'The tag travels with the message; Bora computes it again.',
      calisma: 'Only someone who knows the key can compute the right tag.',
    },
    controls: {
      levers: {
        etiket: { label: 'Tag', options: { ozet: 'plain digest', hmac: 'HMAC' } },
        saldirgan: { label: 'Attacker', options: { degistirir: 'changes it', tekrarlar: 'resends it' } },
      },
      now: 'Bora\'s decision: {r}.',
      table: 'Bora\'s decision',
      cells: { sahte: 'fake accepted', red: 'rejected', tekrar: 'paid twice' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Sending',
      hazir: 'Ali will send Bora a payment order for {m} with a tag next to it.',
      'hazir-ozet': 'The tag will be the SHA-256 digest of the message; there is no key.',
      'hazir-hmac': 'The tag will be HMAC-SHA256; only Ali and Bora know the key K.',
      'hazir-degistirir': 'The attacker will try to change the message on the way.',
      'hazir-tekrarlar': 'The attacker will store the message and send it again later.',
      'sonuc-ozet-sahte': 'The attacker changed the message to {m2} and computed the tag again as {f}. Bora also got {f} and paid the fake order; a digest without a key does not show who computed it.',
      'sonuc-hmac-red': 'The attacker changed the message to {m2} but could not compute the right tag without K, so the old tag {t} stayed. Bora got {t2} for {m2} and rejected the order.',
      'sonuc-tekrar': 'The attacker stored the order for {m} with its tag {t} and sent it again. The tag was valid, so Bora paid twice, {o} TL in total.',
      'sonuc-sira': 'A tag proves the message did not change, not how many times it arrived. A sequence number or timestamp is added to the message and covered by the tag.',
    },
  },
} as const;
