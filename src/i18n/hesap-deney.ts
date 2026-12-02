// Hesaplanan konularda sahneden değiştirme düğmelerinin metinleri, karar kaydı 002.
// Anahtarlar src/lib/hesap altındaki edits fonksiyonlarından gelir; {yeni} bitin ya da harfin yeni değeridir.
export const calcEditTexts = {
  tr: {
    cevir: 'Bu biti {yeni} yap',
    veriBiti: 'Bu veri bitini {yeni} yap',
    boz: 'Yolda bu bit bozulsun',
    bozma: 'Bu bit bozulmasın',
    harf: 'Bu biti çevir, {eski} harfi {yeni} olur',
  },
  en: {
    cevir: 'Make this bit {yeni}',
    veriBiti: 'Make this data bit {yeni}',
    boz: 'Corrupt this bit on the way',
    bozma: 'Keep this bit intact',
    harf: 'Flip this bit, {eski} becomes {yeni}',
  },
} as const;
