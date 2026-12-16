import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/yaris.ts';

// İki iş parçacığı aynı sayacı artırır; komutların sırası değişince artışlardan biri kaybolabilir. Kritik bölge kuralı
// içeride aynı anda bir iş parçacığı bırakır. Adımlar src/lib/yaris.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'yaris',
  course: 'isletim',
  slug: 'yaris-durumu',
  textPath: 'isletim/10-senkronizasyon/yaris-durumu',
  requires: ['is-parcaciklari', 'baglam-degistirme'],
  related: ['mutex', 'semafor', 'surecler-arasi-iletisim', 'kesmeler'],
  timeline,
});
