import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/pgp.ts';

// Ali'den Bora'ya e-posta; imza, şifreleme ya da ikisi, saldırgan okur ya da değiştirir. Adımlar src/lib/pgp.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'pgp',
  course: 'guvenlik',
  slug: 'pgp-smime',
  textPath: 'guvenlik/18-guvenli-iletisim/pgp-smime',
  requires: ['dijital-imza', 'rsa'],
  related: ['pki', 'tls', 'e-posta'],
  timeline,
});
