import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/duvar.ts';

// Paket süzen güvenlik duvarı; kural sırası ve varsayılan eylem değişir. Adımlar src/lib/duvar.ts'teki benzetimden
// gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'duvar',
  course: 'guvenlik',
  slug: 'guvenlik-duvari',
  textPath: 'guvenlik/19-ag-guvenligi/guvenlik-duvari',
  requires: ['port-cogullama', 'ip-baslik'],
  related: ['nat', 'port-tarama'],
  timeline,
});
