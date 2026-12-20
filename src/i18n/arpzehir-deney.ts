// ARP zehirleme deneyinin metinleri. Adım anahtarları src/lib/arpzehir.ts'teki aşamalardan gelir.
export const arpZehirLabTexts = {
  tr: {
    and: 've',
    hint: 'Çerçeveye, önbelleklere, kayıtlara ya da adımlara tıklayıp anahtardaki korumayı ve trafiğin türünü değiştir.',
    names: {},
    foot: {
      hazir: 'Saldırgan kurbanla aynı yerel ağda, aynı anahtara bağlı.',
      calisma: 'ARP cevabını kimin yolladığını kimse sormaz.',
    },
    controls: {
      levers: {
        koruma: { label: 'Anahtar', options: { yok: 'koruma yok', dai: 'DAI açık' } },
        trafik: { label: 'Giriş', options: { http: 'HTTP', https: 'HTTPS' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırganın gördüğü',
      cells: { okudu: 'parola okundu', arada: 'yalnız şifreli veri', engel: 'hiçbir şey' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Saldırı',
      hazir: 'Kurban {v} adresinde, ağ geçidi {g}, saldırgan {a} adresinde; üçü aynı anahtara bağlı. Kurban {s} sitesine giriş yapacak. Saldırgan kurbana geçidin, geçide de kurbanın MAC adresi olarak kendi adresi {m} olan sahte ARP cevapları yollayacak.',
      'hazir-yok': 'Anahtarda koruma yok; her ARP cevabı olduğu gibi iletilir.',
      'hazir-dai': 'Anahtarda dinamik ARP denetimi açık. Anahtar hangi IP adresinin hangi MAC adresine ait olduğunu kurban için DHCP\'yi dinleyerek öğrenmiş; adresi sabit olan ağ geçidi için kayıt elle yazılmış.',
      'hazir-http': 'Site HTTP kullanıyor; giriş formu açık metin gider.',
      'hazir-https': 'Site HTTPS kullanıyor; giriş formu TLS ile şifreli gider.',
      'sonuc-yok-http': 'İki sahte cevap da önbelleklere yazıldı: kurbana göre {g} artık {m}. Giriş isteği önce saldırgana gitti, saldırgan parolayı {w} olarak okudu ve paketi geçide iletti. Kurban hiçbir şey fark etmedi; site açıldı.',
      'sonuc-yok-https': 'Önbellekler yine zehirlendi ve giriş saldırgandan geçti, ama TLS ile şifreliydi. Saldırgan yalnız hangi sunucuya gidildiğini ve şifreli baytları gördü. Saldırgan sahte bir sertifika sunsa tarayıcı uyarı verirdi.',
      'sonuc-dai': 'Anahtar iki sahte cevabı da kayıtlarla karşılaştırdı: {g} ve {v} adreslerinin kayıtlı MAC değeri {m} değil. Cevaplar düştü, önbellekler temiz kaldı ve giriş doğrudan geçide gitti.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the frame, the caches, the bindings or the steps to change the protection on the switch and the kind of traffic.',
    names: {},
    foot: {
      hazir: 'The attacker is on the same LAN, on the same switch.',
      calisma: 'Nobody asks who sent an ARP reply.',
    },
    controls: {
      levers: {
        koruma: { label: 'Switch', options: { yok: 'no protection', dai: 'DAI on' } },
        trafik: { label: 'Login', options: { http: 'HTTP', https: 'HTTPS' } },
      },
      now: 'Result: {r}.',
      table: 'What the attacker saw',
      cells: { okudu: 'password read', arada: 'only ciphertext', engel: 'nothing' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Attack',
      hazir: 'The victim is at {v}, the gateway at {g} and the attacker at {a}; all three are on the same switch. The victim will log in to {s}. The attacker will send fake ARP replies giving its own address {m} as the MAC of the gateway to the victim, and as the MAC of the victim to the gateway.',
      'hazir-yok': 'The switch has no protection; every ARP reply is passed on as it is.',
      'hazir-dai': 'Dynamic ARP inspection is on in the switch. It learned which IP address belongs to which MAC address by listening to DHCP for the victim; for the gateway, whose address is fixed, the entry was written by hand.',
      'hazir-http': 'The site uses HTTP; the login form travels as plaintext.',
      'hazir-https': 'The site uses HTTPS; the login form travels encrypted with TLS.',
      'sonuc-yok-http': 'Both fake replies were written to the caches: for the victim, {g} is now {m}. The login request went to the attacker first; the attacker read the password as {w} and forwarded the packet to the gateway. The victim noticed nothing; the site opened.',
      'sonuc-yok-https': 'The caches were poisoned again and the login passed the attacker, but it was encrypted with TLS. The attacker saw only which server was reached and the encrypted bytes. Had the attacker offered a fake certificate, the browser would have warned.',
      'sonuc-dai': 'The switch checked both fake replies against the bindings: the MAC recorded for {g} and {v} is not {m}. The replies were dropped, the caches stayed clean and the login went straight to the gateway.',
    },
  },
} as const;
