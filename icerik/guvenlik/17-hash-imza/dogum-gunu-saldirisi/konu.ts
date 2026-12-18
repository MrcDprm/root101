import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dogum.ts';

// Özetin ilk 8 ya da 12 biti üzerinde çarpışma ve sabit hedef araması. Adımlar src/lib/dogum.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dogum',
  course: 'guvenlik',
  slug: 'dogum-gunu-saldirisi',
  textPath: 'guvenlik/17-hash-imza/dogum-gunu-saldirisi',
  requires: ['hash', 'dijital-imza'],
  related: ['parola-saklama', 'pki'],
  timeline,
});
