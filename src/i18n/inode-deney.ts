// inode ve bağlantılar deneyinin metinleri. Adım anahtarları src/lib/inode.ts'teki aşamalardan gelir.
export const inodeLabTexts = {
  tr: {
    and: 've',
    hint: 'Komuta, dizine, inode tablosuna ya da kayda tıklayıp bağlantı türünü ve sonra olanı değiştir.',
    names: {},
    foot: {
      hazir: 'Ad dizindedir; dosyanın kendisi inode ve veridir.',
      calisma: 'Her komut dizini ya da inode tablosunu değiştirir.',
    },
    controls: {
      levers: {
        tur: { label: 'Bağlantı türü', options: { sert: 'sert', sembolik: 'sembolik' } },
        olay: { label: 'Sonra', options: { yok: 'hiçbir şey', tasi: 'not.txt taşınır', sil: 'not.txt silinir' } },
      },
      now: 'kopya: {r}.',
      table: 'kopya okunur mu',
      cells: { okundu: 'okundu', kirik: 'kırık bağlantı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Komutlar',
      'hazir-sert': '/home/ayse dizininde not.txt var, inode 12, bağ sayısı 1. Önce ln not.txt kopya ile ona sert bir bağlantı kurulacak.',
      'hazir-sembolik': '/home/ayse dizininde not.txt var, inode 12, bağ sayısı 1. Önce ln -s not.txt kopya ile ona sembolik bir bağlantı kurulacak.',
      'hazir-yok': 'Sonra kopya okunacak.',
      'hazir-tasi': 'Sonra not.txt adı eski.txt olacak ve kopya okunacak.',
      'hazir-sil': 'Sonra not.txt silinecek ve kopya okunacak.',
      'sonuc-sert': 'kopya okundu; sert bağlantı doğrudan inode 12\'yi gösterdiği için asıl adın değişmesi ya da silinmesi onu etkilemez. Bağ sayısı {n}.',
      'sonuc-sembolik': 'kopya okundu; sembolik bağlantı içindeki not.txt yolunu çözdü ve inode 12\'ye vardı.',
      'sonuc-kirik': 'kopya okunamadı; içindeki not.txt yolu artık hiçbir dosyayı göstermiyor. Bu kırık bir bağlantıdır.',
      'sonuc-bosaldi': 'not.txt silinince inode 12\'nin bağ sayısı 0 oldu; inode ve verisi serbest kaldı.',
      'sonuc-duruyor': 'not.txt silinince yalnız bir ad gitti; inode 12 ve verisi kopya adıyla duruyor.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the command, the directory, the inode table or the log to change the link type and what happens next.',
    names: {},
    foot: {
      hazir: 'The name is in the directory; the file is its inode and data.',
      calisma: 'Each command changes the directory or the inode table.',
    },
    controls: {
      levers: {
        tur: { label: 'Link type', options: { sert: 'hard', sembolik: 'symbolic' } },
        olay: { label: 'Then', options: { yok: 'nothing', tasi: 'not.txt is moved', sil: 'not.txt is removed' } },
      },
      now: 'kopya: {r}.',
      table: 'Is kopya readable',
      cells: { okundu: 'read', kirik: 'broken link' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Commands',
      'hazir-sert': 'The directory /home/ayse holds not.txt, inode 12, with 1 link. First ln not.txt kopya makes a hard link to it.',
      'hazir-sembolik': 'The directory /home/ayse holds not.txt, inode 12, with 1 link. First ln -s not.txt kopya makes a symbolic link to it.',
      'hazir-yok': 'Then kopya is read.',
      'hazir-tasi': 'Then not.txt is renamed eski.txt and kopya is read.',
      'hazir-sil': 'Then not.txt is removed and kopya is read.',
      'sonuc-sert': 'kopya was read; a hard link points straight to inode 12, so renaming or removing the first name does not touch it. Links: {n}.',
      'sonuc-sembolik': 'kopya was read; the symbolic link resolved the path inside it, not.txt, and reached inode 12.',
      'sonuc-kirik': 'kopya could not be read; the path inside it, not.txt, no longer points to any file. This is a broken link.',
      'sonuc-bosaldi': 'Removing not.txt brought the links of inode 12 to 0; the inode and its data were freed.',
      'sonuc-duruyor': 'Removing not.txt took away only a name; inode 12 and its data live on as kopya.',
    },
  },
} as const;
