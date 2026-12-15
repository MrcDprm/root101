import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dnscozum.ts';

// Bir adın kök, com ve yetkili sunucu üzerinden çözülmesi ve çözümleyicinin önbelleği: TTL'si dolmayan kayıt bir
// basamağı atlatır. Adımlar src/lib/dnscozum.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dnscozum',
  course: 'ag',
  slug: 'dns',
  textPath: 'ag/07-uygulama/dns',
  requires: ['udp', 'istemci-sunucu'],
  related: ['http', 'e-posta', 'udp', 'dhcp', 'dns-kesfi'],
  timeline,
});
