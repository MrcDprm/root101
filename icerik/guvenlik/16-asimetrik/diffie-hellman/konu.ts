import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dh.ts';

// Ali ve Bora p = 23, g = 5 ile ortak anahtar kurar; saldırgan dinler ya da araya girer, değerler imzalı ya da
// imzasız gider. Adımlar src/lib/dh.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dh',
  course: 'guvenlik',
  slug: 'diffie-hellman',
  textPath: 'guvenlik/16-asimetrik/diffie-hellman',
  requires: ['moduler-aritmetik'],
  related: ['eliptik-egri', 'tls'],
  timeline,
});
