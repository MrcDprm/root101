// Sosyal mühendislik ve oltalama deneyinin metinleri. Adım anahtarları src/lib/oltalama.ts'teki aşamalardan gelir.
export const oltalamaLabTexts = {
  tr: {
    and: 've',
    hint: 'Kurbanın gördüğüne, adreslere, bilgilere ya da kayda tıklayıp giriş yöntemini ve sahte sitenin türünü değiştir.',
    names: {},
    foot: {
      hazir: 'Sayfanın görüntüsü kopyalanabilir, alan adı kopyalanamaz.',
      calisma: 'Alan adına bağlı giriş, kurban kandırılsa da korur.',
    },
    controls: {
      levers: {
        giris: { label: 'Giriş yöntemi', options: { parola: 'yalnız parola', kod: 'parola ve kod', anahtar: 'parola ve anahtar' } },
        site: { label: 'Sahte site', options: { form: 'kaydeden form', araci: 'anında ileten aracı' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırganın girişi',
      cells: { girdi: 'hesaba girdi', eskikod: 'kod eskimiş', imzayok: 'imza alamadı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Oltalama',
      hazir: 'Kurbana bankasından gelmiş gibi görünen bir e-posta gelecek. Gerçek site {r}, e-postadaki link ise {f} adresine gidiyor.',
      'hazir-parola': 'Bankaya yalnız parolayla giriliyor.',
      'hazir-kod': 'Bankaya parola ve telefondaki uygulamanın {s} saniyede bir değişen koduyla giriliyor.',
      'hazir-anahtar': 'Bankaya parola ve güvenlik anahtarıyla giriliyor. Anahtar {r} için kaydedilmiş ve her girişte alan adını da içeren bir imza atıyor.',
      'hazir-form': 'Sahte site yazılanları kaydediyor; saldırgan bunları {d} dakika sonra deneyecek.',
      'hazir-araci': 'Sahte site kurbanla banka arasında duruyor ve yazılan her şeyi anında gerçek siteye iletiyor.',
      'sonuc-parola': 'Kurban {w} parolasını sahte sayfaya yazdı. Banka doğru parolayı gördü ve saldırganı içeri aldı; bankanın elinde onu kurbandan ayıracak başka bir bilgi yoktu.',
      'sonuc-kod-form': 'Saldırganın elinde parola ve {c} kodu vardı, ama {d} dakika sonra geçerli kod {y} olmuştu. Banka eski kodu reddetti. Çalınan parola yine de değiştirilmeli.',
      'sonuc-kod-araci': 'Aracı, {c} kodunu geçerliyken bankaya iletti ve hesaba girdi. Koda bakan banka, onu kimin yolladığını ayırt edemez.',
      'sonuc-anahtar': 'Tarayıcı anahtara bulunduğu sitenin adını, {f} adını verdi. Anahtarda bu ad için kayıt olmadığından imza oluşmadı ve saldırgan parolayı bilse de giremedi. Kurbanın alan adını fark etmesi gerekmedi.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click what the victim sees, the addresses, the details or the log to change the login method and the kind of fake site.',
    names: {},
    foot: {
      hazir: 'The look of a page can be copied, its domain cannot.',
      calisma: 'A login tied to the domain holds even if the victim is fooled.',
    },
    controls: {
      levers: {
        giris: { label: 'Login method', options: { parola: 'password only', kod: 'password and code', anahtar: 'password and key' } },
        site: { label: 'Fake site', options: { form: 'form that stores', araci: 'relay in real time' } },
      },
      now: 'Result: {r}.',
      table: 'Login of the attacker',
      cells: { girdi: 'got in', eskikod: 'code expired', imzayok: 'no signature' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Phishing',
      hazir: 'The victim will get an e-mail that seems to come from their bank. The real site is {r}, but the link in the e-mail goes to {f}.',
      'hazir-parola': 'Logging in to the bank takes only a password.',
      'hazir-kod': 'Logging in to the bank takes a password and the code in a phone app that changes every {s} seconds.',
      'hazir-anahtar': 'Logging in to the bank takes a password and a security key. The key is registered for {r} and makes a signature that includes the domain at each login.',
      'hazir-form': 'The fake site stores what is typed; the attacker will try it {d} minutes later.',
      'hazir-araci': 'The fake site stands between the victim and the bank and relays everything typed to the real site at once.',
      'sonuc-parola': 'The victim typed the password {w} into the fake page. The bank saw the right password and let the attacker in; it had nothing else to tell the attacker from the victim.',
      'sonuc-kod-form': 'The attacker had the password and the code {c}, but {d} minutes later the valid code was {y}. The bank rejected the old code. The stolen password must still be changed.',
      'sonuc-kod-araci': 'The relay passed the code {c} to the bank while it was valid and got into the account. A bank looking at a code cannot tell who sent it.',
      'sonuc-anahtar': 'The browser gave the key the name of the site it was on, {f}. The key has no entry for that name, so no signature was made and the attacker could not get in even with the password. The victim did not have to notice the domain.',
    },
  },
} as const;
