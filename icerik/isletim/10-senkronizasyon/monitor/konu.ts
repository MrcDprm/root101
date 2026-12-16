import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/monitor.ts';

// İki tüketici boş bir iş kuyruğunda koşul değişkeniyle bekler, üretici bir iş ekleyip haber verir. Adımlar
// src/lib/monitor.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'monitor',
  course: 'isletim',
  slug: 'monitor',
  textPath: 'isletim/10-senkronizasyon/monitor',
  requires: ['mutex', 'semafor'],
  related: ['uretici-tuketici', 'yaris-durumu', 'yemek-yiyen-filozoflar'],
  timeline,
});
