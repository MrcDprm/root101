import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/aes.ts';

// Bir biti farklı iki düz metin AES'in ilk turlarından geçer ve farkın yayılması sayılır. Adımlar src/lib/aes.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'aes',
  course: 'guvenlik',
  slug: 'aes',
  textPath: 'guvenlik/15-simetrik/aes',
  requires: ['blok-sifreler'],
  related: ['calisma-kipleri', 'tls'],
  timeline,
});
