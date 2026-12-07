import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/anahtarlama.ts';

// A, iki yönlendirici üzerinden B'ye 1 Mbit gönderir; önce devre anahtarlamayla, sonra dört pakete bölerek. Sonunda
// hattın 35 kullanıcı arasında nasıl paylaşıldığı çizilir. Adımlar src/lib/anahtarlama.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'anahtarlama',
  course: 'ag',
  slug: 'paket-devre-anahtarlama',
  textPath: 'ag/01-temeller/paket-devre-anahtarlama',
  requires: ['bant-genisligi'],
  related: ['gecikme-turleri', 'yonlendirme-tablosu', 'kapsulleme', 'tcp-baglanti'],
  timeline,
});
