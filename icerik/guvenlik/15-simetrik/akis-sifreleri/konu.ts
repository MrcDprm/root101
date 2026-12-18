import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/akissifre.ts';

// 4 bitlik LFSR anahtar akışı üretir ve periyodu görünür. Adımlar src/lib/akissifre.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'akissifre',
  course: 'guvenlik',
  slug: 'akis-sifreleri',
  textPath: 'guvenlik/15-simetrik/akis-sifreleri',
  requires: ['xor-tek-kullanimlik'],
  related: ['calisma-kipleri', 'tls'],
  timeline,
});
