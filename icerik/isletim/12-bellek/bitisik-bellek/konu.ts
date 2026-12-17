import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/bitisik.ts';

// Dört istek üç boşluğa ilk yeten, en iyi yeten ve en kötü yeten yöntemle yerleşir. Adımlar src/lib/bitisik.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'bitisik',
  course: 'isletim',
  slug: 'bitisik-bellek',
  textPath: 'isletim/12-bellek/bitisik-bellek',
  requires: ['adres-uzayi'],
  related: ['sayfalama', 'segmentasyon'],
  timeline,
});
