import { defineTopic } from '@/lib/konu.ts';
import { csma, CSMA_LESSON } from '@/lib/csma.ts';

// Ortak kabloda A sol uçta, B sağ uçta, ikisi de ortadaki C'ye gönderir. Adımlar elle yazılmaz: src/lib/csma.ts
// benzetimi çalıştırır. Ders 2500 metrelik kablo ve 64 baytlık çerçeveyle; ilk çakışmadan sonra A 0, B 1 seçer.
const { timeline } = csma(CSMA_LESSON);

export default defineTopic({
  kind: 'carpisma',
  course: 'ag',
  slug: 'csma-cd',
  textPath: 'ag/04-veri-bagi/csma-cd',
  requires: ['mac-ethernet'],
  related: ['hub-switch', 'csma-ca', 'akis-hata-kontrolu'],
  timeline,
  lab: CSMA_LESSON,
});
