// RSA deneyinin metinleri. Adım anahtarları src/lib/rsa.ts'teki aşamalardan gelir.
export const rsaLabTexts = {
  tr: {
    and: 've',
    hint: 'Hesaba, tabloya, bilgilere ya da kayda tıklayıp anahtar boyunu ve kimin gözünden bakıldığını değiştir.',
    names: {},
    foot: {
      hazir: 'n ve e herkese açıktır; d yalnız alıcıdadır.',
      calisma: 'n çarpanlarına ayrılırsa d herkes tarafından hesaplanır.',
    },
    controls: {
      levers: {
        boy: { label: 'Anahtar', options: { kucuk: 'n = 55', buyuk: 'n = 3233' } },
        kim: { label: 'Bakan', options: { alici: 'alıcı', saldirgan: 'saldırgan' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Mesaja kim ulaştı',
      cells: { cozdu: 'alıcı d ile çözdü', kirdi: '{t} bölmede kırıldı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Anahtar ve mesaj',
      hazir: 'Alıcı iki asal seçti: p = {p} ve q = {q}. Açık üs e = {e}, gönderilecek mesaj {m}.',
      'hazir-alici': 'Alıcı anahtarı kuracak, gönderen mesajı açık anahtarla şifreleyecek, alıcı gizli anahtarla çözecek.',
      'hazir-saldirgan': 'Saldırgan yalnız n = {n}, e = {e} ve şifreli mesajı görecek. n\'yi küçük asallara sırayla bölüp çarpanlarını arayacak.',
      'sonuc-alici': 'n = {n}, φ = {f}, e = {e} ve d = {d} oldu. {m} mesajı c = {c} olarak gitti; alıcı d ile çözünce {m} geri geldi.',
      'sonuc-saldirgan': 'Saldırgan {t} bölmede p = {p} buldu, q = {q} oldu. φ = {f} ve d = {d} hesapladı, c = {c} mesajını {m} olarak çözdü.',
      'sonuc-gercek': 'Gerçek RSA\'da n en az 2048 bittir; bölerek çarpanlara ayırmak bugünkü bilgisayarlarla bitmeyecek kadar uzun sürer.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the computation, the table, the knowledge rows or the log to change the key size and whose view it is.',
    names: {},
    foot: {
      hazir: 'n and e are public; only the receiver has d.',
      calisma: 'Once n is factored, anyone can compute d.',
    },
    controls: {
      levers: {
        boy: { label: 'Key', options: { kucuk: 'n = 55', buyuk: 'n = 3233' } },
        kim: { label: 'View', options: { alici: 'receiver', saldirgan: 'attacker' } },
      },
      now: 'Result: {r}.',
      table: 'Who reached the message',
      cells: { cozdu: 'receiver used d', kirdi: 'broken in {t} divisions' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Key and message',
      hazir: 'The receiver chose two primes: p = {p} and q = {q}. The public exponent is e = {e}, the message to send is {m}.',
      'hazir-alici': 'The receiver will set up the key, the sender will encrypt with the public key and the receiver will decrypt with the private key.',
      'hazir-saldirgan': 'The attacker will see only n = {n}, e = {e} and the encrypted message. They will divide n by the small primes in turn to find its factors.',
      'sonuc-alici': 'n = {n}, φ = {f}, e = {e} and d = {d}. The message {m} was sent as c = {c}; decrypting with d, the receiver got {m} back.',
      'sonuc-saldirgan': 'After {t} divisions the attacker found p = {p}, so q = {q}. They computed φ = {f} and d = {d} and decrypted c = {c} as {m}.',
      'sonuc-gercek': 'In real RSA n has at least 2048 bits; factoring it by division would take far too long for any computer today.',
    },
  },
} as const;
