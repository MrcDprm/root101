import { defineTopic } from '@/lib/konu.ts';

// Adımlar elle yazılmaz: src/lib/hesap/ipv6adres.ts adresi uzun yazımdan kısa yazıma çevirir ve türünü bulur.
// Örnek adres RFC 4291'deki örnektir.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'ipv6-adres',
  textPath: 'ag/05-ag/ipv6-adres',
  generator: 'ipv6',
  input: '2001:0db8:0000:0000:0008:0800:200c:417a',
  requires: ['ipv4-adres'],
  related: ['ipv6-baslik', 'ipv6-gecis', 'nat'],
});
