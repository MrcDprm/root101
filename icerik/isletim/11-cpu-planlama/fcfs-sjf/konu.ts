import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/sjf.ts';

// Dört iş geliş sırasıyla, en kısa iş önce ve en kısa kalan süre önce çalışır. Adımlar src/lib/sjf.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'sjf',
  course: 'isletim',
  slug: 'fcfs-sjf',
  textPath: 'isletim/11-cpu-planlama/fcfs-sjf',
  requires: ['planlama-olcutleri'],
  related: ['round-robin', 'oncelikli-planlama', 'baglam-degistirme'],
  timeline,
});
