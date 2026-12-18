import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/disk.ts';

// Aynı istek kuyruğu FCFS, SSTF, SCAN, C-SCAN ve LOOK ile iki yönde karşılanır. Adımlar src/lib/disk.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'disk',
  course: 'isletim',
  slug: 'disk-planlama',
  textPath: 'isletim/13-dosya-sistemi/disk-planlama',
  requires: ['inode'],
  related: ['fcfs-sjf', 'gunluklu-dosya-sistemi'],
  timeline,
});
