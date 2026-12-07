import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/analog.ts';

// Aynı ses iki yoldan gönderilir: analog yolda yükselteçler gürültüyü de büyütür, sayısal yolda ADC sesi örnekler,
// nicemler ve kodlar, tekrarlayıcılar bitleri yeniden üretir. Adımlar elle yazılmaz: src/lib/analog.ts iki yolu
// benzetir ve son adımda iki yolun hatasını örnek anlarında ölçer.
const { timeline } = lesson();

export default defineTopic({
  kind: 'analog',
  course: 'ag',
  slug: 'analog-sayisal',
  textPath: 'ag/01-temeller/analog-sayisal',
  requires: ['haberlesme-modeli'],
  related: ['bant-genisligi', 'hat-kodlama', 'kanal-kapasitesi', 'modulasyon'],
  timeline,
});
