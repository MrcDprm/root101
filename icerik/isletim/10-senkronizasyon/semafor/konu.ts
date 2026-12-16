import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/semafor.ts';

// Dört iş parçacığı bir bağlantı havuzundan bağlantı ister; semaforun değeri boş bağlantı sayısıdır. Adımlar
// src/lib/semafor.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'semafor',
  course: 'isletim',
  slug: 'semafor',
  textPath: 'isletim/10-senkronizasyon/semafor',
  requires: ['mutex'],
  related: ['uretici-tuketici', 'monitor', 'surecler-arasi-iletisim', 'kilitlenme'],
  timeline,
});
