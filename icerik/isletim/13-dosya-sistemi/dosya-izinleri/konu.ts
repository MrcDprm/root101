import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/izin.ts';

// Üç kullanıcı aynı dosyayı üç modla okumak, yazmak ve çalıştırmak ister. Adımlar src/lib/izin.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'izin',
  course: 'isletim',
  slug: 'dosya-izinleri',
  textPath: 'isletim/13-dosya-sistemi/dosya-izinleri',
  requires: ['inode'],
  related: ['erisim-kontrol-modelleri', 'kullanicilar-ayricaliklar'],
  timeline,
});
