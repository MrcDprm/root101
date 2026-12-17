import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/olcut.ts';

// Aynı dört iş üç yöntemle çalışır ve beş ölçüt karşılaştırılır. Adımlar src/lib/olcut.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'olcut',
  course: 'isletim',
  slug: 'planlama-olcutleri',
  textPath: 'isletim/11-cpu-planlama/planlama-olcutleri',
  requires: ['surec'],
  related: ['fcfs-sjf', 'round-robin', 'baglam-degistirme'],
  timeline,
});
