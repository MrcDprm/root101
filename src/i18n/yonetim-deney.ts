// Anahtar yönetimi deneyinin metinleri. Adım anahtarları src/lib/yonetim.ts'teki aşamalardan gelir.
export const yonetimLabTexts = {
  tr: {
    and: 've',
    hint: 'Oturuma, tabloya, anahtarlara ya da kayda tıklayıp oturum anahtarının nasıl kurulduğunu ve yenilemeyi değiştir.',
    names: {},
    foot: {
      hazir: 'Her oturumun verisi kendi rastgele anahtarıyla şifrelenir.',
      calisma: 'Saldırgan trafiği kaydeder, anahtarı sonra çalmayı bekler.',
    },
    controls: {
      levers: {
        tasima: { label: 'Oturum anahtarı', options: { rsa: 'RSA ile taşınır', dh: 'geçici DH' } },
        yenileme: { label: 'Yenileme', options: { yok: 'yok', uc: '3 oturumda bir' } },
      },
      now: 'Sızıntıdan sonra: {r}.',
      table: 'Sızıntıdan sonra okunan oturum',
      cells: { okunur: '{n} oturum' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Oturumlar ve sızıntı',
      hazir: '{s} oturumun her biri kendi rastgele AES anahtarıyla şifrelenecek. Saldırgan bütün trafiği kaydediyor ve sonunda sunucunun uzun süreli gizli anahtarını çalacak.',
      'hazir-rsa': 'Oturum anahtarı sunucunun RSA açık anahtarıyla şifrelenip gönderilecek.',
      'hazir-dh': 'Oturum anahtarı her seferinde yeni, geçici bir Diffie-Hellman ile kurulacak; uzun süreli anahtar yalnız imza atacak.',
      'hazir-yok': 'Uzun süreli anahtar hiç değişmeyecek.',
      'hazir-uc': 'Uzun süreli anahtar her {e} oturumda bir yenilenecek, eskisi silinecek.',
      sonuc: '{u} çalınınca kayıtlı {s} oturumdan {n} tanesi çözüldü.',
      'sonuc-rsa': 'Hepsi aynı anahtarla taşındığı için tek bir sızıntı bütün geçmişi açtı.',
      'sonuc-yenileme': 'Yenileme zararı son {n} oturumla sınırladı; eski anahtar silindiği için önceki oturumlar güvende.',
      'sonuc-dh': 'Geçici anahtarlar oturum bitince silindi; çalınan anahtar yalnız imza atar, geçmişi açmaz. Buna ileri gizlilik denir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the session, the table, the keys or the log to change how the session key is set up and the rotation.',
    names: {},
    foot: {
      hazir: 'Each session is encrypted with its own random key.',
      calisma: 'The attacker records traffic and waits to steal the key.',
    },
    controls: {
      levers: {
        tasima: { label: 'Session key', options: { rsa: 'carried by RSA', dh: 'ephemeral DH' } },
        yenileme: { label: 'Rotation', options: { yok: 'none', uc: 'every 3 sessions' } },
      },
      now: 'After the leak: {r}.',
      table: 'Sessions read after the leak',
      cells: { okunur: '{n} sessions' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Sessions and leak',
      hazir: 'Each of the {s} sessions will be encrypted with its own random AES key. The attacker records all the traffic and at the end will steal the server\'s long-term private key.',
      'hazir-rsa': 'The session key will be encrypted with the server\'s RSA public key and sent.',
      'hazir-dh': 'The session key will be set up each time with a new, ephemeral Diffie-Hellman; the long-term key will only sign.',
      'hazir-yok': 'The long-term key will never change.',
      'hazir-uc': 'The long-term key will be rotated every {e} sessions and the old one deleted.',
      sonuc: 'Once {u} was stolen, {n} of the {s} recorded sessions were decrypted.',
      'sonuc-rsa': 'Since all of them were carried with the same key, a single leak opened the whole past.',
      'sonuc-yenileme': 'Rotation limited the damage to the last {n} sessions; the old key was deleted, so the earlier sessions are safe.',
      'sonuc-dh': 'The ephemeral keys were deleted when each session ended; the stolen key only signs and does not open the past. This is called forward secrecy.',
    },
  },
} as const;
