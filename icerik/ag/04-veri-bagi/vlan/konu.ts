import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/vlan.ts';

// İki switch, aralarında trunk, SW1'e trunk ile bağlı bir router. A ile C VLAN 10'da, B ile D VLAN 20'de.
// Adımlar elle yazılmaz: src/lib/vlan.ts önce A'nın yayınını, sonra A'dan D'ye ping'i benzetir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'vlan',
  course: 'ag',
  slug: 'vlan',
  textPath: 'ag/04-veri-bagi/vlan',
  requires: ['mac-tablosu'],
  related: ['hub-switch', 'spanning-tree', 'alt-aglar'],
  timeline,
});
