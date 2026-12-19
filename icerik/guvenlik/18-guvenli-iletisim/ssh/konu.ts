import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ssh.ts';

// Araya giren saldırgana karşı SSH; known_hosts kaydı ve parola ya da anahtarla giriş değişir. Adımlar
// src/lib/ssh.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ssh',
  course: 'guvenlik',
  slug: 'ssh',
  textPath: 'guvenlik/18-guvenli-iletisim/ssh',
  requires: ['dijital-imza', 'diffie-hellman'],
  related: ['tls', 'pki'],
  timeline,
});
