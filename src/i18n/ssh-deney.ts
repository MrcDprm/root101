// SSH deneyinin metinleri. Adım anahtarları src/lib/ssh.ts'teki aşamalardan gelir.
export const sshLabTexts = {
  tr: {
    and: 've',
    hint: 'Oturuma, iki hatta, kimliklere ya da kayda tıklayıp known_hosts kaydını ve giriş yolunu değiştir.',
    names: {},
    foot: {
      hazir: 'Arada hep bir saldırgan var; iki tarafla ayrı oturum açıyor.',
      calisma: 'Ucundakini denetlemeyen şifreli kanal kimseyi korumaz.',
    },
    controls: {
      levers: {
        kayit: { label: 'known_hosts', options: { kayitli: 'kayıtlı', ilk: 'ilk bağlantı' } },
        kimlik: { label: 'Giriş', options: { parola: 'parola', anahtar: 'anahtar' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırganın sonucu',
      cells: { uyari: 'bağlantı durdu', parola: 'sunucuya girdi', red: 'giriş reddedildi' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Bağlantı',
      hazir: 'Kullanıcı {h} sunucusuna SSH ile bağlanacak. Aradaki saldırgan kullanıcıyla bir, sunucuyla başka bir SSH oturumu açıyor ve kullanıcıya kendi ana bilgisayar anahtarını gösteriyor.',
      'hazir-kayitli': 'Kullanıcı bu sunucuya daha önce bağlanmış; known_hosts dosyasında sunucunun parmak izi {f} kayıtlı.',
      'hazir-ilk': 'Bu ilk bağlantı; known_hosts dosyasında bu sunucu için kayıt yok.',
      'hazir-parola': 'Kullanıcı parolayla giriyor.',
      'hazir-anahtar': 'Kullanıcı anahtarla giriyor; açık anahtarı sunucuda kayıtlı.',
      'sonuc-uyari': 'Gelen parmak izi {g}, kayıtlı olan {f} ile tutmadı. İstemci anahtarın değiştiğini söyleyen uyarıyı verdi ve bağlantıyı kurmadı.',
      'sonuc-kayitli-parola': 'Parola hiç gönderilmedi; denetim kimlikten önce yapılır.',
      'sonuc-kayitli-anahtar': 'İmza hiç atılmadı; denetim kimlikten önce yapılır.',
      'sonuc-parola': 'Kullanıcı {g} parmak izini denetlemeden kabul etti. Kanal şifreliydi ama ucu saldırgandaydı; parola {w} saldırgana gitti ve saldırgan onunla sunucuya girdi.',
      'sonuc-red': 'İstemci kendi oturumunun kimliği olan {a} değerini imzaladı, imza {s}. Saldırgan imzayı sunucuya iletti; imzadan {a} çıktı, ama sunucunun saldırganla açtığı oturum {b}. Sunucu reddetti, gizli anahtar da hiç ağa çıkmadı.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the session, the two lines, the credentials or the log to change the known_hosts entry and the login method.',
    names: {},
    foot: {
      hazir: 'An attacker is always in between, with a session to each side.',
      calisma: 'An encrypted channel is useless if its end is not checked.',
    },
    controls: {
      levers: {
        kayit: { label: 'known_hosts', options: { kayitli: 'stored', ilk: 'first connection' } },
        kimlik: { label: 'Login', options: { parola: 'password', anahtar: 'key' } },
      },
      now: 'Result: {r}.',
      table: 'Result for the attacker',
      cells: { uyari: 'connection stopped', parola: 'logged in', red: 'login rejected' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Connection',
      hazir: 'The user will connect to {h} over SSH. The attacker in between opens one SSH session with the user and another with the server, and shows the user its own host key.',
      'hazir-kayitli': 'The user has connected to this server before; the known_hosts file holds the server fingerprint {f}.',
      'hazir-ilk': 'This is the first connection; the known_hosts file has no entry for this server.',
      'hazir-parola': 'The user logs in with a password.',
      'hazir-anahtar': 'The user logs in with a key; the public key is stored on the server.',
      'sonuc-uyari': 'The received fingerprint {g} did not match the stored {f}. The client showed the warning that the host key has changed and did not connect.',
      'sonuc-kayitli-parola': 'The password was never sent; the check comes before the login.',
      'sonuc-kayitli-anahtar': 'Nothing was ever signed; the check comes before the login.',
      'sonuc-parola': 'The user accepted the fingerprint {g} without checking it. The channel was encrypted but ended at the attacker; the password {w} went to the attacker, who used it to log in to the server.',
      'sonuc-red': 'The client signed its own session value {a}, and the signature is {s}. The attacker passed the signature on to the server; it gives {a}, but the session the server has with the attacker is {b}. The server rejected it, and the private key never left the client.',
    },
  },
} as const;
