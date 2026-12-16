import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/cfs.ts';

// Üç iş işlemciyi vruntime ve ağırlığa göre paylaşır; B'nin nice değeri ve yeni gelen işin başlangıcı değişir. Adımlar
// src/lib/cfs.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'cfs',
  course: 'isletim',
  slug: 'linux-cfs',
  textPath: 'isletim/11-cpu-planlama/linux-cfs',
  requires: ['round-robin', 'oncelikli-planlama'],
  related: ['cok-duzeyli-kuyruk', 'planlama-olcutleri', 'surec'],
  timeline,
});
