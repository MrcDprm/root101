import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/uclu.ts';

// Doktor hasta kaydını sunucudan ister; saldırgan önce dinler, sonra kaydı değiştirir, sonra sunucuyu boğar. Ardından
// şifreleme, bütünlük kodu ve yedek sunucu sırayla eklenir. Adımlar src/lib/uclu.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'uclu',
  course: 'guvenlik',
  slug: 'gizlilik-butunluk-erisilebilirlik',
  textPath: 'guvenlik/14-guvenlik-temelleri/gizlilik-butunluk-erisilebilirlik',
  related: ['tehdit-zafiyet-risk', 'hmac', 'tls', 'hizmet-engelleme'],
  timeline,
});
