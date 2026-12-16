import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/mutex.ts';

// İki iş parçacığı aynı kritik bölgeye girmek ister; basit bayrak, dönen kilit ve mutex karşılaştırılır. Adımlar
// src/lib/mutex.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'mutex',
  course: 'isletim',
  slug: 'mutex',
  textPath: 'isletim/10-senkronizasyon/mutex',
  requires: ['yaris-durumu'],
  related: ['semafor', 'monitor', 'baglam-degistirme', 'sistem-cagrilari'],
  timeline,
});
