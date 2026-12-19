import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/tls.ts';

// TLS 1.2 ve 1.3 el sıkışmasının mesajları zaman ekseninde; ilk bağlantı ve biletle yeniden bağlanma. Adımlar
// src/lib/tls.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'tls',
  course: 'guvenlik',
  slug: 'tls',
  textPath: 'guvenlik/18-guvenli-iletisim/tls',
  requires: ['pki', 'diffie-hellman'],
  related: ['https', 'tcp-baglanti', 'anahtar-yonetimi'],
  timeline,
});
