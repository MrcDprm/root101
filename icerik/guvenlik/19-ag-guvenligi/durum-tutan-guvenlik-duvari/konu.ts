import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/durum.ts';

// Durum tutan ve tutmayan güvenlik duvarı; duvarın türü ve saldırganın paketi değişir. Adımlar src/lib/durum.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'durum',
  course: 'guvenlik',
  slug: 'durum-tutan-guvenlik-duvari',
  textPath: 'guvenlik/19-ag-guvenligi/durum-tutan-guvenlik-duvari',
  requires: ['guvenlik-duvari', 'tcp-baglanti'],
  related: ['nat', 'udp'],
  timeline,
});
