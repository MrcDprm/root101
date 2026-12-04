import { defineTopic } from '@/lib/konu.ts';
import { mapping, MAPPING_LESSON } from '@/lib/esleme.ts';

// Solda OSI'nin yedi, sağda TCP/IP'nin dört katmanı. Ders, OSI konusundaki HTTPS isteğidir; kişi deneyde DNS sorgusuna
// ya da ping'e geçip her işin hangi katmanlarda hangi protokolle yapıldığını görür.
const { spec, timeline, frames } = mapping(MAPPING_LESSON);

export default defineTopic({
  kind: 'esleme',
  course: 'ag',
  slug: 'tcp-ip',
  textPath: 'ag/02-katmanli-mimari/tcp-ip',
  requires: ['osi'],
  related: ['kapsulleme', 'icmp-traceroute', 'udp', 'tcp-baglanti'],
  mapping: spec,
  timeline,
  frames,
  lab: MAPPING_LESSON,
});
