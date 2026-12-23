import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/oltalama.ts';

// Oltalama ve giriş yöntemleri; giriş yöntemi ve sahte sitenin türü değişir. Adımlar src/lib/oltalama.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'oltalama',
  course: 'guvenlik',
  slug: 'sosyal-muhendislik',
  textPath: 'guvenlik/20-saldirilar-savunma/sosyal-muhendislik',
  requires: ['kimlik-dogrulama', 'https'],
  related: ['parola-saklama', 'e-posta'],
  timeline,
});
