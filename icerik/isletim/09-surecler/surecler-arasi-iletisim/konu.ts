import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/ipc.ts';

// Bir süreç ötekine veri gönderir: önce boruyla, sonra semaforlu ve semaforsuz paylaşılan bellekle.
// Adımlar src/lib/ipc.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'ipc',
  course: 'isletim',
  slug: 'surecler-arasi-iletisim',
  textPath: 'isletim/09-surecler/surecler-arasi-iletisim',
  requires: ['fork-exec', 'is-parcaciklari'],
  related: ['sistem-cagrilari', 'sinyaller', 'yaris-durumu', 'semafor'],
  timeline,
});
