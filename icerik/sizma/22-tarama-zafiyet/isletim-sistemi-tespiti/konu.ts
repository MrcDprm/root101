import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/istespit.ts';

// Hedeflerin işletim sistemini TTL tahmini, aktif ve pasif parmak iziyle bulmak; değiştirilen ilk TTL değeri hangi
// yöntemi yanıltır. Adımlar src/lib/istespit.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'istespit',
  course: 'sizma',
  slug: 'isletim-sistemi-tespiti',
  textPath: 'sizma/22-tarama-zafiyet/isletim-sistemi-tespiti',
  requires: ['port-tarama', 'ip-baslik'],
  related: ['servis-surum-tespiti', 'icmp-traceroute', 'ids-ips', 'zafiyet-tarama', 'pasif-kesif'],
  timeline,
});
