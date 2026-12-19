import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/https.ts';

// Kullanıcı yalnız banka.com yazar; HSTS kaydı ve saldırganın dinlemesi ya da araya girmesi değişir. Adımlar
// src/lib/https.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'https',
  course: 'guvenlik',
  slug: 'https',
  textPath: 'guvenlik/18-guvenli-iletisim/https',
  requires: ['tls'],
  related: ['pki', 'http'],
  timeline,
});
