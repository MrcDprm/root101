import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/seri.ts';

// OK mesajının iki baytı paralel yoldan 8 veri teli ve bir saat teliyle, seri yoldan tek telle gider. Saat hızlanınca
// paralel yoldaki kayma bitleri komşu tikten okutur; seri yol bu sınıra takılmaz. Adımlar src/lib/seri.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'seri',
  course: 'ag',
  slug: 'seri-paralel',
  textPath: 'ag/03-fiziksel/seri-paralel',
  requires: ['iletim-ortamlari'],
  related: ['senkron-asenkron', 'hat-kodlama', 'bant-genisligi'],
  timeline,
});
