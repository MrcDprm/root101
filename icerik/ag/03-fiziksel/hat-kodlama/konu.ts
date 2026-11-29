import { defineTopic } from '@/lib/konu.ts';

// Sinyaller elle yazılmaz: src/lib/hesap/hatkodlama.ts bit dizisinden üretir. Örnek, N harfinin ASCII kodu.
export default defineTopic({
  kind: 'hesap',
  course: 'ag',
  slug: 'hat-kodlama',
  textPath: 'ag/03-fiziksel/hat-kodlama',
  generator: 'hatkodlama',
  input: '01001110',
  requires: ['analog-sayisal'],
  related: ['senkron-asenkron', 'modulasyon', 'mac-ethernet'],
});
