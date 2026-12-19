import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/pki.ts';

// Tarayıcı banka.com sertifikasını ad, tarih, imza ve kök sırasıyla denetler; sertifika ve kök deposu değişir. Adımlar
// src/lib/pki.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'pki',
  course: 'guvenlik',
  slug: 'pki',
  textPath: 'guvenlik/18-guvenli-iletisim/pki',
  requires: ['dijital-imza'],
  related: ['tls', 'https'],
  timeline,
});
