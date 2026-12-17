import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/adres.ts';

// İki süreç aynı mantıksal adresleri üretir; MMU taban ve sınır yazmaçlarıyla çevirir. Adımlar src/lib/adres.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'adres',
  course: 'isletim',
  slug: 'adres-uzayi',
  textPath: 'isletim/12-bellek/adres-uzayi',
  requires: ['surec', 'cekirdek-kullanici-kipi'],
  related: ['bitisik-bellek', 'sayfalama', 'baglam-degistirme'],
  timeline,
});
