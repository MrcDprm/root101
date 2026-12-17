// Bellek koruması deneyinin metinleri. Adım anahtarları src/lib/koruma.ts'teki aşamalardan gelir.
export const korumaLabTexts = {
  tr: {
    and: 've',
    hint: 'İşlemciye, sayfa izinlerine, belleğe ya da kayda tıklayıp NX ve ASLR korumalarını aç ya da kapat.',
    names: {},
    foot: {
      hazir: 'Fonksiyon girdinin boyuna bakmadan kopyalar.',
      calisma: 'Taşan baytlar dönüş adresini ezer.',
    },
    controls: {
      levers: {
        nx: { label: 'NX', options: { var: 'açık', yok: 'kapalı' } },
        aslr: { label: 'ASLR', options: { var: 'açık', yok: 'kapalı' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Saldırının sonucu',
      cells: { basari: 'saldırı başarılı', nx: 'NX tuzağı', cokme: 'çökme' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çalışma',
      hazir: 'Fonksiyon {n} baytlık girdiyi yığındaki {t} baytlık tampona kopyalayacak. Tampon {s} adresinde, hemen üstünde dönüş adresi {r} duruyor.',
      'hazir-nx-var': 'NX açık; yığın ve veri sayfaları yazılabilir ama çalıştırılamaz.',
      'hazir-nx-yok': 'NX kapalı; her sayfa çalıştırılabilir.',
      'hazir-aslr-var': 'ASLR açık; bölgeler bu çalışmada rastgele adreslerde.',
      'hazir-aslr-yok': 'ASLR kapalı; bölgeler her çalışmada aynı adreslerde.',
      sonuc: 'Taşma {r} olan dönüş adresini {x} yaptı.',
      'sonuc-basari': 'İşlemci {x} adresine döndü ve tampondaki saldırı kodunu çalıştırdı; süreç saldırganın.',
      'sonuc-nx': 'İşlemci {x} adresine döndü, ama yığın sayfası çalıştırılamaz; tuzak olur ve süreç durur.',
      'sonuc-cokme': 'Tampon bu çalışmada {s} adresinde; saldırganın bildiği {x} hiçbir bölgede değil. Süreç çöker, saldırı kodu çalışmaz.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the CPU, the page permissions, the memory or the log to switch NX and ASLR on or off.',
    names: {},
    foot: {
      hazir: 'The function copies the input without checking its size.',
      calisma: 'The extra bytes overwrite the return address.',
    },
    controls: {
      levers: {
        nx: { label: 'NX', options: { var: 'on', yok: 'off' } },
        aslr: { label: 'ASLR', options: { var: 'on', yok: 'off' } },
      },
      now: 'Result: {r}.',
      table: 'Result of the attack',
      cells: { basari: 'attack worked', nx: 'NX trap', cokme: 'crash' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Run',
      hazir: 'The function will copy an input of {n} bytes into a {t} byte buffer on the stack. The buffer is at {s}, and right above it is the return address {r}.',
      'hazir-nx-var': 'NX is on; stack and data pages can be written but not executed.',
      'hazir-nx-yok': 'NX is off; every page can be executed.',
      'hazir-aslr-var': 'ASLR is on; the regions are at random addresses in this run.',
      'hazir-aslr-yok': 'ASLR is off; the regions are at the same addresses in every run.',
      sonuc: 'The overflow turned the return address {r} into {x}.',
      'sonuc-basari': 'The CPU returned to {x} and ran the attack code in the buffer; the process belongs to the attacker.',
      'sonuc-nx': 'The CPU returned to {x}, but the stack page cannot be executed; it traps and the process stops.',
      'sonuc-cokme': 'In this run the buffer is at {s}; the {x} the attacker knows is in no region. The process crashes and the attack code does not run.',
    },
  },
} as const;
