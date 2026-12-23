import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/tasma.ts';

// Yığında tampon taşması; koruma ve girdinin boyu değişir. Adımlar src/lib/tasma.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'tasma',
  course: 'guvenlik',
  slug: 'tampon-tasmasi',
  textPath: 'guvenlik/20-saldirilar-savunma/tampon-tasmasi',
  requires: ['adres-uzayi'],
  related: ['bellek-korumasi', 'sistem-cagrilari'],
  timeline,
});
