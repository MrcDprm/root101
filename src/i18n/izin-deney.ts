// Dosya izinleri deneyinin metinleri. Adım anahtarları src/lib/izin.ts'teki aşamalardan gelir.
export const izinLabTexts = {
  tr: {
    and: 've',
    hint: 'İsteğe, izin tablosuna, bitlere ya da kayda tıklayıp kullanıcıyı ve dosyanın modunu değiştir.',
    names: {},
    foot: {
      hazir: 'Her sınıfın okuma, yazma ve çalıştırma biti var.',
      calisma: 'Çekirdek bir sınıf seçer, yalnız onun bitine bakar.',
    },
    controls: {
      levers: {
        kullanici: { label: 'Kullanıcı', options: { ayse: 'ayse', ali: 'ali', can: 'can' } },
        mod: { label: 'Mod', options: { '640': '640', '604': '604', '755': '755' } },
      },
      now: 'İzinler: {r}.',
      table: 'Kullanıcının izinleri',
      cells: { haklar: '{r}' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Denetim',
      hazir: 'rapor.txt dosyasının sahibi ayse, grubu ekip, modu {m}, yani {s}. {u} sırayla okumak, yazmak ve çalıştırmak isteyecek.',
      'hazir-sahip': '{u} dosyanın sahibi; çekirdek yalnız sahip bitlerine bakar.',
      'hazir-grup': '{u} sahip değil ama ekip grubunda; çekirdek yalnız grup bitlerine bakar.',
      'hazir-diger': '{u} ne sahip ne de ekip grubunda; çekirdek diğer bitlerine bakar.',
      sonuc: '{u} için izinler {r}; {a} işleme izin verildi, {d} işlem reddedildi.',
      'sonuc-sira': '{o} diğer sınıfında açık, ama {u} kendi sınıfında reddedildi; çekirdek bir sınıf seçer ve öbürlerine bakmaz.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the request, the permission table, the bits or the log to change the user and the mode of the file.',
    names: {},
    foot: {
      hazir: 'Each class has a read, a write and an execute bit.',
      calisma: 'The kernel picks one class and checks only its bit.',
    },
    controls: {
      levers: {
        kullanici: { label: 'User', options: { ayse: 'ayse', ali: 'ali', can: 'can' } },
        mod: { label: 'Mode', options: { '640': '640', '604': '604', '755': '755' } },
      },
      now: 'Rights: {r}.',
      table: 'Rights of the user',
      cells: { haklar: '{r}' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Check',
      hazir: 'rapor.txt is owned by ayse, its group is ekip and its mode is {m}, that is {s}. {u} will ask to read, write and execute it in turn.',
      'hazir-sahip': '{u} owns the file; the kernel checks only the owner bits.',
      'hazir-grup': '{u} is not the owner but is in the ekip group; the kernel checks only the group bits.',
      'hazir-diger': '{u} is neither the owner nor in the ekip group; the kernel checks the other bits.',
      sonuc: 'The rights of {u} are {r}; allowed operations: {a}, denied: {d}.',
      'sonuc-sira': '{o} is set for others, yet {u} was denied by their own class; the kernel picks one class and ignores the rest.',
    },
  },
} as const;
