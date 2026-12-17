import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/rr.ts';

// Dört iş sırayla dilim alır; dilimin uzunluğu ve bağlam değiştirmenin bedeli değişir. Adımlar src/lib/rr.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'rr',
  course: 'isletim',
  slug: 'round-robin',
  textPath: 'isletim/11-cpu-planlama/round-robin',
  requires: ['fcfs-sjf', 'baglam-degistirme'],
  related: ['planlama-olcutleri', 'cok-duzeyli-kuyruk', 'kesmeler'],
  timeline,
});
