import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kilitlenme.ts';

// Üç süreç ikişer kaynak ister; kaynak atama grafiğinde döngü kilitlenmedir. Adımlar src/lib/kilitlenme.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kilitlenme',
  course: 'isletim',
  slug: 'kilitlenme',
  textPath: 'isletim/10-senkronizasyon/kilitlenme',
  requires: ['mutex', 'yemek-yiyen-filozoflar'],
  related: ['bankaci-algoritmasi', 'uretici-tuketici', 'semafor'],
  timeline,
});
