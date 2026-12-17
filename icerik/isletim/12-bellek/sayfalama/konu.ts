import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/sayfalama.ts';

// Dört mantıksal adres iki sayfa boyuyla sayfa tablosundan çevrilir. Adımlar src/lib/sayfalama.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'sayfalama',
  course: 'isletim',
  slug: 'sayfalama',
  textPath: 'isletim/12-bellek/sayfalama',
  requires: ['adres-uzayi', 'bitisik-bellek'],
  related: ['tlb', 'sanal-bellek', 'segmentasyon'],
  timeline,
});
