// Kablosuz güvenlik deneyinin metinleri. Adım anahtarları src/lib/wpa.ts'teki aşamalardan gelir.
export const wpaLabTexts = {
  tr: {
    and: 've',
    hint: 'Denemeye, yakalanan alanlara, sözlüğe ya da kayda tıklayıp protokolü ve parolayı değiştir.',
    names: {},
    foot: {
      hazir: 'Saldırgan havadaki çerçeveleri dinliyor, elinde bir sözlük var.',
      calisma: 'Tahmini sınayabilmek, kırmanın yarısıdır.',
    },
    controls: {
      levers: {
        protokol: { label: 'Protokol', options: { wpa2: 'WPA2', wpa3: 'WPA3' } },
        parola: { label: 'Parola', options: { zayif: 'sözlükte var', guclu: 'uzun, rastgele' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Parolanın sonu',
      cells: { kirildi: 'çevrimdışı kırıldı', dayandi: 'bulunamadı', cevrimici: 'yalnız AP ile, yavaş' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Saldırı',
      hazir: '{s} adlı kablosuz ağa bir dizüstü bağlanıyor. Yakındaki saldırgan havadaki çerçeveleri dinliyor; elindeki sözlükte {t} yaygın parola var. Gerçek sözlüklerde milyonlarca parola olur.',
      'hazir-wpa2': 'Ağ WPA2 ile korunuyor. Bağlanırken dört yönlü el sıkışma yapılır; havadan okunan MIC değeri bir parola tahminini sınamaya yeter.',
      'hazir-wpa3': 'Ağ WPA3 ile korunuyor. Bağlanırken iki taraf parolayı açık etmeyen bir Diffie-Hellman değişimi yapar; havadan okunan mesajlar bir tahmini sınamaya yetmez.',
      'hazir-zayif': 'Ağın parolası {w}; sözlükte var.',
      'hazir-guclu': 'Ağın parolası {w}; 12 karakter, rastgele ve sözlükte yok.',
      'sonuc-wpa2-zayif': 'Saldırgan el sıkışmayı yakaladıktan sonra ağdan uzaklaştı. Sözlükteki her parola için MIC hesapladı; {i}. denemede {m} değeri yakalananla tuttu ve parola {w} bulundu. Bu iş evde, ekran kartıyla saniyede yüz binlerce tahminle yapılır ve ağ hiçbir şey fark etmez.',
      'sonuc-wpa2-guclu': 'Saldırgan sözlüğün {t} parolasını da denedi; hiçbirinin MIC değeri tutmadı. Uzun ve rastgele bir parola sözlükte olmadığı için çevrimdışı deneme sonuçsuz kaldı.',
      'sonuc-wpa3-zayif': 'Yakalanan mesajlar tahmin sınamaya yetmedi. Saldırgan her tahmini erişim noktasıyla yeni bir değişim yaparak denedi ve {i}. denemede {w} parolasını buldu. Zayıf parola yine bulundu, ama her tahmin erişim noktasının kaydına düştü ve milyonlarca kelimelik bir sözlük bu hızla günler sürer.',
      'sonuc-wpa3-guclu': 'Yakalanan mesajlarla çevrimdışı deneme yapılamadı; erişim noktasıyla denenen {t} tahminin hiçbiri tutmadı.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the guess, the captured fields, the dictionary or the log to change the protocol and the password.',
    names: {},
    foot: {
      hazir: 'The attacker listens to the air with a dictionary at hand.',
      calisma: 'Being able to check a guess is half of cracking.',
    },
    controls: {
      levers: {
        protokol: { label: 'Protocol', options: { wpa2: 'WPA2', wpa3: 'WPA3' } },
        parola: { label: 'Password', options: { zayif: 'in the dictionary', guclu: 'long, random' } },
      },
      now: 'Result: {r}.',
      table: 'Fate of the password',
      cells: { kirildi: 'cracked offline', dayandi: 'not found', cevrimici: 'only via the AP, slow' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Attack',
      hazir: 'A laptop connects to the wireless network {s}. An attacker nearby listens to the frames in the air; its dictionary holds {t} common passwords. Real dictionaries hold millions.',
      'hazir-wpa2': 'The network uses WPA2. Connecting involves a four-way handshake; the MIC value read from the air is enough to check a password guess.',
      'hazir-wpa3': 'The network uses WPA3. On connecting, the two sides run a Diffie-Hellman exchange that does not reveal the password; the messages read from the air are not enough to check a guess.',
      'hazir-zayif': 'The network password is {w}; it is in the dictionary.',
      'hazir-guclu': 'The network password is {w}; 12 characters, random and not in the dictionary.',
      'sonuc-wpa2-zayif': 'After capturing the handshake, the attacker moved away from the network. It computed the MIC for each password in the dictionary; on guess {i} the value {m} matched the captured one, and the password {w} was found. This is done at home, with a graphics card checking hundreds of thousands of guesses a second, and the network notices nothing.',
      'sonuc-wpa2-guclu': 'The attacker tried all {t} passwords in the dictionary; no MIC matched. A long, random password is not in the dictionary, so the offline attack got nowhere.',
      'sonuc-wpa3-zayif': 'The captured messages were not enough to check guesses. The attacker tried each guess with a new exchange with the access point and found {w} on guess {i}. The weak password was still found, but every guess landed in the access point log, and a dictionary of millions of words takes days at this speed.',
      'sonuc-wpa3-guclu': 'No offline attack was possible with the captured messages; none of the {t} guesses tried with the access point matched.',
    },
  },
} as const;
