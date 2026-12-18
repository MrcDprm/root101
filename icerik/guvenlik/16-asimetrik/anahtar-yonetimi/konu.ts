import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/yonetim.ts';

// Altı oturum RSA ile taşınan ya da geçici Diffie-Hellman ile kurulan anahtarlarla şifrelenir, sonunda uzun süreli
// anahtar çalınır. Adımlar src/lib/yonetim.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'yonetim',
  course: 'guvenlik',
  slug: 'anahtar-yonetimi',
  textPath: 'guvenlik/16-asimetrik/anahtar-yonetimi',
  requires: ['rsa', 'diffie-hellman'],
  related: ['pki', 'tls'],
  timeline,
});
