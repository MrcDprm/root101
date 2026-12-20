import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/wpa.ts';

// Kablosuz ağ parolasına sözlük saldırısı; protokol ve parola değişir. Adımlar src/lib/wpa.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'wpa',
  course: 'guvenlik',
  slug: 'kablosuz-guvenlik',
  textPath: 'guvenlik/19-ag-guvenligi/kablosuz-guvenlik',
  requires: ['hmac', 'diffie-hellman'],
  related: ['csma-ca', 'parola-saklama'],
  timeline,
});
