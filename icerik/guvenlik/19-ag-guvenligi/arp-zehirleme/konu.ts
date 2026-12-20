import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/arpzehir.ts';

// ARP zehirleme; anahtardaki koruma ve trafiğin türü değişir. Adımlar src/lib/arpzehir.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'arpzehir',
  course: 'guvenlik',
  slug: 'arp-zehirleme',
  textPath: 'guvenlik/19-ag-guvenligi/arp-zehirleme',
  requires: ['arp', 'dhcp'],
  related: ['https', 'mac-tablosu'],
  timeline,
});
