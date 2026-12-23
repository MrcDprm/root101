// Fidye yazılımı deneyinin metinleri. Adım anahtarları src/lib/fidye.ts'teki aşamalardan gelir.
export const fidyeLabTexts = {
  tr: {
    and: 've',
    hint: 'Saldırının adımına, kopyalar tablosuna, dosyalara ya da kayda tıklayıp yedeği ve saldırının türünü değiştir.',
    names: {},
    foot: {
      hazir: 'Fidye yazılımı ulaştığı her diske yazabilir.',
      calisma: 'Yedek şifrelemeyi yener, sızmayı yenmez.',
    },
    controls: {
      levers: {
        yedek: { label: 'Yedek', options: { yok: 'yok', bagli: 'hep bağlı disk', ayri: 'ayrı, çevrimdışı' } },
        saldiri: { label: 'Saldırı', options: { sifre: 'yalnız şifreleme', cift: 'önce sızdırma' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Dosyaların sonu',
      cells: { kayip: 'kayıp', kayipsizdi: 'kayıp ve sızdı', geri: 'geri geldi', gerisizdi: 'geldi, ama sızdı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Saldırı',
      hazir: 'Bir şirketin sunucusunda {n} önemli dosya var. Bir çalışana {d} adlı bir ek gelmiş; açılırsa içindeki makro fidye yazılımını indirecek.',
      'hazir-yok': 'Dosyaların yedeği yok.',
      'hazir-bagli': 'Yedek, sunucuya sürekli bağlı bir diskte duruyor.',
      'hazir-ayri': 'Yedek her gece alınıp sunucudan ayrılıyor ve başka bir yerde çevrimdışı duruyor.',
      'hazir-sifre': 'Saldırgan yalnız dosyaları şifreleyip anahtar için para isteyecek.',
      'hazir-cift': 'Saldırgan dosyaları şifrelemeden önce kendine kopyalayacak ve yayınlamakla da tehdit edecek.',
      'sonuc-yok': 'Dosyaların tek kopyası şifrelendi. Dosya anahtarı saldırganın RSA açık anahtarıyla kilitlendiği için onsuz açılamadı ve {n} dosya da kayboldu. Ödeme yapılsa bile anahtarın geleceğinin garantisi yok.',
      'sonuc-bagli': 'Sunucunun yazabildiği diske fidye yazılımı da yazabildi; yedek asıl dosyalarla birlikte şifrelendi. {n} dosyanın sağlam kopyası kalmadı.',
      'sonuc-ayri': 'Saldırgan ağda olmayan yedeği göremedi. Sunucu temizlendikten sonra {n} dosya da yedekten geri yüklendi, ödeme gerekmedi.',
      'sonuc-sifre': 'Bu saldırıda veri dışarı kopyalanmadı; yayınlama tehdidi yok.',
      'sonuc-cift': 'Dosyaların kopyası saldırganda. Yedek sızan veriyi geri alamaz; müşterilere ve kuruma bildirim yapmak gerekir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the step of the attack, the table of copies, the files or the log to change the backup and the kind of attack.',
    names: {},
    foot: {
      hazir: 'Ransomware can write to every disk it reaches.',
      calisma: 'A backup beats the encryption, not the leak.',
    },
    controls: {
      levers: {
        yedek: { label: 'Backup', options: { yok: 'none', bagli: 'always attached', ayri: 'separate, offline' } },
        saldiri: { label: 'Attack', options: { sifre: 'encryption only', cift: 'leak first' } },
      },
      now: 'Result: {r}.',
      table: 'Fate of the files',
      cells: { kayip: 'lost', kayipsizdi: 'lost and leaked', geri: 'restored', gerisizdi: 'restored, but leaked' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Attack',
      hazir: 'The server of a company holds {n} important files. An employee got an attachment called {d}; if it is opened, the macro inside will download the ransomware.',
      'hazir-yok': 'The files have no backup.',
      'hazir-bagli': 'The backup is on a disk that is always attached to the server.',
      'hazir-ayri': 'The backup is taken every night, disconnected from the server and kept offline somewhere else.',
      'hazir-sifre': 'The attacker will only encrypt the files and ask for money for the key.',
      'hazir-cift': 'Before encrypting the files the attacker will copy them, and will threaten to publish them too.',
      'sonuc-yok': 'The only copy of the files was encrypted. The file key is locked with the RSA public key of the attacker, so nothing opened without it and all {n} files were lost. Even with a payment there is no guarantee that the key arrives.',
      'sonuc-bagli': 'The ransomware could write to the disk the server can write to; the backup was encrypted along with the originals. No good copy of the {n} files was left.',
      'sonuc-ayri': 'The attacker could not see a backup that is not on the network. After the server was cleaned, all {n} files were restored from it and no payment was needed.',
      'sonuc-sifre': 'In this attack no data was copied out, so there is no threat to publish it.',
      'sonuc-cift': 'The attacker has a copy of the files. A backup cannot take back leaked data; the customers and the authority have to be notified.',
    },
  },
} as const;
