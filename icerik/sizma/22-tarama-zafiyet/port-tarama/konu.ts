import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/porttarama.ts';

// Bir hedefin portlarını SYN, bağlantı ve UDP taramasıyla yoklamak; güvenlik duvarının düşürmesi ya da reddetmesi
// portun dışarıdan nasıl göründüğünü nasıl değiştirir. Adımlar src/lib/porttarama.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'porttarama',
  course: 'sizma',
  slug: 'port-tarama',
  textPath: 'sizma/22-tarama-zafiyet/port-tarama',
  requires: ['tcp-baglanti', 'udp', 'dns-kesfi'],
  related: ['servis-surum-tespiti', 'guvenlik-duvari', 'ids-ips', 'icmp-traceroute', 'kapsam-izin'],
  timeline,
});
