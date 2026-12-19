import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ipsec.ts';

// İki ofis arasındaki paket; AH ya da ESP, taşıma ya da tünel kipi. Adımlar src/lib/ipsec.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ipsec',
  course: 'guvenlik',
  slug: 'vpn-ipsec',
  textPath: 'guvenlik/18-guvenli-iletisim/vpn-ipsec',
  requires: ['hmac', 'tls'],
  related: ['nat', 'ip-baslik'],
  timeline,
});
