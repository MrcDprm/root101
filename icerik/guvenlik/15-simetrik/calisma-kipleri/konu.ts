import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kipler.ts';

// EVET mesajı dört kiple şifrelenir, yolda bir biti çevrilir ve çözülür. Adımlar src/lib/kipler.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kipler',
  course: 'guvenlik',
  slug: 'calisma-kipleri',
  textPath: 'guvenlik/15-simetrik/calisma-kipleri',
  requires: ['aes'],
  related: ['akis-sifreleri', 'hmac', 'tls'],
  timeline,
});
