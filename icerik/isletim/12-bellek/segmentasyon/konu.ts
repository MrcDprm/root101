import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/segment.ts';

// İki süreç kod, veri ve yığın kesimlerine erişir; kod kesimi paylaşılır. Adımlar src/lib/segment.ts'teki benzetimden
// gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'segment',
  course: 'isletim',
  slug: 'segmentasyon',
  textPath: 'isletim/12-bellek/segmentasyon',
  requires: ['adres-uzayi', 'bitisik-bellek'],
  related: ['sayfalama', 'bellek-korumasi'],
  timeline,
});
