import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kapasite.ts';

// 3 kHz'lik telefon hattında seviye sayısı arttıkça Nyquist hızı artar; gürültü seviyeleri karıştırınca Shannon sınırı
// hızı 29,9 kbit/s'ta durdurur. Adımlar src/lib/kapasite.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kapasite',
  course: 'ag',
  slug: 'kanal-kapasitesi',
  textPath: 'ag/03-fiziksel/kanal-kapasitesi',
  requires: ['modulasyon'],
  related: ['bant-genisligi', 'hat-kodlama', 'analog-sayisal', 'iletim-ortamlari'],
  timeline,
});
