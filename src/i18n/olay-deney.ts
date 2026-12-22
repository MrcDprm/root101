// Olay müdahalesi deneyinin metinleri. Adım anahtarları src/lib/olay.ts'teki aşamalardan gelir.
export const olayLabTexts = {
  tr: {
    and: 've',
    hint: 'Müdahalenin adımına, sorulara, sunuculara ya da kayda tıklayıp ekibin ilk hamlesini ve kayıtların yerini değiştir.',
    names: {},
    foot: {
      hazir: 'İlk hamle, sonra hangi soruların cevaplanacağını belirler.',
      calisma: 'Bulunamayan yol kapatılamaz.',
    },
    controls: {
      levers: {
        hamle: { label: 'İlk hamle', options: { sil: 'hemen sil ve kur', yalit: 'yalıt ve kopyala' } },
        kayit: { label: 'Kayıtlar', options: { yerel: 'yalnız sunucuda', merkezi: 'merkezde de' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Olayın sonu',
      cells: { acik: 'açıktan döndü', hesap: 'gizli hesapla döndü', belirsiz: 'giden veri belirsiz', tamam: 'olay kapandı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Müdahale',
      hazir: 'Saldırgan saat {e} sularında yaması eksik bir eklentiden web sunucusuna girdi, veritabanı sunucusunda gizli bir hesap açtı, veri kopyaladı ve sunucudaki kayıtları sildi. Alarm {a} saatinde gelecek.',
      'hazir-sil': 'Ekip {h} saatinde web sunucusunu silip yeniden kuracak.',
      'hazir-yalit': 'Ekip {h} saatinde web sunucusunu ağdan ayıracak, belleğini ve sunucuların disklerini kopyalayacak.',
      'hazir-yerel': 'Kayıtlar yalnız sunucuların kendisinde tutuluyor.',
      'hazir-merkezi': 'Web ve ağ kayıtları anında merkezi bir kayıt sunucusuna da gidiyor; saldırgan oradakileri silemedi.',
      'sonuc-acik': 'Sunucu hızla ayağa kalktı, ama kopya da kayıt da kalmadı. {t} sorunun hiçbiri cevaplanamadı. Aynı eklenti yamasız kurulduğu için saldırgan aynı yoldan geri döndü.',
      'sonuc-hesap': 'Merkezdeki kayıtlar giriş yolunu ve giden veriyi gösterdi, eklenti yamalandı. Veritabanı sunucusunun diski incelenmediği için oradaki gizli hesap fark edilmedi ve saldırgan onunla döndü.',
      'sonuc-belirsiz': 'Disk kopyaları eklentiyi ve gizli hesabı gösterdi; ikisi de kapatıldı ve saldırgan dönemedi. Ağ kaydı kalmadığı için ne kadar veri gittiği bilinmiyor. Bildirimi en kötü duruma göre yapmak gerekir.',
      'sonuc-tamam': 'Kopyalar ve merkezdeki kayıtlar birbirini tamamladı, {t} sorunun hepsi cevaplandı. Eklenti yamalandı, gizli hesap silindi, etkilenen kişilere hangi verinin gittiği söylenebildi.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the step of the response, the questions, the servers or the log to change the first move of the team and where the logs are kept.',
    names: {},
    foot: {
      hazir: 'The first move decides which questions can be answered later.',
      calisma: 'A path that is not found cannot be closed.',
    },
    controls: {
      levers: {
        hamle: { label: 'First move', options: { sil: 'wipe and reinstall', yalit: 'isolate and copy' } },
        kayit: { label: 'Logs', options: { yerel: 'only on the server', merkezi: 'also at a center' } },
      },
      now: 'Result: {r}.',
      table: 'End of the incident',
      cells: { acik: 'back through the flaw', hesap: 'back by hidden account', belirsiz: 'data taken unknown', tamam: 'incident closed' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Response',
      hazir: 'Around {e} the attacker entered the web server through a plugin with a missing patch, created a hidden account on the database server, copied data and deleted the logs on the servers. The alarm will come at {a}.',
      'hazir-sil': 'At {h} the team will wipe the web server and reinstall it.',
      'hazir-yalit': 'At {h} the team will take the web server off the network and copy its memory and the disks of the servers.',
      'hazir-yerel': 'The logs are kept only on the servers themselves.',
      'hazir-merkezi': 'Web and network logs also go to a central log server at once; the attacker could not delete those.',
      'sonuc-acik': 'The server was up again quickly, but neither a copy nor a log was left. None of the {t} questions could be answered. The same plugin was installed without its patch, so the attacker came back the same way.',
      'sonuc-hesap': 'The central logs showed the way in and the data that left, and the plugin was patched. The disk of the database server was not examined, so the hidden account there went unnoticed and the attacker came back with it.',
      'sonuc-belirsiz': 'The disk copies showed the plugin and the hidden account; both were closed and the attacker could not come back. No network log was left, so it is unknown how much data was taken. The notification has to assume the worst case.',
      'sonuc-tamam': 'The copies and the central logs completed each other and all {t} questions were answered. The plugin was patched, the hidden account was deleted, and the people affected could be told which data was taken.',
    },
  },
} as const;
