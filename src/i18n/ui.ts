// Arayüz metinleri. Konu metinleri burada değil, her konunun kendi dil dosyasındadır.
// Tarayıcıya gönderildikleri için hepsi düz metindir; {n} gibi yerler bileşende doldurulur.
export const ui = {
  tr: {
    play: 'Oynat',
    pause: 'Durdur',
    previous: 'Önceki adım',
    next: 'Sonraki adım',
    stepOf: 'Adım {n} / {total}',
    steps: 'Adımlar',
    macTable: 'Switch MAC tablosu',
    port: 'Port',
    macAddress: 'MAC adresi',
    device: 'Cihaz',
    emptyTable: 'Tablo boş',
    terminal: 'Terminal',
    keyboardHint: 'Sol ve sağ ok tuşlarıyla adım değiştir, boşlukla oynat.',
  },
  en: {
    play: 'Play',
    pause: 'Pause',
    previous: 'Previous step',
    next: 'Next step',
    stepOf: 'Step {n} of {total}',
    steps: 'Steps',
    macTable: 'Switch MAC table',
    port: 'Port',
    macAddress: 'MAC address',
    device: 'Device',
    emptyTable: 'Table is empty',
    terminal: 'Terminal',
    keyboardHint: 'Use the left and right arrow keys to change steps and space to play.',
  },
} as const;

export type Lang = keyof typeof ui;
export type UiStrings = Record<keyof (typeof ui)['tr'], string>;
