import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/feistel.ts';

// 8 bitlik bir blok 4 turluk Feistel ağıyla şifrelenir ve çözülür. Adımlar src/lib/feistel.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'feistel',
  course: 'guvenlik',
  slug: 'blok-sifreler',
  textPath: 'guvenlik/15-simetrik/blok-sifreler',
  requires: ['xor-tek-kullanimlik'],
  related: ['aes', 'calisma-kipleri'],
  timeline,
});
