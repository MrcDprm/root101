import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/sanal.ts';

// Altı sayfası diskte duran bir süreç sayfalarını ilk kullandığında belleğe getirir. Adımlar src/lib/sanal.ts'teki
// benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'sanal',
  course: 'isletim',
  slug: 'sanal-bellek',
  textPath: 'isletim/12-bellek/sanal-bellek',
  requires: ['sayfalama', 'tlb'],
  related: ['sayfa-degistirme', 'kesmeler'],
  timeline,
});
