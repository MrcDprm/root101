import { defineTopic } from '@/lib/konu.ts';

// Başlık elle yazılmaz: src/lib/hesap/ipv6baslik.ts yazılan metni UDP ile bir IPv6 paketine koyar.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'ipv6-baslik',
  textPath: 'ag/05-ag/ipv6-baslik',
  generator: 'ipv6baslik',
  input: 'Merhaba',
  requires: ['ip-baslik', 'ipv6-adres'],
  related: ['ip-baslik', 'ipv6-gecis', 'udp'],
});
