import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/degistirme.ts';

// On iki başvuruluk dizi FIFO, LRU ve OPT ile üç ya da dört çerçevede çalışır. Adımlar src/lib/degistirme.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'degistirme',
  course: 'isletim',
  slug: 'sayfa-degistirme',
  textPath: 'isletim/12-bellek/sayfa-degistirme',
  requires: ['sanal-bellek'],
  related: ['tlb', 'fcfs-sjf'],
  timeline,
});
