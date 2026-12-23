import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ortaadam.ts';

// Ortadaki adam testi; uygulamanın bağlantısı ve arada sunulan sertifika değişir. Adımlar src/lib/ortaadam.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ortaadam',
  course: 'sizma',
  slug: 'ortadaki-adam',
  textPath: 'sizma/23-somuru/ortadaki-adam',
  requires: ['pki', 'https'],
  related: ['arp-zehirleme', 'diffie-hellman', 'mobil-guvenlik'],
  timeline,
});
