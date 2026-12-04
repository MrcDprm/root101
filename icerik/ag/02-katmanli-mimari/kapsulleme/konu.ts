import { ENCAP_LESSON, encapsulation } from '@/lib/kapsulleme.ts';
import { defineTopic } from '@/lib/konu.ts';

// ARP konusundaki aynı yerel ağ: A bilgisayarı aynı ağdaki web sunucusuna bir HTTP isteği gönderiyor.
// Adımlar, çerçeve ve terminaller seçilen protokollerden üretilir; kişi deneyde DNS ve UDP'ye ya da IPv6'ya geçebilir.
const { stack, timeline, frames, details } = encapsulation(ENCAP_LESSON);

export default defineTopic({
  kind: 'yigin',
  course: 'ag',
  slug: 'kapsulleme',
  textPath: 'ag/02-katmanli-mimari/kapsulleme',
  requires: ['osi', 'tcp-ip'],
  related: ['mac-ethernet', 'ip-baslik', 'tcp-baglanti', 'http'],
  details,
  stack,
  frames,
  timeline,
  lab: { model: 'kapsulleme', params: ENCAP_LESSON },
});
