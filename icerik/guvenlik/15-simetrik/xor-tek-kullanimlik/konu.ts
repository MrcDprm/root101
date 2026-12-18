import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/xor.ts';

// SALI ve CUMA mesajları uzun ya da tek baytlık anahtarla XOR'lanır. Adımlar src/lib/xor.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'xor',
  course: 'guvenlik',
  slug: 'xor-tek-kullanimlik',
  textPath: 'guvenlik/15-simetrik/xor-tek-kullanimlik',
  requires: ['klasik-sifreler'],
  related: ['akis-sifreleri', 'calisma-kipleri'],
  timeline,
});
