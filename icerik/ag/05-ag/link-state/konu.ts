import { defineTopic } from '@/lib/konu.ts';
import { DEFAULT_COSTS, formatGraph } from '@/lib/hesap/dijkstra.ts';

// Dijkstra adımları elle yazılmaz: src/lib/hesap/dijkstra.ts bağlantı maliyetlerinden ve kaynak düğümden üretir.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'link-state',
  textPath: 'ag/05-ag/link-state',
  generator: 'dijkstra',
  input: formatGraph({ source: 'u', costs: DEFAULT_COSTS }),
  requires: ['yonlendirme-tablosu'],
  related: ['distance-vector', 'bgp', 'yonlendirme-tablosu'],
});
