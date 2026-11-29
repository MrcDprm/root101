import { defineTopic } from '@/lib/konu.ts';
import { formatFragInput } from '@/lib/hesap/parcalama.ts';

// Parçalama adımları elle yazılmaz: src/lib/hesap/parcalama.ts datagram boyundan ve MTU'dan üretir.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'ip-baslik',
  textPath: 'ag/05-ag/ip-baslik',
  generator: 'parcalama',
  input: formatFragInput({ size: 4000, mtu: 1500 }),
  requires: ['ipv4-adres', 'kapsulleme'],
  related: ['icmp-traceroute', 'ipv6-baslik', 'tcp-baglanti'],
});
