import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/parcacik.ts';

// Bir resim tek iş parçacığıyla, dört çekirdekte dört iş parçacığıyla ve tek çekirdekte dört iş parçacığıyla işlenir.
// Adımlar src/lib/parcacik.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'parcacik',
  course: 'isletim',
  slug: 'is-parcaciklari',
  textPath: 'isletim/09-surecler/is-parcaciklari',
  requires: ['surec', 'baglam-degistirme'],
  related: ['fork-exec', 'yaris-durumu', 'mutex', 'round-robin', 'surecler-arasi-iletisim'],
  timeline,
});
