import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/filozof.ts';

// Beş filozof beş çatalı paylaşır; saf çözüm kilitlenir, üç çözüm döngüyü kırar. Adımlar src/lib/filozof.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'filozof',
  course: 'isletim',
  slug: 'yemek-yiyen-filozoflar',
  textPath: 'isletim/10-senkronizasyon/yemek-yiyen-filozoflar',
  requires: ['semafor', 'monitor'],
  related: ['kilitlenme', 'bankaci-algoritmasi', 'mutex'],
  timeline,
});
