import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/agturleri.ts';

// PAN, LAN, MAN ve WAN iç içe çizilir; kamera her adımda bir ölçek uzaklaşır. Sonra telefondan Frankfurt'taki sunucuya
// giden mesaj geçtiği her ağda bir adım ilerler. Adımlar src/lib/agturleri.ts'teki yoldan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'agturleri',
  course: 'ag',
  slug: 'ag-turleri',
  textPath: 'ag/01-temeller/ag-turleri',
  requires: ['haberlesme-modeli'],
  related: ['topolojiler', 'internet-mimarisi', 'bant-genisligi', 'mac-ethernet'],
  timeline,
});
