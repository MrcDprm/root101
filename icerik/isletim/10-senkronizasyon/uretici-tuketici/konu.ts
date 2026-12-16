import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/uretici.ts';

// Üretici öğeleri sınırlı bir tampona koyar, tüketici alıp işler; üç semafor ikisini eşgüdümler. Adımlar
// src/lib/uretici.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'uretici',
  course: 'isletim',
  slug: 'uretici-tuketici',
  textPath: 'isletim/10-senkronizasyon/uretici-tuketici',
  requires: ['semafor'],
  related: ['monitor', 'kilitlenme', 'surecler-arasi-iletisim'],
  timeline,
});
