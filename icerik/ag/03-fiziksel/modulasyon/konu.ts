import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/modulasyon.ts';

// 10110010 bitleri bir taşıyıcının genliği, frekansı ve fazı değiştirilerek gönderilir: ASK, FSK, BPSK, QPSK ve 16-QAM.
// Yıldız diyagramı her yöntemin sembollerini, gürültü adımı noktalar sıklaştıkça artan hatayı gösterir. Adımlar
// src/lib/modulasyon.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'modulasyon',
  course: 'ag',
  slug: 'modulasyon',
  textPath: 'ag/03-fiziksel/modulasyon',
  requires: ['hat-kodlama'],
  related: ['analog-sayisal', 'bant-genisligi', 'kanal-kapasitesi', 'csma-ca'],
  timeline,
});
