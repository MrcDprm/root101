import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ortam.ts';

// Aynı veri iki bina arasında dört ortamla gider: bükümlü çift, koaksiyel kablo, fiber ve kablosuz. Her ortamın
// kaybı, gereken tekrarlayıcılar ve parazite karşı durumu karşılaştırılır. Adımlar src/lib/ortam.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ortam',
  course: 'ag',
  slug: 'iletim-ortamlari',
  textPath: 'ag/03-fiziksel/iletim-ortamlari',
  requires: ['analog-sayisal'],
  related: ['bant-genisligi', 'kanal-kapasitesi', 'csma-ca', 'mac-ethernet'],
  timeline,
});
