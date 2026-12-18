import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/gunluk.ts';

// Bir dosyaya blok eklenirken güç kesilir; günlük yokken, tam günlükte ve sıralı metaveri günlüğünde disk kurtarılır.
// Adımlar src/lib/gunluk.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'gunluk',
  course: 'isletim',
  slug: 'gunluklu-dosya-sistemi',
  textPath: 'isletim/13-dosya-sistemi/gunluklu-dosya-sistemi',
  requires: ['inode'],
  related: ['disk-planlama', 'dosya-dizin'],
  timeline,
});
