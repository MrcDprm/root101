import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/olay.ts';

// Olay müdahalesi; ekibin ilk hamlesi ve kayıtların yeri değişir. Adımlar src/lib/olay.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'olay',
  course: 'guvenlik',
  slug: 'olay-mudahalesi',
  textPath: 'guvenlik/20-saldirilar-savunma/olay-mudahalesi',
  requires: ['fidye-yazilimi', 'ids-ips'],
  related: ['guvenlik-standartlari', 'web-zafiyetleri'],
  timeline,
});
