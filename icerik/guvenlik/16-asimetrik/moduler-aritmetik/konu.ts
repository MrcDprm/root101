import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/moduler.ts';

// 2 ve 3 tabanlarının kuvvetleri asal 11 ve bileşik 15 modülünde hesaplanır. Adımlar src/lib/moduler.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'moduler',
  course: 'guvenlik',
  slug: 'moduler-aritmetik',
  textPath: 'guvenlik/16-asimetrik/moduler-aritmetik',
  requires: ['klasik-sifreler'],
  related: ['rsa', 'diffie-hellman'],
  timeline,
});
