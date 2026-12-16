import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/bankaci.ts';

// Dört süreç iki tür kaynak tutar; bankacı her isteği verirmiş gibi yapıp güvenlik denetiminden geçirir. Adımlar
// src/lib/bankaci.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'bankaci',
  course: 'isletim',
  slug: 'bankaci-algoritmasi',
  textPath: 'isletim/10-senkronizasyon/bankaci-algoritmasi',
  requires: ['kilitlenme'],
  related: ['yemek-yiyen-filozoflar', 'semafor'],
  timeline,
});
