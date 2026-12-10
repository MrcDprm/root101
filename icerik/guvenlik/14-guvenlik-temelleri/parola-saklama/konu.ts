import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/parola.ts';

// Dört kullanıcının parolası dört yolla saklanır: düz metin, SHA-256, tuzlu SHA-256 ve PBKDF2. Veritabanı sızar ve
// saldırganın her parolayı ne kadar sürede bulduğu görünür. Adımlar src/lib/parola.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'parola',
  course: 'guvenlik',
  slug: 'parola-saklama',
  textPath: 'guvenlik/14-guvenlik-temelleri/parola-saklama',
  requires: ['kimlik-dogrulama'],
  related: ['hash', 'parola-saldirilari', 'hmac', 'web-zafiyetleri'],
  timeline,
});
