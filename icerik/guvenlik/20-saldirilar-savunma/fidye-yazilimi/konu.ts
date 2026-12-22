import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/fidye.ts';

// Fidye yazılımı saldırısı; yedeğin yeri ve saldırının türü değişir. Adımlar src/lib/fidye.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'fidye',
  course: 'guvenlik',
  slug: 'fidye-yazilimi',
  textPath: 'guvenlik/20-saldirilar-savunma/fidye-yazilimi',
  requires: ['zararli-yazilim', 'rsa'],
  related: ['aes', 'gizlilik-butunluk-erisilebilirlik'],
  timeline,
});
