import { defineTopic } from '@/lib/konu.ts';

// Adımlar elle yazılmaz: src/lib/hesap/yonlendirme.ts hedef adresi router'ın tablosundaki her satırla karşılaştırır.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'yonlendirme-tablosu',
  textPath: 'ag/05-ag/yonlendirme-tablosu',
  generator: 'yonlendirme',
  input: '10.20.30.77',
  requires: ['cidr', 'alt-aglar'],
  related: ['link-state', 'distance-vector', 'nat'],
});
