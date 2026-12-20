import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ids.ts';

// IDS ve IPS; sistemin kipi ve saldırının yazılışı değişir. Adımlar src/lib/ids.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ids',
  course: 'guvenlik',
  slug: 'ids-ips',
  textPath: 'guvenlik/19-ag-guvenligi/ids-ips',
  requires: ['guvenlik-duvari', 'http'],
  related: ['durum-tutan-guvenlik-duvari', 'zafiyet-tarama'],
  timeline,
});
