import { defineTopic } from '@/lib/konu.ts';
import { lesson } from '@/lib/dnskesif.ts';

// Bir bölgenin adlarını bölge aktarımı, sözlükle deneme ve sertifika kayıtlarıyla bulmak; ad sunucusunun ayarının
// sonucu nasıl değiştirdiği. Adımlar src/lib/dnskesif.ts'teki aşamalardan gelir.
const { timeline } = lesson();

export default defineTopic({
  kind: 'dnskesif',
  course: 'sizma',
  slug: 'dns-kesfi',
  textPath: 'sizma/21-sizma-testi-kesif/dns-kesfi',
  requires: ['pasif-kesif', 'dns'],
  related: ['port-tarama', 'servis-surum-tespiti', 'zafiyet-tarama', 'metodolojiler'],
  timeline,
});
