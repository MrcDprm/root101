import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/baglam.ts';

// P1'den P2'ye geçiş tetik, kaydetme, seçim, yükleme ve devam olarak adım adım işlenir; son adımda aynı sürecin iki iş
// parçacığı arasında geçiş baştan sona oynar. Adımlar src/lib/baglam.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'baglam',
  course: 'isletim',
  slug: 'baglam-degistirme',
  textPath: 'isletim/09-surecler/baglam-degistirme',
  requires: ['surec', 'kesmeler'],
  related: ['is-parcaciklari', 'round-robin', 'sistem-cagrilari', 'tlb', 'cekirdek-kullanici-kipi'],
  timeline,
});
