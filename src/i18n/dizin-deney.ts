// Dosya ve dizin deneyinin metinleri. Adım anahtarları src/lib/dizin.ts'teki aşamalardan gelir.
export const dizinLabTexts = {
  tr: {
    and: 've',
    hint: 'Yola, dizin kayıtlarına, inode tablosuna ya da kayda tıklayıp yolu ve çalışma dizinini değiştir.',
    names: {},
    foot: {
      hazir: 'Çekirdek bir yolu bileşen bileşen çözer.',
      calisma: 'Her adımda bir dizin okunur ve sıradaki ad aranır.',
    },
    controls: {
      levers: {
        yol: { label: 'Yol', options: { mutlak: '/home/ali/plan.md', goreli: 'not.txt', ust: '../ali/plan.md' } },
        dizin: { label: 'Çalışma dizini', options: { '/home/ayse': '/home/ayse', '/home/ali': '/home/ali', '/': '/' } },
      },
      now: 'Sonuç: {r}.',
      table: 'Yolun sonucu',
      cells: { inode: 'inode {i}', yok: 'bulunamadı' },
    },
    steps: {
      'b-hazir': 'Hazırlık',
      'b-calisma': 'Çözümleme',
      hazir: 'Çalışma dizini {d}; çözülecek yol {y}.',
      'hazir-mutlak': 'Yol / ile başladığı için çözümleme kök dizinden başlar.',
      'hazir-goreli': 'Yol / ile başlamadığı için çözümleme çalışma dizininden başlar.',
      'hazir-ust': 'Yol .. ile başlıyor; .. her dizinde bulunan ve üst dizini gösteren kayıttır.',
      sonuc: '{y} yolu {n} dizin okunarak çözüldü; dosyanın inode numarası {i}.',
      'sonuc-yok': '{c} adı {d} dizininde yok; çözümleme durur ve dosya yok hatası döner.',
      'sonuc-ayni': 'Bu yol her çalışma dizininde aynı dosyaya varır.',
      'sonuc-farkli': 'Aynı yol başka bir çalışma dizininde başka sonuç verir.',
    },
  },
  en: {
    and: 'and',
    hint: 'Click the path, the directory entries, the inode table or the log to change the path and the working directory.',
    names: {},
    foot: {
      hazir: 'The kernel resolves a path one name at a time.',
      calisma: 'Each step reads a directory and looks for the next name.',
    },
    controls: {
      levers: {
        yol: { label: 'Path', options: { mutlak: '/home/ali/plan.md', goreli: 'not.txt', ust: '../ali/plan.md' } },
        dizin: { label: 'Working directory', options: { '/home/ayse': '/home/ayse', '/home/ali': '/home/ali', '/': '/' } },
      },
      now: 'Result: {r}.',
      table: 'Path result',
      cells: { inode: 'inode {i}', yok: 'not found' },
    },
    steps: {
      'b-hazir': 'Setup',
      'b-calisma': 'Lookup',
      hazir: 'The working directory is {d}; the path to resolve is {y}.',
      'hazir-mutlak': 'The path starts with /, so the lookup starts at the root directory.',
      'hazir-goreli': 'The path does not start with /, so the lookup starts at the working directory.',
      'hazir-ust': 'The path starts with ..; .. is the entry in every directory that points to its parent.',
      sonuc: 'The path {y} resolved; directory reads: {n}, and the file is inode {i}.',
      'sonuc-yok': 'There is no {c} in {d}; the lookup stops and returns a no such file error.',
      'sonuc-ayni': 'This path leads to the same file from every working directory.',
      'sonuc-farkli': 'The same path gives another result from another working directory.',
    },
  },
} as const;
