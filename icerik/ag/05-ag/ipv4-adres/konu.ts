import { defineTopic } from '@/lib/konu.ts';

// Adımlar elle yazılmaz: src/lib/hesap/ipv4.ts adresi sekizlilere, maskeyi öneke çevirir ve adresin türünü bulur.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'ipv4-adres',
  textPath: 'ag/05-ag/ipv4-adres',
  generator: 'ipv4',
  input: '172.16.5.9 255.255.240.0',
  requires: ['kapsulleme'],
  related: ['alt-aglar', 'cidr', 'nat'],
});
