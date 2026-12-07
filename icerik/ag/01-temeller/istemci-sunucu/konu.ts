import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dagitim.ts';

// Bir sunucu 750 MB'lık bir dosyayı önce tek bir istemciye, sonra on istemciye ve on eşe dağıtır; sonunda iki yolun süresi
// alıcı sayısına göre çizilir. Adımlar src/lib/dagitim.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dagitim',
  course: 'ag',
  slug: 'istemci-sunucu',
  textPath: 'ag/01-temeller/istemci-sunucu',
  requires: ['bant-genisligi'],
  related: ['http', 'e-posta', 'dns', 'nat'],
  timeline,
});
