import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/risk.ts';

// Müşteri veritabanına yönelik üç senaryo: fidye yazılımı, oltalama ve sel. Önce tehdit ve zafiyet, sonra risk matrisi,
// önlemler ve kabul eşiğiyle karar. Adımlar src/lib/risk.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'risk',
  course: 'guvenlik',
  slug: 'tehdit-zafiyet-risk',
  textPath: 'guvenlik/14-guvenlik-temelleri/tehdit-zafiyet-risk',
  requires: ['gizlilik-butunluk-erisilebilirlik'],
  related: ['guvenlik-standartlari', 'fidye-yazilimi', 'sosyal-muhendislik', 'risk-derecelendirme'],
  timeline,
});
