import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/csmaca.ts';

// Bir AP ve ona ping gönderen üç istasyon; C, A'nın menzili dışında. Adımlar elle yazılmaz: src/lib/csmaca.ts
// 802.11 DCF'yi mikrosaniye adımlarıyla benzetir. Derste RTS/CTS açık; A 2, B 6, C 12 slot seçer.
const { timeline } = lesson();

export default defineTopic({
  kind: 'csmaca',
  course: 'ag',
  slug: 'csma-ca',
  textPath: 'ag/04-veri-bagi/csma-ca',
  requires: ['csma-cd'],
  related: ['csma-cd', 'mac-ethernet', 'akis-hata-kontrolu'],
  timeline,
});
