import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/pasif.ts';

// Hedef hakkında üçüncü taraf kaynaklardan bilgi toplamak ile hedefin kendisine istek göndermek arasındaki fark;
// hedefin kayıtlarına düşen iz. Adımlar src/lib/pasif.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'pasif',
  course: 'sizma',
  slug: 'pasif-kesif',
  textPath: 'sizma/21-sizma-testi-kesif/pasif-kesif',
  requires: ['metodolojiler', 'pki'],
  related: ['dns-kesfi', 'port-tarama', 'ids-ips', 'sosyal-muhendislik', 'dns'],
  timeline,
});
