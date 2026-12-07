import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/coklama.ts';

// Bir sunucu ve iki istemci. Adımlar elle yazılmaz: src/lib/coklama.ts her segmentin sunucuda hangi sokete gittiğini
// benzetir. Derste A bir DNS sorusu sorar, A ve B 443'e bağlanır, A veri gönderir, sonra kapalı TCP ve UDP portları denenir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'coklama',
  course: 'ag',
  slug: 'port-cogullama',
  textPath: 'ag/06-tasima/port-cogullama',
  requires: ['kapsulleme', 'ip-baslik'],
  related: ['udp', 'tcp-baglanti', 'nat', 'soket', 'dns', 'icmp-traceroute'],
  timeline,
});
