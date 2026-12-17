import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/koruma.ts';

// Yığındaki bir tampon taşar ve dönüş adresi ezilir; NX ve ASLR saldırıyı iki ayrı yerden keser. Adımlar
// src/lib/koruma.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'koruma',
  course: 'isletim',
  slug: 'bellek-korumasi',
  textPath: 'isletim/12-bellek/bellek-korumasi',
  requires: ['sayfalama', 'segmentasyon'],
  related: ['tampon-tasmasi', 'cekirdek-kullanici-kipi'],
  timeline,
});
