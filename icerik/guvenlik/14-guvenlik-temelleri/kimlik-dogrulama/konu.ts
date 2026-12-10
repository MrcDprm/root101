import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/kimlik.ts';

// Ayşe'nin hesabına üç kişi girmeye çalışır: Ayşe, parolası çalan saldırgan ve tahminci. Önce parola, sonra ikinci adım,
// en son uygulamada rol ve izin. Adımlar src/lib/kimlik.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'kimlik',
  course: 'guvenlik',
  slug: 'kimlik-dogrulama',
  textPath: 'guvenlik/14-guvenlik-temelleri/kimlik-dogrulama',
  requires: ['gizlilik-butunluk-erisilebilirlik'],
  related: ['erisim-kontrol-modelleri', 'parola-saklama', 'sosyal-muhendislik', 'parola-saldirilari', 'https'],
  timeline,
});
