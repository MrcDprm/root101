import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/zararli.ts';

// Üç zararlı yazılım türünün yayılması; tür ve önlem değişir. Adımlar src/lib/zararli.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'zararli',
  course: 'guvenlik',
  slug: 'zararli-yazilim',
  textPath: 'guvenlik/20-saldirilar-savunma/zararli-yazilim',
  requires: ['tehdit-zafiyet-risk'],
  related: ['hash', 'zafiyet-tarama'],
  timeline,
});
