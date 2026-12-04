import { defineTopic } from '@/lib/konu.ts';
import { osi, OSI_LESSON } from '@/lib/osi.ts';

// Kapsüllemedeki aynı yerel ağ: A bilgisayarı aynı ağdaki web sunucusuna bir HTTPS isteği gönderiyor ve istek yedi
// katmandan geçiyor. Kişi deneyde sunum katmanında TLS'yi kapatabilir ya da ağ katmanında IPv6'ya geçebilir.
const { stack, timeline, frames, details } = osi(OSI_LESSON);

export default defineTopic({
  kind: 'yigin',
  course: 'ag',
  slug: 'osi',
  textPath: 'ag/02-katmanli-mimari/osi',
  requires: ['internet-mimarisi'],
  related: ['tcp-ip', 'kapsulleme', 'hub-switch', 'http'],
  details,
  stack,
  frames,
  timeline,
  lab: { model: 'osi', params: OSI_LESSON },
});
