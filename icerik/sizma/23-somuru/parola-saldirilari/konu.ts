import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/parolasaldiri.ts';

// Giriş sayfasına karşı üç parola saldırısı; saldırı ve savunma değişir. Adımlar src/lib/parolasaldiri.ts'teki benzetimden gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'parolasaldiri',
  course: 'sizma',
  slug: 'parola-saldirilari',
  textPath: 'sizma/23-somuru/parola-saldirilari',
  requires: ['kimlik-dogrulama', 'somuru-kavramlari'],
  related: ['parola-saklama', 'sosyal-muhendislik'],
  timeline,
});
