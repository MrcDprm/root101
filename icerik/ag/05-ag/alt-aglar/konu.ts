import { defineTopic } from '@/lib/konu.ts';

// Alt ağlar elle yazılmaz: src/lib/hesap/altaglar.ts ağdan ve istenen alt ağ sayısından üretir.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'alt-aglar',
  textPath: 'ag/05-ag/alt-aglar',
  generator: 'altaglar',
  input: '192.168.10.0/24 4',
  requires: ['ipv4-adres'],
  related: ['cidr', 'yonlendirme-tablosu', 'dhcp'],
});
