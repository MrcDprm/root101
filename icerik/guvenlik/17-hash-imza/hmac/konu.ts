import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/hmac.ts';

// Ali 190 TL ödeme emrini etiketle yollar; etiket düz SHA-256 ya da HMAC, saldırgan mesajı değiştirir ya da tekrar
// yollar. Adımlar src/lib/hmac.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'hmac',
  course: 'guvenlik',
  slug: 'hmac',
  textPath: 'guvenlik/17-hash-imza/hmac',
  requires: ['hash'],
  related: ['calisma-kipleri', 'dijital-imza'],
  timeline,
});
