import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/internet.ts';

// Evdeki bilgisayardan çıkan paket, erişim, bölgesel ve 1. kademe ağlardan geçerek telefona ve video sunucusuna gider.
// Önce yalnız hiyerarşi, sonra çoklu bağlantı, IXP'de eşleşme ve içerik ağı anlatılır. Adımlar src/lib/internet.ts'teki
// aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'internet',
  course: 'ag',
  slug: 'internet-mimarisi',
  textPath: 'ag/01-temeller/internet-mimarisi',
  requires: ['paket-devre-anahtarlama'],
  related: ['ag-turleri', 'bgp', 'icmp-traceroute', 'osi'],
  timeline,
});
