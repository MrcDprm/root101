import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kuyruk.ts';

// Uzun bir toplu iş ve üç kısa etkileşimli iş iki kuyrukta çalışır; kuyruk yapısı ve geliş sıklığı değişir. Adımlar
// src/lib/kuyruk.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kuyruk',
  course: 'isletim',
  slug: 'cok-duzeyli-kuyruk',
  textPath: 'isletim/11-cpu-planlama/cok-duzeyli-kuyruk',
  requires: ['round-robin', 'oncelikli-planlama'],
  related: ['linux-cfs', 'planlama-olcutleri'],
  timeline,
});
