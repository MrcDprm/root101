import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/surec.ts';

// Üç süreç tek çekirdekte kabul edilir, seçilir, diske gider, zaman dilimini doldurur ve biter; son adımda aynı süreçler
// iki çekirdekte çalışır. Adımlar src/lib/surec.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'surec',
  course: 'isletim',
  slug: 'surec',
  textPath: 'isletim/09-surecler/surec',
  requires: ['isletim-sistemi-nedir', 'kesmeler'],
  related: ['baglam-degistirme', 'fork-exec', 'is-parcaciklari', 'round-robin', 'planlama-olcutleri'],
  timeline,
});
