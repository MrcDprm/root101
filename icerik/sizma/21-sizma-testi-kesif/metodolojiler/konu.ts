import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/metodoloji.ts';

// PTES'in yedi aşaması ve OWASP WSTG testleri; bir aşama atlanınca ya da liste olmadan çalışılınca hangi bulguların
// kaçtığı. Adımlar src/lib/metodoloji.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'metodoloji',
  course: 'sizma',
  slug: 'metodolojiler',
  textPath: 'sizma/21-sizma-testi-kesif/metodolojiler',
  requires: ['kapsam-izin'],
  related: ['pasif-kesif', 'web-uygulama-testi', 'risk-derecelendirme', 'rapor-yapisi', 'sizma-testi-nedir'],
  timeline,
});
