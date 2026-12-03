// Hesaplanan konularda sahneden değiştirme düğmelerinin metinleri, karar kaydı 002.
// Anahtarlar src/lib/hesap altındaki edits fonksiyonlarından gelir; {yeni} bitin, harfin, maliyetin, önekin ya da sayının yeni değeridir.
export const calcEditTexts = {
  tr: {
    cevir: 'Bu biti {yeni} yap',
    veriBiti: 'Bu veri bitini {yeni} yap',
    boz: 'Yolda bu bit bozulsun',
    bozma: 'Bu bit bozulmasın',
    harf: 'Bu biti çevir, {eski} harfi {yeni} olur',
    maliyet: 'Maliyeti {yeni} yap',
    kopar: 'Bağlantıyı kopar',
    tak: 'Bağlantıyı geri tak, maliyeti {yeni} olsun',
    kaynak: '{n} kaynak olsun',
    onceki: 'Değişiklikten önceki maliyeti {yeni} yap',
    sonraki: 'Değişiklikten sonraki maliyeti {yeni} yap',
    onek: 'Öneki /{yeni} yap',
    sayi: 'Alt ağ sayısını {yeni} yap',
  },
  en: {
    cevir: 'Make this bit {yeni}',
    veriBiti: 'Make this data bit {yeni}',
    boz: 'Corrupt this bit on the way',
    bozma: 'Keep this bit intact',
    harf: 'Flip this bit, {eski} becomes {yeni}',
    maliyet: 'Make the cost {yeni}',
    kopar: 'Cut this link',
    tak: 'Plug the link back in with cost {yeni}',
    kaynak: 'Make {n} the source',
    onceki: 'Make the cost before the change {yeni}',
    sonraki: 'Make the cost after the change {yeni}',
    onek: 'Make the prefix /{yeni}',
    sayi: 'Make the number of subnets {yeni}',
  },
} as const;
