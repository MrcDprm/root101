import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dmz.ts';

// DMZ ve ağ bölümleme; ağın yapısı ve iç duvarın kuralı değişir. Adımlar src/lib/dmz.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dmz',
  course: 'guvenlik',
  slug: 'dmz',
  textPath: 'guvenlik/19-ag-guvenligi/dmz',
  requires: ['guvenlik-duvari', 'alt-aglar'],
  related: ['vlan', 'erisim-kontrol-modelleri'],
  timeline,
});
