import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/rsa.ts';

// Küçük asallarla RSA anahtarı kurulur, mesaj şifrelenip çözülür, saldırgan n'yi bölerek d'yi bulur. Adımlar
// src/lib/rsa.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'rsa',
  course: 'guvenlik',
  slug: 'rsa',
  textPath: 'guvenlik/16-asimetrik/rsa',
  requires: ['moduler-aritmetik'],
  related: ['dijital-imza', 'pki'],
  timeline,
});
