import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/oncelik.ts';

// Dört işin öncelikleri farklı; kesme ve yaşlanma değişir. Adımlar src/lib/oncelik.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'oncelik',
  course: 'isletim',
  slug: 'oncelikli-planlama',
  textPath: 'isletim/11-cpu-planlama/oncelikli-planlama',
  requires: ['fcfs-sjf'],
  related: ['cok-duzeyli-kuyruk', 'linux-cfs', 'round-robin'],
  timeline,
});
