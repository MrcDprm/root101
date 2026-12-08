import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/senkron.ts';

// NET mesajı tek telden asenkron çerçevelerle ve senkron blokla gider; alıcının saati yavaşken kaymanın nerede biriktiği
// ve saat kurtarmanın onu nasıl sıfırladığı gösterilir. Adımlar src/lib/senkron.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'senkron',
  course: 'ag',
  slug: 'senkron-asenkron',
  textPath: 'ag/03-fiziksel/senkron-asenkron',
  requires: ['seri-paralel'],
  related: ['hat-kodlama', 'cerceveleme', 'mac-ethernet'],
  timeline,
});
