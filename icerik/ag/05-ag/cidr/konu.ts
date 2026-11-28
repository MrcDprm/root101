import { defineTopic } from '@/lib/konu.ts';

// CIDR adımları elle yazılmaz: src/lib/hesap/cidr.ts girilen adres ve önekten üretir.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'cidr',
  textPath: 'ag/05-ag/cidr',
  generator: 'cidr',
  input: '192.168.10.77/26',
  requires: ['ipv4-adres', 'alt-aglar'],
  related: ['alt-aglar', 'yonlendirme-tablosu', 'nat'],
});
