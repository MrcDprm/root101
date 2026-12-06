import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/gecis.ts';

// İstemci, dört router ve sunucu. Adımlar elle yazılmaz: src/lib/gecis.ts DNS sorgusunu, adres seçimini ve SYN'in her
// bağlantıdaki kabını benzetir. Derste ortadaki iki router yalnız IPv4 bilir ve R1 ile R4 arasında 6in4 tüneli kurulur.
const { timeline } = lesson();

export default defineTopic({
  kind: 'gecis',
  course: 'ag',
  slug: 'ipv6-gecis',
  textPath: 'ag/05-ag/ipv6-gecis',
  requires: ['ipv6-baslik', 'kapsulleme'],
  related: ['ipv6-adres', 'ip-baslik', 'nat', 'icmp-traceroute', 'dns'],
  timeline,
});
