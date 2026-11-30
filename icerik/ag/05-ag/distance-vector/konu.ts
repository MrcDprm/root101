import { defineTopic } from '@/lib/konu.ts';
import { formatDvInput } from '@/lib/hesap/dv.ts';

// Turlar elle yazılmaz: src/lib/hesap/dv.ts üç router'ın uzaklık vektörlerini Bellman-Ford ile hesaplar.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'distance-vector',
  textPath: 'ag/05-ag/distance-vector',
  generator: 'dv',
  input: formatDvInput({ costs: { xy: 4, yz: 1, xz: 50 }, next: 60 }),
  requires: ['yonlendirme-tablosu', 'link-state'],
  related: ['link-state', 'bgp', 'yonlendirme-tablosu'],
});
