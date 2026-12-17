import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/tlb.ts';

// On iki sayfa erişimi iki ya da dört kayıtlı bir TLB'den geçer. Adımlar src/lib/tlb.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'tlb',
  course: 'isletim',
  slug: 'tlb',
  textPath: 'isletim/12-bellek/tlb',
  requires: ['sayfalama'],
  related: ['sanal-bellek', 'sayfa-degistirme', 'baglam-degistirme'],
  timeline,
});
