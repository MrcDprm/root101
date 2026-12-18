import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/imza.ts';

// Ali 190 TL mesajını RSA ile imzalar; saldırgan mesajı ya da açık anahtarı değiştirir, Bora anahtarı dizinden ya da
// sertifikayla alır. Adımlar src/lib/imza.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'imza',
  course: 'guvenlik',
  slug: 'dijital-imza',
  textPath: 'guvenlik/17-hash-imza/dijital-imza',
  requires: ['rsa', 'hash'],
  related: ['hmac', 'pki'],
  timeline,
});
