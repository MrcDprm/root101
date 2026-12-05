import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/bgp.ts';

// Altı AS ve bir önek. Adımlar elle yazılmaz: src/lib/bgp.ts UPDATE turlarını, yol seçimini ve ping'in yolunu
// Gao ve Rexford'un ticari ilişki kurallarıyla benzetir. Derste tercih, uzatma, kopma ve ele geçirme yok.
const { timeline } = lesson();

export default defineTopic({
  kind: 'bgp',
  course: 'ag',
  slug: 'bgp',
  textPath: 'ag/05-ag/bgp',
  requires: ['distance-vector'],
  related: ['link-state', 'distance-vector', 'cidr', 'yonlendirme-tablosu'],
  timeline,
});
